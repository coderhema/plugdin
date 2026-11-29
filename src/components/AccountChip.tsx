import { useEffect, useId, useRef, useState } from 'react';
import { Avatar } from './Avatar';
import { ChevronDownIcon } from './Icons';
import { useSession } from '../services/session/SessionProvider';

interface AccountChipProps {
  compact?: boolean;
}

export function AccountChip({ compact = false }: AccountChipProps) {
  const { account, busy, error, continueWithGoogle, signOutToGuest, clearError } = useSession();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!account) return null;

  const label = account.isAnonymous ? 'Guest' : account.displayName;
  const photo = account.photoURL;

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        data-testid="account-chip"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        title={account.email || label}
        onClick={() => {
          clearError();
          setOpen((v) => !v);
        }}
        className="btn-press inline-flex items-center gap-1.5 min-h-[32px] max-w-[11.5rem] pl-0.5 pr-1.5 rounded-lg text-xs font-medium text-ink hover:bg-subtle bg-transparent border-0 cursor-pointer"
      >
        {photo ? (
          <img
            src={photo}
            alt=""
            referrerPolicy="no-referrer"
            className="h-7 w-7 rounded-[6px] object-cover shrink-0"
          />
        ) : (
          <Avatar name={label} size="xs" tone="neutral" />
        )}
        {!compact && <span className="truncate">{label}</span>}
        <ChevronDownIcon size={12} className={`shrink-0 text-smoke transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          className="absolute right-0 top-full z-40 mt-1 min-w-[11.5rem] rounded-lg border border-hairline bg-surface shadow-sm py-1"
        >
          <div className="px-3 py-1.5 border-b border-hairline">
            <p className="text-xs font-medium text-ink truncate">{label}</p>
            {account.email ? (
              <p className="text-[11px] text-muted truncate">{account.email}</p>
            ) : (
              <p className="text-[11px] text-muted">On this device</p>
            )}
          </div>
          {account.isAnonymous && (
            <button
              type="button"
              role="menuitem"
              disabled={busy}
              onClick={() => {
                void continueWithGoogle().then((ok) => {
                  if (ok) setOpen(false);
                });
              }}
              className="btn-press w-full text-left px-3 py-1.5 text-[12px] font-medium text-ink hover:bg-subtle bg-transparent border-0 cursor-pointer disabled:opacity-60"
            >
              Continue with Google
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            disabled={busy}
            onClick={() => {
              void signOutToGuest().then((ok) => {
                if (ok) setOpen(false);
              });
            }}
            className="btn-press w-full text-left px-3 py-1.5 text-[12px] font-medium text-ink hover:bg-subtle bg-transparent border-0 cursor-pointer disabled:opacity-60"
          >
            Sign out
          </button>
          {error && (
            <p role="alert" className="px-3 py-1.5 text-[11px] text-danger leading-snug">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
