import { useState } from 'react';
import { useAppStore } from '../../state/AppStore';
import type { ConnectionItem, ConnectionStatus } from '../../types';
import { formatDateTime } from '../../utils/format';
import { ConnectorIcon } from '../Icons';
import { Sheet } from '../Sheet';

const STATUS_LABEL: Record<ConnectionStatus, { text: string; tone: string }> = {
  connected: { text: 'Connected · auto-syncing', tone: 'text-device' },
  needs_attention: { text: 'Permission expired', tone: 'text-danger' },
  not_connected: { text: 'Ready to connect', tone: 'text-smoke' },
  preview: { text: 'Read-only preview', tone: 'text-muted' },
};

export function ConnectionsMiniList({ onOpenMcp }: { onOpenMcp: () => void }) {
  const { assistant, connections, setConnections, showToast, isOffline } = useAppStore();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = connections.find((c) => c.id === selectedId) ?? null;

  const updateConn = (id: string, patch: Partial<ConnectionItem>, notice: string) => {
    setConnections((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    showToast({ message: notice });
  };

  return (
    <section
      aria-labelledby="connections-mini-heading"
      className="space-y-2.5 pt-5 border-t border-hairline"
    >
      <div className="space-y-0.5">
        <h3 id="connections-mini-heading" className="text-sm font-semibold text-ink">
          Plug in your tools
        </h3>
        <p className="text-xs text-muted">
          Read-only links to spreadsheets, folders, and inboxes — no code needed.
        </p>
      </div>

      <ul className="divide-y divide-hairline border-t border-hairline">
        {connections.map((item) => {
          const st = STATUS_LABEL[item.status];
          const isConnected = item.status === 'connected';
          return (
            <li key={item.id} className="py-3 flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <ConnectorIcon glyph={item.glyph} size={17} filled={isConnected} />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink truncate">{item.name}</p>
                  <p className={`text-xs truncate ${st.tone}`}>{st.text}</p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {item.isCustomToolLink ? (
                  <button
                    type="button"
                    onClick={onOpenMcp}
                    className="btn-secondary min-h-[34px] py-1 px-2.5 text-xs"
                  >
                    Open MCP
                  </button>
                ) : item.status === 'not_connected' ? (
                  <button
                    type="button"
                    disabled={isOffline}
                    onClick={() =>
                      updateConn(
                        item.id,
                        { status: 'connected', lastSyncAt: new Date().toISOString() },
                        `Connected ${item.name}.`
                      )
                    }
                    className="btn-primary min-h-[34px] py-1 px-3 text-xs"
                  >
                    Connect
                  </button>
                ) : item.status === 'needs_attention' ? (
                  <button
                    type="button"
                    disabled={isOffline}
                    onClick={() =>
                      updateConn(
                        item.id,
                        {
                          status: 'connected',
                          lastSyncAt: new Date().toISOString(),
                          detailNote: 'Folder permission renewed. Syncing nightly.',
                        },
                        `Reconnected ${item.name}.`
                      )
                    }
                    className="btn-primary min-h-[34px] py-1 px-3 text-xs"
                  >
                    Reconnect
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    className="btn-secondary min-h-[34px] py-1 px-2.5 text-xs"
                  >
                    Manage
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <Sheet
        open={selected !== null}
        onClose={() => setSelectedId(null)}
        title={selected ? selected.name : 'Manage source'}
        description={selected?.scope}
      >
        {selected && (
          <div className="space-y-5">
            <div className="space-y-1.5">
              <p className="text-xs font-mono text-muted">What {assistant.name} reads</p>
              <p className="text-sm text-ink leading-relaxed">{selected.reads}</p>
              <p className="text-xs text-muted">{selected.detailNote}</p>
            </div>

            <dl className="space-y-2 border-y border-hairline py-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Status</dt>
                <dd className="font-mono text-xs text-ink">{selected.status.replace('_', ' ')}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Last sync</dt>
                <dd className="font-mono text-xs text-ink tabular-nums">
                  {formatDateTime(selected.lastSyncAt)}
                </dd>
              </div>
            </dl>

            <div className="space-y-2">
              {selected.status === 'connected' && (
                <>
                  <button
                    type="button"
                    disabled={isOffline}
                    onClick={() =>
                      updateConn(
                        selected.id,
                        { lastSyncAt: new Date().toISOString() },
                        `Synced ${selected.name}.`
                      )
                    }
                    className="btn-primary w-full"
                  >
                    Sync now
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      updateConn(
                        selected.id,
                        { status: 'not_connected', lastSyncAt: null },
                        `Disconnected ${selected.name}.`
                      );
                      setSelectedId(null);
                    }}
                    className="btn-secondary w-full"
                  >
                    Disconnect source
                  </button>
                </>
              )}
              {selected.status === 'preview' && (
                <button
                  type="button"
                  onClick={() => {
                    updateConn(
                      selected.id,
                      { status: 'connected', lastSyncAt: new Date().toISOString() },
                      `Enabled preview for ${selected.name}.`
                    );
                    setSelectedId(null);
                  }}
                  className="btn-primary w-full"
                >
                  Enable read-only preview
                </button>
              )}
            </div>
          </div>
        )}
      </Sheet>
    </section>
  );
}
