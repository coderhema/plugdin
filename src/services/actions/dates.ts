const WEEKDAYS: Record<string, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

const DEFAULT_ZONE = 'Africa/Lagos';

/** Format a Date as an ISO-like local datetime with a fixed offset for a zone. */
export function formatInZone(date: Date, timeZone = DEFAULT_ZONE): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value])
  ) as Record<string, string>;
  const asUtc = Date.parse(
    `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}Z`
  );
  const offsetMin = Math.round((asUtc - date.getTime()) / 60000);
  const sign = offsetMin >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMin);
  const oh = String(Math.floor(abs / 60)).padStart(2, '0');
  const om = String(abs % 60).padStart(2, '0');
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}${sign}${oh}:${om}`;
}

function partsInZone(date: Date, timeZone = DEFAULT_ZONE) {
  const bag = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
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
    weekday: (bag.weekday || '').toLowerCase(),
  };
}

/** Build a Date for a civil wall time in the given zone (Africa/Lagos has no DST). */
function wallTimeToDate(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone = DEFAULT_ZONE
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
 * Default zone is Africa/Lagos. Events last one hour unless an end time is given.
 */
export function parseEventTime(text: string, now = new Date(), timeZone = DEFAULT_ZONE): ParsedEventTime | null {
  const iso = text.match(/(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:[+-]\d{2}:\d{2}|Z)?)/);
  if (iso) {
    const startDate = new Date(iso[1].length === 16 ? `${iso[1]}:00` : iso[1]);
    if (Number.isNaN(startDate.getTime())) return null;
    const endDate = new Date(startDate.getTime() + 60 * 60 * 1000);
    const start = formatInZone(startDate, timeZone);
    const end = formatInZone(endDate, timeZone);
    return { start, end, timeZone, label: `${start} – ${end}` };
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
        const alreadyPassed = today.hour > clock.hour || (today.hour === clock.hour && today.minute >= clock.minute);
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
  return { start, end, timeZone, label: `${start} – ${end} (${timeZone})` };
}
