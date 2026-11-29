import { useState } from 'react';
import {
  dateTimeInputsToIso,
  formatEventRange,
  formatFriendlyInstant,
  formatInZone,
  formatIsoInText,
  guessTimeZone,
  isoToDateInput,
  parseIso,
} from '../services/actions/dates';
import type { ActionResult, ActionStep } from '../services/actions/types';
import { ChevronDownIcon, LockIcon } from './Icons';

interface ActionConfirmCardProps {
  step: ActionStep;
  result?: ActionResult;
  dryRun: boolean;
  busy?: boolean;
  onApprove: (edits: Record<string, string>, includeRedacted: boolean) => void;
  onCancel: () => void;
}

const FIELD_INPUT =
  'w-full text-[13px] rounded-md border border-hairline bg-transparent px-2 py-1.5 text-ink';

function stepZone(step: ActionStep): string {
  return step.args.timeZone || guessTimeZone();
}

function displayField(step: ActionStep, field: ActionStep['details'][number]): { label: string; value: string } {
  if (field.key === 'start' && step.args.start) {
    return {
      label: step.args.end ? 'When' : 'Starts',
      value: formatEventRange(step.args.start, step.args.end, stepZone(step)),
    };
  }
  if (field.key === 'due' && (step.args.due || field.value)) {
    return { label: field.label, value: formatFriendlyInstant(step.args.due || field.value, stepZone(step)) };
  }
  return { label: field.label, value: formatIsoInText(field.value) || '—' };
}

function visibleDetails(step: ActionStep): ActionStep['details'] {
  return step.details.filter((d) => {
    if (d.key === 'end' && step.args.start) return false;
    if (d.key === 'timeZone') return false;
    return true;
  });
}

function summaryLine(step: ActionStep): string {
  if (step.args.start) {
    const when = formatEventRange(step.args.start, step.args.end, stepZone(step));
    const title = step.args.title || step.details.find((d) => d.key === 'title')?.value;
    return [title, when].filter(Boolean).join(' · ');
  }
  if (step.args.due) {
    const title = step.args.title || step.details.find((d) => d.key === 'title')?.value;
    return [title, formatFriendlyInstant(step.args.due, stepZone(step))].filter(Boolean).join(' · ');
  }
  return step.details
    .map((d) => formatIsoInText(d.value))
    .filter((v) => v && v !== '—')
    .slice(0, 2)
    .join(' · ');
}

function isMultiline(key: string): boolean {
  return key === 'body' || key === 'description' || key === 'values';
}

function isTimeKey(key: string): boolean {
  return key === 'start' || key === 'end' || key === 'due';
}

function nextDayIso(iso: string, timeZone: string): string {
  const date = parseIso(iso);
  if (!date) return iso;
  return formatInZone(new Date(date.getTime() + 24 * 60 * 60 * 1000), timeZone);
}

export function ActionConfirmCard({
  step,
  result,
  dryRun,
  busy = false,
  onApprove,
  onCancel,
}: ActionConfirmCardProps) {
  const zone = stepZone(step);
  const [editing, setEditing] = useState(false);
  const [edits, setEdits] = useState<Record<string, string>>(() =>
    Object.fromEntries(step.details.map((d) => [d.key, step.args[d.key] ?? d.value]))
  );
  const [includeRedacted, setIncludeRedacted] = useState(step.includeRedacted);
  const [detailsOpen, setDetailsOpen] = useState(false);

  const startParts = isoToDateInput(edits.start || step.args.start || '', zone);
  const endParts = isoToDateInput(edits.end || step.args.end || '', zone);
  const dueParts = isoToDateInput(edits.due || step.args.due || '', zone);
  const [eventDate, setEventDate] = useState(startParts?.date ?? dueParts?.date ?? '');
  const [startTime, setStartTime] = useState(startParts?.time ?? '');
  const [endTime, setEndTime] = useState(endParts?.time ?? '');
  const [dueTime, setDueTime] = useState(dueParts?.time ?? '');

  const done = step.status === 'done' || step.status === 'error' || Boolean(result);
  const cancelled = step.status === 'cancelled';
  const showFields = editing || detailsOpen;
  const lead = summaryLine({ ...step, args: { ...step.args, ...edits } });
  const calendar = step.kind === 'create_calendar_event';
  const task = step.kind === 'create_task';

  const setArg = (key: string, value: string) => setEdits((prev) => ({ ...prev, [key]: value }));

  const applyEventTimes = (date: string, start: string, end: string) => {
    if (!date || !start) return;
    const startIso = dateTimeInputsToIso(date, start, zone);
    let endIso = end ? dateTimeInputsToIso(date, end, zone) : '';
    const startAt = parseIso(startIso);
    const endAt = parseIso(endIso);
    if (startIso && endIso && startAt && endAt && endAt.getTime() <= startAt.getTime()) {
      endIso = nextDayIso(endIso, zone);
    }
    setEdits((prev) => ({ ...prev, start: startIso, end: endIso, timeZone: zone }));
  };

  const applyDue = (date: string, time: string) => {
    if (!date) return;
    setArg('due', dateTimeInputsToIso(date, time || '09:00', zone));
    setArg('timeZone', zone);
  };

  const approve = () => {
    if (calendar && eventDate && startTime) applyEventTimes(eventDate, startTime, endTime);
    if (task && eventDate) applyDue(eventDate, dueTime);
    const next = { ...edits };
    if (calendar && eventDate && startTime) {
      const startIso = dateTimeInputsToIso(eventDate, startTime, zone);
      let endIso = endTime ? dateTimeInputsToIso(eventDate, endTime, zone) : '';
      const startAt = parseIso(startIso);
      const endAt = parseIso(endIso);
      if (startIso && endIso && startAt && endAt && endAt.getTime() <= startAt.getTime()) {
        endIso = nextDayIso(endIso, zone);
      }
      next.start = startIso;
      next.end = endIso;
      next.timeZone = zone;
    }
    if (task && eventDate) {
      next.due = dateTimeInputsToIso(eventDate, dueTime || '09:00', zone);
      next.timeZone = zone;
    }
    onApprove(next, includeRedacted);
  };

  if (cancelled) {
    return (
      <div className="action-card">
        <p className="text-[13px] font-medium text-ink">{step.title}</p>
        <p className="text-[11px] text-muted mt-0.5">Cancelled. Nothing was sent.</p>
      </div>
    );
  }

  if (done && result) {
    return null;
  }

  const dateTimeFields = (
    <>
      <label className="block space-y-0.5">
        <span className="text-[11px] text-muted">{calendar ? 'Date' : 'Due date'}</span>
        <input
          type="date"
          value={eventDate}
          onChange={(e) => {
            const date = e.target.value;
            setEventDate(date);
            if (calendar) applyEventTimes(date, startTime, endTime);
            else applyDue(date, dueTime);
          }}
          className={FIELD_INPUT}
        />
      </label>
      {calendar ? (
        <div className="grid grid-cols-2 gap-1.5">
          <label className="block space-y-0.5">
            <span className="text-[11px] text-muted">Start</span>
            <input
              type="time"
              value={startTime}
              onChange={(e) => {
                const time = e.target.value;
                setStartTime(time);
                applyEventTimes(eventDate, time, endTime);
              }}
              className={FIELD_INPUT}
            />
          </label>
          <label className="block space-y-0.5">
            <span className="text-[11px] text-muted">End</span>
            <input
              type="time"
              value={endTime}
              onChange={(e) => {
                const time = e.target.value;
                setEndTime(time);
                applyEventTimes(eventDate, startTime, time);
              }}
              className={FIELD_INPUT}
            />
          </label>
        </div>
      ) : (
        <label className="block space-y-0.5">
          <span className="text-[11px] text-muted">Time</span>
          <input
            type="time"
            value={dueTime}
            onChange={(e) => {
              const time = e.target.value;
              setDueTime(time);
              applyDue(eventDate, time);
            }}
            className={FIELD_INPUT}
          />
        </label>
      )}
    </>
  );

  return (
    <div
      role="region"
      aria-label={`Confirm ${step.title}`}
      className="action-card space-y-2"
      data-testid="action-confirm-card"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 leading-snug">
          <p className="text-[13px] font-medium text-ink">{step.title}</p>
          <p className="text-[11px] text-smoke">{step.where}</p>
        </div>
        {dryRun && <span className="action-chip shrink-0 mt-0.5">Preview, not sent</span>}
      </div>

      {editing ? (
        <div className="space-y-1.5">
          {visibleDetails(step).map((field) => {
            if (isTimeKey(field.key)) return null;
            return (
              <label key={field.key} className="block space-y-0.5">
                <span className="text-[11px] text-muted">{field.label}</span>
                {isMultiline(field.key) ? (
                  <textarea
                    value={edits[field.key] ?? ''}
                    onChange={(e) => setArg(field.key, e.target.value)}
                    rows={3}
                    className={FIELD_INPUT}
                  />
                ) : (
                  <input
                    value={edits[field.key] ?? ''}
                    onChange={(e) => setArg(field.key, e.target.value)}
                    className={FIELD_INPUT}
                  />
                )}
              </label>
            );
          })}
          {(calendar || (task && (step.args.due || eventDate))) && dateTimeFields}
        </div>
      ) : (
        <>
          {lead && !showFields && (
            <p className="text-[11px] text-ink/90 leading-snug line-clamp-2">{lead}</p>
          )}
          {showFields && (
            <dl className="space-y-1">
              {visibleDetails(step).map((field) => {
                const shown = displayField({ ...step, args: { ...step.args, ...edits } }, field);
                return (
                  <div key={field.key} className="grid grid-cols-[5.25rem_1fr] gap-x-2 gap-y-0 text-[11px] leading-snug">
                    <dt className="text-smoke pt-px">{shown.label}</dt>
                    <dd className="text-ink break-words">{shown.value}</dd>
                  </div>
                );
              })}
            </dl>
          )}
        </>
      )}

      {step.details.length > 0 && !editing && (
        <button
          type="button"
          aria-expanded={detailsOpen}
          onClick={() => setDetailsOpen((v) => !v)}
          className="btn-press inline-flex items-center gap-0.5 text-[11px] text-muted hover:text-ink bg-transparent border-0 cursor-pointer p-0 min-h-[28px]"
        >
          Details
          <ChevronDownIcon
            size={12}
            className={`transition-transform ${detailsOpen ? 'rotate-180' : ''}`}
          />
        </button>
      )}

      {step.confidential && (
        <label className="flex items-start gap-1.5 text-[11px] text-ink leading-snug">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={includeRedacted}
            onChange={(e) => setIncludeRedacted(e.target.checked)}
          />
          <span>
            <LockIcon size={11} filled className="inline -mt-0.5 mr-1 text-danger" />
            Include a redacted excerpt from Confidential file “{step.confidential.docName}”. The full file stays on this
            device.
          </span>
        </label>
      )}

      <div className="flex flex-wrap items-center gap-x-1 gap-y-1 pt-0.5">
        <button type="button" disabled={busy} onClick={approve} className="btn-primary btn-compact">
          {busy ? 'Working…' : dryRun ? 'Approve preview' : 'Approve'}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setEditing((v) => !v);
            setDetailsOpen(true);
          }}
          className="btn-press inline-flex items-center justify-center min-h-8 px-2.5 text-[11px] font-medium text-muted hover:text-ink bg-transparent border-0 cursor-pointer"
        >
          {editing ? 'Done' : 'Edit'}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          className="btn-press inline-flex items-center justify-center min-h-8 px-2.5 text-[11px] font-medium text-muted hover:text-ink bg-transparent border-0 cursor-pointer"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
