import { useCallback, useRef, useState, type ReactNode } from 'react';
import { useAi } from '../services/ai/AiProvider';
import { useAppStore } from '../state/AppStore';
import { HalftoneBand } from './footer/HalftoneBand';
import { prefersReducedMotion, scrollParent } from './footer/motion';
import { availableSteps, Tour, type TourStep } from './footer/Tour';
import { useFooterInvite } from './footer/useInvite';
import { Sheet } from './Sheet';

export type { TourStep };

export interface FooterLink {
  label: string;
  onClick: () => void;
}

interface SiteFooterProps {
  product: FooterLink[];
  developers: FooterLink[];
  /** The one quiet call to action that sits under the tagline, and in the one-time prompt. */
  invite: FooterLink;
  tour: TourStep[];
}

type AboutSheet = 'hybrid' | 'privacy' | null;

const linkClass =
  'footer-link btn-press text-left text-xs text-muted hover:text-ink bg-transparent border-0 p-0 min-h-[28px] cursor-pointer';

function renderColumn(title: string, links: FooterLink[]): ReactNode {
  return (
    <nav aria-label={title} className="space-y-1.5">
      <p className="text-[11px] font-medium text-smoke">{title}</p>
      <ul className="flex flex-col list-none p-0 m-0">
        {links.map((l) => (
          <li key={l.label}>
            <button type="button" onClick={l.onClick} className={linkClass}>
              {l.label}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Jump to the top of whatever scrolls, then put keyboard focus back at the top of the page. */
function goToTop(from: HTMLElement | null) {
  const target = scrollParent(from);
  const behavior: ScrollBehavior = prefersReducedMotion() ? 'auto' : 'smooth';
  if (target) target.scrollTo({ top: 0, behavior });
  else window.scrollTo({ top: 0, behavior });
  const anchor = (target ?? document.querySelector('main') ?? document.body) as HTMLElement;
  const prior = anchor.getAttribute('tabindex');
  anchor.setAttribute('tabindex', '-1');
  anchor.focus({ preventScroll: true });
  anchor.style.outline = 'none';
  window.setTimeout(() => {
    if (prior === null) anchor.removeAttribute('tabindex');
    anchor.style.outline = '';
  }, 0);
}

export function SiteFooter({ product, developers, invite, tour }: SiteFooterProps) {
  const ai = useAi();
  const { showToast } = useAppStore();
  const [sheet, setSheet] = useState<AboutSheet>(null);
  const [touring, setTouring] = useState<TourStep[] | null>(null);
  const rootRef = useRef<HTMLElement>(null);
  const pillRef = useRef<HTMLButtonElement>(null);
  const { asking, accept, dismiss } = useFooterInvite(rootRef);

  const closeSheet = useCallback(() => setSheet(null), []);
  const closeTour = useCallback(() => setTouring(null), []);

  const startTour = () => {
    const steps = availableSteps(tour);
    if (steps.length === 0) {
      showToast({ message: 'Nothing to point at on this screen yet.' });
      return;
    }
    setTouring(steps);
  };

  const dismissInvite = () => {
    const focusWasOnDismiss = (document.activeElement as HTMLElement | null)?.dataset.inviteDismiss !== undefined;
    dismiss();
    if (focusWasOnDismiss) pillRef.current?.focus({ preventScroll: true });
  };

  return (
    <footer
      ref={rootRef}
      className="w-full max-w-[660px] mx-auto mt-14 pt-6 border-t border-hairline space-y-6"
      onKeyDown={(e) => {
        if (asking && e.key === 'Escape' && !e.defaultPrevented) {
          e.preventDefault();
          dismissInvite();
        }
      }}
    >
      <div className="grid grid-cols-2 sm:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))] gap-x-6 gap-y-6">
        <div className="col-span-2 sm:col-span-1 space-y-3">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-ink" translate="no">
              Plugdin
            </p>
            <p className="text-xs text-muted leading-relaxed max-w-[30ch]">An assistant that answers from your own files.</p>
          </div>
          <div
            role="group"
            aria-label="Try it"
            className={`flex flex-wrap items-center gap-x-2 gap-y-1 ${
              asking ? 'footer-invite-in rounded-xl bg-surface shadow-[0_0_0_1px_var(--color-hairline)] py-1.5 pl-3 pr-1.5 w-fit max-w-full' : ''
            }`}
          >
            {asking && (
              <p role="status" className="text-xs font-medium text-ink w-full sm:w-auto sm:mr-1">
                Find <span translate="no">Plugdin</span> useful?
              </p>
            )}
            <button
              ref={pillRef}
              type="button"
              onClick={() => {
                if (asking) accept();
                invite.onClick();
              }}
              className={`footer-link btn-press inline-flex items-center h-7 px-3 rounded-full text-xs cursor-pointer border ${
                asking
                  ? 'bg-subtle border-transparent text-ink hover:bg-graphite/70'
                  : 'bg-surface border-hairline text-muted hover:border-edge hover:text-ink'
              }`}
            >
              {invite.label}
            </button>
            {asking && (
              <button
                type="button"
                data-invite-dismiss=""
                onClick={dismissInvite}
                className="footer-link btn-press h-7 px-3 rounded-full text-xs text-muted hover:text-ink hover:bg-subtle bg-transparent border-0 cursor-pointer"
              >
                No thanks
              </button>
            )}
          </div>
        </div>
        {renderColumn('Product', [{ label: 'Show me around', onClick: startTour }, ...product])}
        {renderColumn('Developers', developers)}
        {renderColumn('About', [
          { label: 'How hybrid AI works', onClick: () => setSheet('hybrid') },
          { label: 'Privacy note', onClick: () => setSheet('privacy') },
        ])}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-xs text-smoke">
        <p>
          <span translate="no">Plugdin</span> by Tolulope Olugbemi, 2026
          <span aria-hidden="true"> · </span>
          Built for the Firebase Hybrid AI Hackathon
        </p>
        <button
          type="button"
          onClick={() => goToTop(rootRef.current)}
          className="footer-link btn-press text-xs text-smoke hover:text-ink bg-transparent border-0 p-0 min-h-[28px] cursor-pointer"
        >
          Back to top <span aria-hidden="true">↑</span>
        </button>
      </div>

      <HalftoneBand word="Plugdin" />

      {touring && <Tour steps={touring} onClose={closeTour} />}

      <Sheet open={sheet === 'hybrid'} onClose={closeSheet} title="How hybrid AI works" description="Where each answer runs, and why.">
        <div className="space-y-3 text-sm text-muted leading-relaxed max-w-[62ch]">
          <p>
            Plugdin tries your question on this device first, using Gemini Nano in Chrome through Firebase AI Logic. Short questions with a few matching
            passages stay there.
          </p>
          <p>
            Long jobs go to a cloud Gemini model instead: by default, over 25 pages or 2 documents, or when this browser can’t run Nano. You can change those
            limits under Rules. Confidential files never go to the cloud.
          </p>
          <p>Every reply carries a badge saying where it ran, as reported by the SDK.</p>
          <p className="text-xs text-smoke">
            This copy is running: <span translate="no">{ai.engineLabel}</span>.
            {ai.mode === 'live' ? '' : ' No model is attached in this mode, so answers are not generated by Gemini.'}
          </p>
        </div>
      </Sheet>

      <Sheet open={sheet === 'privacy'} onClose={closeSheet} title="Privacy note" description="What stays on this device.">
        <div className="space-y-3 text-sm text-muted leading-relaxed max-w-[62ch]">
          <p>Files you add are read in this browser and saved in its own storage. Adding a file doesn’t upload it.</p>
          <p>
            Confidential files never go to the cloud. When a question does go to the cloud, only the question and the few passages it needs are sent, and
            Plugdin asks first if your rules say so.
          </p>
          <p>
            Private mode keeps a question out of your activity log. There are no accounts and no analytics. Besides your files and settings, this browser
            remembers one thing: whether you dismissed the “Find Plugdin useful?” prompt.
          </p>
        </div>
      </Sheet>
    </footer>
  );
}
