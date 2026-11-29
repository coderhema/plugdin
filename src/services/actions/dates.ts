const WEEKDAYS: Record<string, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

const FALLBACK_ZONE = 'Africa/Lagos';

const ISO_INSTANT =
  '\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}(?::\\d{2})?(?:\\.\\d+)?(?:[+-]\\d{2}:\\d{2}|Z)?';
const ISO_INSTANT_RE = new RegExp(ISO_INSTANT);
const ISO_RANGE_RE = new RegExp(
  `(${ISO_INSTANT})\\s*[–-]\\s*(${ISO_INSTANT})(?:\\s*\\([^)]+\\))?`,
  'g'
);

/** IANA zone for the current environment, falling back to Africa/Lagos. */
export function guessTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || FALLBACK_ZONE;
  } catch {
    return FALLBACK_ZONE;
  }
}

/** Format a Date as an ISO-like local datetime with a fixed offset for a zone. */
export function formatInZone(date: Date, timeZone = FALLBACK_ZONE): string {
  const parts = partsInZone(date, timeZone);
  const asUtc = Date.parse(
    `${pad(parts.year, 4)}-${pad(parts.month, 2)}-${pad(parts.day, 2)}T${pad(parts.hour, 2)}:${pad(parts.minute, 2)}:${pad(parts.second, 2)}Z`
  );
  const offsetMin = Math.round((asUtc - date.getTime()) / 60000);
  const sign = offsetMin >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMin);
  const oh = String(Math.floor(abs / 60)).padStart(2, '0');
  const om = String(abs % 60).padStart(2, '0');
  return `${pad(parts.year, 4)}-${pad(parts.month, 2)}-${pad(parts.day, 2)}T${pad(parts.hour, 2)}:${pad(parts.minute, 2)}:${pad(parts.second, 2)}${sign}${oh}:${om}`;
}

function pad(n: number, width: number): string {
  return String(n).padStart(width, '0');
}

function partsInZone(date: Date, timeZone = FALLBACK_ZONE) {
  const bag = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      weekday: 'long',
      hourCycle: 'h23',
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value])
  ) as Record<string, string>;
  return {
    year: Number(bag.year),
    month: Number(bag.month),
    day: Number(bag.day),
    hour: Number(bag.hour),
    minute: Number(bag.minute),
    second: Number(bag.second || 0),
    weekday: (bag.weekday || '').toLowerCase(),
  };
}

/** Build a Date for a civil wall time in the given zone. */
function wallTimeToDate(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone = FALLBACK_ZONE
): Date {
  const desired = Date.UTC(year, month - 1, day, hour, minute, 0);
  let utc = desired;
  for (let i = 0; i < 3; i++) {
    const formatted = formatInZone(new Date(utc), timeZone);
    const wallAsUtc = Date.parse(`${formatted.slice(0, 19)}Z`);
    utc += desired - wallAsUtc;
  }
  return new Date(utc);
}

function parseClock(raw: string): { hour: number; minute: number } | null {
  const m = raw
    .trim()
    .toLowerCase()
    .match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/);
  if (!m) return null;
  let hour = Number(m[1]);
  const minute = Number(m[2] || 0);
  const ap = m[3];
  if (ap === 'pm' && hour < 12) hour += 12;
  if (ap === 'am' && hour === 12) hour = 0;
  if (hour > 23 || minute > 59) return null;
  return { hour, minute };
}

export interface ParsedEventTime {
  start: string;
  end: string;
  timeZone: string;
  label: string;
}

/**
 * Parse phrases like "Friday 10am", "tomorrow at 3:30pm", or an ISO datetime.
 * Resolves weekday names to the next occurrence in the given zone (the user's
 * timezone when omitted). Events last one hour unless an end time is given.
 */
export function parseEventTime(
  text: string,
  now = new Date(),
  timeZone = guessTimeZone()
): ParsedEventTime | null {
  const iso = text.match(ISO_INSTANT_RE);
  if (iso) {
    const startDate = parseIso(iso[0]);
    if (!startDate) return null;
    const endDate = new Date(startDate.getTime() + 60 * 60 * 1000);
    const start = formatInZone(startDate, timeZone);
    const end = formatInZone(endDate, timeZone);
    return { start, end, timeZone, label: formatEventRange(start, end, timeZone, now) };
  }

  const lower = text.toLowerCase();
  const clockMatch = lower.match(/\b(?:at\s+)?(\d{1,2}(?::\d{2})?\s*(?:am|pm))\b/);
  const clock = clockMatch ? parseClock(clockMatch[1]) : { hour: 10, minute: 0 };
  if (!clock) return null;

  const today = partsInZone(now, timeZone);
  let year = today.year;
  let month = today.month;
  let day = today.day;

  if (/\btomorrow\b/.test(lower)) {
    const t = wallTimeToDate(year, month, day, 12, 0, timeZone);
    const next = new Date(t.getTime() + 24 * 60 * 60 * 1000);
    const p = partsInZone(next, timeZone);
    year = p.year;
    month = p.month;
    day = p.day;
  } else {
    const dayName = Object.keys(WEEKDAYS).find((name) => new RegExp(`\\b${name}\\b`).test(lower));
    if (dayName) {
      const target = WEEKDAYS[dayName];
      const current = WEEKDAYS[today.weekday] ?? today.weekday;
      let ahead = (target - current + 7) % 7;
      if (ahead === 0) {
        const alreadyPassed =
          today.hour > clock.hour || (today.hour === clock.hour && today.minute >= clock.minute);
        if (alreadyPassed) ahead = 7;
      }
      const t = wallTimeToDate(year, month, day, 12, 0, timeZone);
      const next = new Date(t.getTime() + ahead * 24 * 60 * 60 * 1000);
      const p = partsInZone(next, timeZone);
      year = p.year;
      month = p.month;
      day = p.day;
    }
  }

  const startDate = wallTimeToDate(year, month, day, clock.hour, clock.minute, timeZone);
  const endDate = new Date(startDate.getTime() + 60 * 60 * 1000);
  const start = formatInZone(startDate, timeZone);
  const end = formatInZone(endDate, timeZone);
  return { start, end, timeZone, label: formatEventRange(start, end, timeZone, now) };
}

export function parseIso(value: string): Date | null {
  const trimmed = value.trim();
  if (!ISO_INSTANT_RE.test(trimmed) && !/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const raw = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)
    ? `${trimmed}:00`
    : trimmed;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function looksLikeIso(value: string): boolean {
  return ISO_INSTANT_RE.test(value);
}

interface ClockParts {
  hour: string;
  minute: string;
  meridiem: string;
}

function clockParts(date: Date, timeZone: string): ClockParts {
  const bag = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value])
  ) as Record<string, string>;
  const meridiem = (bag.dayPeriod || '').replace(/\./g, '').replace(/\s/g, '').toUpperCase();
  return { hour: bag.hour, minute: bag.minute, meridiem: meridiem === 'NOON' ? 'PM' : meridiem };
}

function formatClock(parts: ClockParts, withMeridem: boolean): string {
  const time = `${parts.hour}:${parts.minute}`;
  return withMeridem && parts.meridiem ? `${time} ${parts.meridiem}` : time;
}

function formatDateShort(date: Date, timeZone: string, now: Date): string {
  const at = partsInZone(date, timeZone);
  const today = partsInZone(now, timeZone);
  const opts: Intl.DateTimeFormatOptions = {
    timeZone,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  };
  if (at.year !== today.year) opts.year = 'numeric';
  const bag = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', opts).formatToParts(date).map((p) => [p.type, p.value])
  ) as Record<string, string>;
  const weekday = bag.weekday;
  const month = bag.month;
  const day = bag.day;
  const year = bag.year ? `, ${bag.year}` : '';
  return `${weekday}, ${month} ${day}${year}`;
}

/**
 * Short zone label such as WAT, EST, or GMT+1.
 * Prefer a 2–5 letter abbreviation; for Africa/Lagos, Intl often says GMT+1,
 * so we derive WAT from the long name “West Africa Time”.
 */
export function shortTimeZoneLabel(date: Date, timeZone: string): string {
  const names = (style: Intl.DateTimeFormatOptions['timeZoneName']) => {
    try {
      return (
        new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: style, hour: 'numeric' })
          .formatToParts(date)
          .find((p) => p.type === 'timeZoneName')?.value || ''
      );
    } catch {
      return '';
    }
  };
  const short = names('short');
  if (short === 'UTC' || short === 'GMT') return short;
  if (/^[A-Z]{2,5}$/i.test(short) && !/^GMT/i.test(short)) return short.toUpperCase();
  const long = names('long');
  if (long) {
    const initials = long
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w[0])
      .join('')
      .toUpperCase();
    if (initials.length >= 2 && initials.length <= 5 && !/^\d/.test(initials)) return initials;
  }
  return short || timeZone.split('/').pop() || timeZone;
}

export function sameCalendarDay(a: Date, b: Date, timeZone: string): boolean {
  const left = partsInZone(a, timeZone);
  const right = partsInZone(b, timeZone);
  return left.year === right.year && left.month === right.month && left.day === right.day;
}

/**
 * Friendly event range in the user's zone, e.g. "Fri, Dec 4 · 10:00 – 11:00 AM WAT".
 * Same-day ranges share one date; AM/PM is shown once when both ends match.
 */
export function formatEventRange(
  startIso: string,
  endIso?: string | null,
  timeZone = guessTimeZone(),
  now = new Date()
): string {
  const start = parseIso(startIso);
  if (!start) return startIso;
  const end = endIso ? parseIso(endIso) : null;
  const zone = shortTimeZoneLabel(start, timeZone);
  const date = formatDateShort(start, timeZone, now);
  const startClock = clockParts(start, timeZone);
  if (!end) {
    return `${date} · ${formatClock(startClock, true)} ${zone}`.trim();
  }
  const endClock = clockParts(end, timeZone);
  const sameMeridem = startClock.meridiem === endClock.meridiem;
  if (sameCalendarDay(start, end, timeZone)) {
    const left = formatClock(startClock, !sameMeridem);
    const right = formatClock(endClock, true);
    return `${date} · ${left} – ${right} ${zone}`.trim();
  }
  const endDate = formatDateShort(end, timeZone, now);
  return `${date} · ${formatClock(startClock, true)} ${zone} – ${endDate} · ${formatClock(endClock, true)} ${zone}`.trim();
}

/** A single instant, e.g. "Fri, Dec 4 · 10:00 AM WAT". */
export function formatFriendlyInstant(iso: string, timeZone = guessTimeZone(), now = new Date()): string {
  return formatEventRange(iso, null, timeZone, now);
}

function yesterdayParts(now: Date, timeZone: string) {
  const today = partsInZone(now, timeZone);
  const noon = wallTimeToDate(today.year, today.month, today.day, 12, 0, timeZone);
  return partsInZone(new Date(noon.getTime() - 24 * 60 * 60 * 1000), timeZone);
}

/** History timestamps: "Today, 11:42 AM", "Yesterday, 3:10 PM", or "Fri, Dec 4, 10:00 AM". */
export function formatHistoryTime(iso: string, now = new Date(), timeZone = guessTimeZone()): string {
  const date = parseIso(iso) || new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const at = partsInZone(date, timeZone);
  const today = partsInZone(now, timeZone);
  const time = formatClock(clockParts(date, timeZone), true);
  if (at.year === today.year && at.month === today.month && at.day === today.day) {
    return `Today, ${time}`;
  }
  const yest = yesterdayParts(now, timeZone);
  if (at.year === yest.year && at.month === yest.month && at.day === yest.day) {
    return `Yesterday, ${time}`;
  }
  return `${formatDateShort(date, timeZone, now)}, ${time}`;
}

/** Replace raw ISO timestamps (and ISO ranges) inside a sentence with friendly text. */
export function formatIsoInText(text: string, timeZone = guessTimeZone(), now = new Date()): string {
  if (!text) return text;
  const rangeRe = new RegExp(ISO_RANGE_RE.source, 'g');
  const isoRe = new RegExp(ISO_INSTANT, 'g');
  let out = text.replace(rangeRe, (_m, start: string, end: string) =>
    formatEventRange(start, end, timeZone, now)
  );
  out = out.replace(isoRe, (iso) => formatFriendlyInstant(iso, timeZone, now));
  return out;
}

/**
 * Turn a date/time string into a zoned offset ISO in `timeZone`.
 * Offset-less values (including date-only) are treated as wall time in that zone,
 * so Calendar receives the instant the user meant.
 */
export function ensureZonedIso(value: string, timeZone = guessTimeZone()): string {
  const trimmed = value.trim();
  if (!trimmed) return trimmed;
  if (/Z$|[+-]\d{2}:\d{2}$/.test(trimmed) && parseIso(trimmed)) {
    return formatInZone(parseIso(trimmed) as Date, timeZone);
  }
  const m = trimmed.match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2})(?::\d{2})?)?/);
  if (m) return dateTimeInputsToIso(m[1], m[2] || '00:00', timeZone);
  const parsed = parseIso(trimmed);
  return parsed ? formatInZone(parsed, timeZone) : trimmed;
}

export function isoToDateInput(iso: string, timeZone = guessTimeZone()): { date: string; time: string } | null {
  const date = parseIso(iso);
  if (!date) return null;
  const p = partsInZone(date, timeZone);
  return {
    date: `${pad(p.year, 4)}-${pad(p.month, 2)}-${pad(p.day, 2)}`,
    time: `${pad(p.hour, 2)}:${pad(p.minute, 2)}`,
  };
}

/** Build a zoned ISO string from `<input type="date">` and `<input type="time">` values. */
export function dateTimeInputsToIso(date: string, time: string, timeZone = guessTimeZone()): string {
  const dm = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const tm = time.match(/^(\d{1,2}):(\d{2})$/);
  if (!dm || !tm) return '';
  const instant = wallTimeToDate(
    Number(dm[1]),
    Number(dm[2]),
    Number(dm[3]),
    Number(tm[1]),
    Number(tm[2]),
    timeZone
  );
  return formatInZone(instant, timeZone);
}
