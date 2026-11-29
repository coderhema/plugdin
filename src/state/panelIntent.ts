/** Lets the footer on the setup page ask the workspace to open on a given panel once it exists. */
export type PanelId = 'files' | 'rules' | 'mcp' | 'team' | 'actions';
export interface PanelIntent {
  panel: PanelId;
  /** id of an element inside the panel to scroll to */
  anchor?: string;
}

let pending: PanelIntent | null = null;

export function setPanelIntent(intent: PanelIntent): void {
  pending = intent;
}

export function takePanelIntent(): PanelIntent | null {
  const p = pending;
  pending = null;
  return p;
}

export function scrollToAnchor(id: string): void {
  window.setTimeout(() => {
    const el = document.getElementById(id);
    if (!el) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  }, 120);
}
