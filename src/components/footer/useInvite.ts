import { useEffect, useRef, useState } from 'react';
import { queryFlag } from '../../services/ai/config';

const KEY = 'plugdin:footer-invite';
const NEW_VISIT_AFTER_MS = 30 * 60 * 1000;
const QUIET_AFTER_SCROLL_MS = 800;
const DWELL_SECONDS = 20;

interface InviteState {
  visits: number;
  last: number;
  done?: 'shown' | 'used' | 'dismissed';
}

function read(): InviteState {
  try {
    const raw = localStorage.getItem(KEY);
    const v = raw ? (JSON.parse(raw) as Partial<InviteState>) : null;
    const num = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0);
    const done = v?.done === 'shown' || v?.done === 'used' || v?.done === 'dismissed' ? v.done : undefined;
    return { visits: num(v?.visits), last: num(v?.last), ...(done ? { done } : {}) };
  } catch {
    return { visits: 0, last: 0 };
  }
}

function write(s: InviteState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Storage blocked: the prompt then simply never remembers, and never shows twice in one session.
  }
}

/**
 * A one-time, polite "Find Plugdin useful?" prompt. It appears only for a returning visitor (second visit,
 * 30+ minutes after the first), after 20 seconds on the page, while the footer is in view, the tab is
 * visible, nothing is scrolling and no dialog is open. Shown once; the answer is remembered on this device.
 * Add ?invite=1 to the address to see it right away.
 */
export function useFooterInvite(footerRef: React.RefObject<HTMLElement | null>) {
  const [asking, setAsking] = useState(false);
  const shownThisSession = useRef(false);

  useEffect(() => {
    const forced = queryFlag('invite') === '1';
    let state = read();
    if (!state.done) {
      const now = Date.now();
      const fresh = state.visits === 0 || now - state.last > NEW_VISIT_AFTER_MS;
      state = { ...state, visits: state.visits + (fresh ? 1 : 0), last: now };
      write(state);
    }
    if (!forced && (state.done || state.visits < 2)) return;

    const footer = footerRef.current;
    if (!footer) return;
    let inView = false;
    let lastScroll = 0;
    let seconds = 0;
    const io = new IntersectionObserver(([e]) => {
      inView = !!e?.isIntersecting && e.intersectionRatio > 0.5;
    }, { threshold: [0, 0.5, 1] });
    io.observe(footer);
    const onScroll = () => {
      lastScroll = Date.now();
    };
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });

    const timer = window.setInterval(() => {
      if (shownThisSession.current) return;
      if (document.visibilityState !== 'visible') return;
      seconds += 1;
      if (seconds < (forced ? 1 : DWELL_SECONDS) || !inView) return;
      if (Date.now() - lastScroll < QUIET_AFTER_SCROLL_MS) return;
      if (document.querySelector('[role="dialog"]')) return;
      shownThisSession.current = true;
      if (!forced) write({ ...read(), done: 'shown' });
      setAsking(true);
      window.clearInterval(timer);
    }, 1000);

    return () => {
      window.clearInterval(timer);
      io.disconnect();
      window.removeEventListener('scroll', onScroll, { capture: true });
    };
  }, [footerRef]);

  const settle = (how: 'used' | 'dismissed') => {
    write({ ...read(), done: how });
    setAsking(false);
  };
  return { asking, accept: () => settle('used'), dismiss: () => settle('dismissed') };
}
