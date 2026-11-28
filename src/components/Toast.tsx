import { useAppStore } from '../state/AppStore';
import { CloseIcon } from './Icons';

export function Toast() {
  const { toast, dismissToast } = useAppStore();

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="fixed bottom-5 right-4 left-4 sm:left-auto sm:w-[380px] z-40 pointer-events-none"
    >
      {toast && (
        <div className="pointer-events-auto sheet-surface rounded-2xl px-4 py-3 flex items-center justify-between gap-3 border border-edge">
          <p className="text-sm text-ink min-w-0">{toast.message}</p>
          <div className="flex items-center gap-2 shrink-0">
            {toast.onUndo && (
              <button
                type="button"
                onClick={() => {
                  toast.onUndo?.();
                  dismissToast();
                }}
                className="btn-press min-h-[34px] px-3 py-1 rounded-lg bg-accent text-accent-ink text-xs font-medium cursor-pointer"
              >
                {toast.undoLabel ?? 'Undo'}
              </button>
            )}
            <button
              type="button"
              onClick={dismissToast}
              aria-label="Dismiss notification"
              className="btn-press inline-flex items-center justify-center h-8 w-8 rounded-lg text-muted hover:text-ink hover:bg-subtle cursor-pointer"
            >
              <CloseIcon size={15} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
