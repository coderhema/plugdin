import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { isVisible, prefersReducedMotion } from './motion';

export interface TourStep {
  /** CSS selector of the thing to point at. Steps whose target isn't on screen are skipped. */
  target: string;
  title: string;
  body: string;
}

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

const PAD = 8;
const GAP = 14;
const CARD_W = 300;

function boxOf(el: HTMLElement): Box {
  const r = el.getBoundingClientRect();
  return { top: r.top, left: r.left, width: r.width, height: r.height };
}

/** Steps that can actually be pointed at right now. */
export function availableSteps(steps: TourStep[]): TourStep[] {
  return steps.filter((s) => isVisible(document.querySelector(s.target)));
}

interface Props {
  steps: TourStep[];
  onClose: () => void;
}

/**
 * A short guided look at the page: a spotlight moves between elements and a card explains each one.
 * Esc closes, arrow keys or Enter move on, Tab stays inside the card. Reduced motion: no movement,
 * no easing, no smooth scroll. Focus returns to whatever opened it.
 */
export function Tour({ steps, onClose }: Props) {
  const [index, setIndex] = useState(0);
  const [spot, setSpot] = useState<Box | null>(null);
  const [cardH, setCardH] = useState(170);
  const [vw, setVw] = useState(() => window.innerWidth);
  const [vh, setVh] = useState(() => window.innerHeight);
  const cardRef = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(document.activeElement as HTMLElement | null);
  const reduced = prefersReducedMotion();
  const step = steps[index];
  const last = index === steps.length - 1;

  const close = useCallback(() => {
    onClose();
    const back = opener.current;
    window.setTimeout(() => back?.isConnected && back.focus({ preventScroll: true }), 0);
  }, [onClose]);

  const next = useCallback(() => (last ? close() : setIndex((i) => i + 1)), [last, close]);
  const back = useCallback(() => setIndex((i) => Math.max(0, i - 1)), []);

  // Point at the current target, keep following it while the page moves.
  useLayoutEffect(() => {
    const el = step ? (document.querySelector(step.target) as HTMLElement | null) : null;
    if (!el || !isVisible(el)) {
      setSpot(null);
      return;
    }
    el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center', inline: 'nearest' });
    const measure = () => {
      setVw(document.documentElement.clientWidth);
      setVh(window.innerHeight);
      setSpot(boxOf(el));
    };
    measure();
    const settle = window.setTimeout(measure, reduced ? 0 : 340);
    window.addEventListener('scroll', measure, true);
    window.addEventListener('resize', measure);
    return () => {
      window.clearTimeout(settle);
      window.removeEventListener('scroll', measure, true);
      window.removeEventListener('resize', measure);
    };
  }, [step, reduced]);

  useLayoutEffect(() => {
    if (cardRef.current) setCardH(cardRef.current.offsetHeight);
  }, [index, spot]);

  useEffect(() => {
    const t = window.setTimeout(() => cardRef.current?.querySelector<HTMLElement>('[data-tour-primary]')?.focus({ preventScroll: true }), 40);
    return () => window.clearTimeout(t);
  }, [index]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        // Enter on a focused button should press that button, not skip ahead.
        if (e.key === 'Enter' && (document.activeElement as HTMLElement | null)?.tagName === 'BUTTON') return;
        e.preventDefault();
        next();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        back();
      } else if (e.key === 'Tab') {
        const items = cardRef.current?.querySelectorAll<HTMLElement>('button:not([disabled])');
        if (!items?.length) return;
        const first = items[0];
        const tail = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          tail.focus();
        } else if (!e.shiftKey && document.activeElement === tail) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close, next, back]);

  if (!step || !spot) return null;

  const cardW = Math.min(CARD_W, vw - 24);
  const ring = { top: spot.top - PAD, left: spot.left - PAD, width: spot.width + PAD * 2, height: spot.height + PAD * 2 };
  const below = ring.top + ring.height + GAP;
  const above = ring.top - GAP - cardH;
  let cardTop = below + cardH <= vh - 12 ? below : above >= 12 ? above : Math.min(Math.max(12, vh - 12 - cardH), below);
  const overlaps = cardTop < ring.top + ring.height && cardTop + cardH > ring.top;
  if (overlaps) cardTop = ring.top + ring.height / 2 < vh / 2 ? vh - 12 - cardH : 12;
  const cardLeft = Math.min(Math.max(12, ring.left + ring.width / 2 - cardW / 2), vw - 12 - cardW);
  const move = reduced ? 'none' : 'top 340ms cubic-bezier(0.16,1,0.3,1), left 340ms cubic-bezier(0.16,1,0.3,1), width 340ms cubic-bezier(0.16,1,0.3,1), height 340ms cubic-bezier(0.16,1,0.3,1)';

  return createPortal(
    <div className="fixed inset-0 z-[60]" role="presentation">
      <div className="absolute inset-0" aria-hidden="true" />
      <div
        aria-hidden="true"
        className="fixed rounded-2xl pointer-events-none"
        style={{
          ...ring,
          transition: move,
          boxShadow: '0 0 0 9999px rgba(10, 12, 16, 0.5)',
          outline: '2px solid var(--color-accent)',
          outlineOffset: 0,
        }}
      />
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-body"
        className={`fixed rounded-2xl border border-hairline bg-surface text-ink p-4 space-y-3 shadow-[0_8px_30px_rgba(0,0,0,0.16)] ${reduced ? '' : 'footer-tour-card'}`}
        style={{ top: cardTop, left: cardLeft, width: cardW, transition: reduced ? 'none' : 'top 340ms cubic-bezier(0.16,1,0.3,1), left 340ms cubic-bezier(0.16,1,0.3,1)' }}
      >
        <div className="space-y-1">
          <h3 id="tour-title" className="text-sm font-semibold text-ink leading-snug">
            {step.title}
          </h3>
          <p id="tour-body" className="text-xs text-muted leading-relaxed">
            {step.body}
          </p>
        </div>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {steps.map((s, i) => (
              <span
                key={s.target}
                className="h-1.5 rounded-full bg-hairline"
                style={{
                  width: i === index ? 16 : 6,
                  background: i === index ? 'var(--color-ink)' : undefined,
                  transition: reduced ? 'none' : 'width 200ms cubic-bezier(0.16,1,0.3,1)',
                }}
              />
            ))}
          </div>
          <span className="sr-only">{`Step ${index + 1} of ${steps.length}`}</span>
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={close} className="btn-press min-h-[32px] px-2.5 rounded-lg text-xs text-muted hover:text-ink bg-transparent border-0 cursor-pointer">
              Skip
            </button>
            {index > 0 && (
              <button type="button" onClick={back} className="btn-secondary min-h-[32px] py-1 px-3 text-xs">
                Back
              </button>
            )}
            <button type="button" data-tour-primary="" onClick={next} className="btn-primary min-h-[32px] py-1 px-3 text-xs">
              {last ? 'Done' : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
