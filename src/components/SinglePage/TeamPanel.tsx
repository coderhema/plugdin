import { useRef, useState, type FormEvent } from 'react';
import { useAppStore } from '../../state/AppStore';
import type { TeamRole } from '../../types';
import { Avatar, AvatarGroup, type AvatarStatus } from '../Avatar';
import { TeamActivityLog } from '../TeamActivityLog';

const ROLES: { id: TeamRole; label: string; summary: string }[] = [
  { id: 'Asker', label: 'Asker', summary: 'Ask Ada questions' },
  { id: 'Editor', label: 'Editor', summary: 'Upload & lock files' },
  { id: 'Owner', label: 'Owner', summary: 'Change rules & team' },
];

function memberStatus(index: number): AvatarStatus {
  if (index === 0 || index === 1 || index === 3) return 'online';
  if (index === 2) return 'busy';
  return 'offline';
}

export function TeamPanel() {
  const { assistant, team, setTeam, activityLog, showToast } = useAppStore();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<TeamRole>('Asker');
  const [error, setError] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  const localCount = activityLog.filter((e) => e.origin === 'on_device').length;
  const cloudCount = activityLog.filter((e) => e.origin === 'cloud').length;

  const handleInvite = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes('@') || !trimmed.includes('.')) {
      setError('Enter a valid work email such as bayo@okaforfreight.ng.');
      emailRef.current?.focus();
      return;
    }
    setError(null);
    const displayName = trimmed
      .split('@')[0]
      .replace(/[._-]/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());
    setTeam((prev) => [
      ...prev,
      {
        id: `tm-${Date.now()}`,
        name: displayName,
        email: trimmed,
        role,
        department: 'Lagos Operations',
        addedAt: new Date().toISOString(),
      },
    ]);
    setEmail('');
    showToast({ message: `Invited ${displayName} as ${role}.` });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <h2 className="astryx-heading-2 text-ink">{assistant.companyName} team</h2>
          <p className="astryx-supporting tabular-nums">
            {team.length} active · {localCount} local · {cloudCount} cloud
          </p>
        </div>
        <AvatarGroup
          size="sm"
          max={4}
          members={team.map((m, i) => ({ id: m.id, name: m.name, status: memberStatus(i) }))}
        />
      </div>

      {/* Friendly No-Code Invite Form with Visual Role Picker */}
      <form
        onSubmit={handleInvite}
        className="rounded-xl border border-hairline bg-subtle/60 p-3.5 space-y-3"
        noValidate
      >
        <div className="space-y-1">
          <label htmlFor="sp-invite-email" className="block text-xs font-medium text-ink">
            Invite a colleague
          </label>
          <input
            ref={emailRef}
            id="sp-invite-email"
            name="inviteEmail"
            type="email"
            inputMode="email"
            spellCheck={false}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="bayo@okaforfreight.ng"
            className="inset-well w-full min-h-[38px] px-3 text-sm placeholder:text-smoke bg-surface"
          />
        </div>

        <fieldset className="space-y-1.5">
          <legend className="text-xs font-medium text-muted">What can they do?</legend>
          <div role="radiogroup" aria-label="Colleague role" className="grid grid-cols-3 gap-1.5">
            {ROLES.map((item) => {
              const active = role === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setRole(item.id)}
                  className={`btn-press rounded-lg border px-2 py-2 text-left cursor-pointer space-y-0.5 ${
                    active
                      ? 'bg-accent text-accent-ink border-accent'
                      : 'bg-surface text-ink border-hairline hover:border-edge'
                  }`}
                >
                  <span className="block text-xs font-semibold leading-tight">{item.label}</span>
                  <span
                    className={`block text-[11px] leading-tight ${
                      active ? 'opacity-80' : 'text-muted'
                    }`}
                  >
                    {item.id === 'Asker' ? `Ask ${assistant.name} questions` : item.summary}
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>

        {error && <p className="text-xs text-danger font-medium">{error}</p>}

        <button type="submit" className="btn-primary w-full text-xs min-h-[38px]">
          Send invite
        </button>
      </form>

      {/* Team Members List */}
      <div className="space-y-2">
        <h3 className="astryx-heading-3 text-ink">Members</h3>
        <ul className="divide-y divide-hairline border-t border-hairline">
          {team.map((member, idx) => (
            <li key={member.id} className="py-3 space-y-2">
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar name={member.name} size="md" status={memberStatus(idx)} />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink truncate">{member.name}</p>
                    <p className="text-xs text-smoke truncate">
                      {member.department} · <span translate="no">{member.email}</span>
                    </p>
                  </div>
                </div>

                {confirmRemoveId === member.id ? (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setTeam((prev) => prev.filter((m) => m.id !== member.id));
                        setConfirmRemoveId(null);
                        showToast({ message: `Removed ${member.name}.` });
                      }}
                      className="btn-press min-h-[30px] px-2.5 rounded-lg border border-danger/40 bg-ember-hush text-danger text-xs font-medium cursor-pointer"
                    >
                      Remove
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRemoveId(null)}
                      className="btn-press min-h-[30px] px-2 rounded-lg border border-hairline bg-surface text-xs text-muted cursor-pointer"
                    >
                      Keep
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmRemoveId(member.id)}
                    className="btn-press min-h-[30px] px-2 rounded-lg text-xs text-muted hover:text-danger bg-transparent border-0 cursor-pointer shrink-0"
                  >
                    Remove
                  </button>
                )}
              </div>

              {/* 1-Tap Role Switcher */}
              <div
                role="radiogroup"
                aria-label={`Role for ${member.name}`}
                className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-subtle border border-hairline"
              >
                {ROLES.map((item) => {
                  const active = member.role === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => {
                        setTeam((prev) =>
                          prev.map((m) => (m.id === member.id ? { ...m, role: item.id } : m))
                        );
                        showToast({ message: `${member.name} is now ${item.label}.` });
                      }}
                      className={`btn-press min-h-[28px] rounded-md text-xs cursor-pointer ${
                        active
                          ? 'bg-surface text-ink font-semibold border border-hairline'
                          : 'bg-transparent text-muted hover:text-ink font-medium border border-transparent'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="pt-5 border-t border-hairline">
        <TeamActivityLog entries={activityLog} assistantName={assistant.name} />
      </div>
    </div>
  );
}
