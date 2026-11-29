import { useEffect } from 'react';

/**
 * Keeps --vv-bottom-inset in sync with the visual viewport.
 * When the on-screen keyboard covers the layout viewport (common on mobile Chrome),
 * the inset is the covered height so a docked composer can sit above it.
 * If the layout viewport already shrinks with the keyboard (dvh / resizes-content),
 * the inset stays 0 and is not applied twice.
 */
export function useVisualViewportInset() {
  useEffect(() => {
    const root = document.documentElement;

    const sync = () => {
      const vv = window.visualViewport;
      const inset = vv ? Math.max(0, window.innerHeight - vv.offsetTop - vv.height) : 0;
      root.style.setProperty('--vv-bottom-inset', `${Math.round(inset)}px`);
    };

    sync();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', sync);
    vv?.addEventListener('scroll', sync);
    window.addEventListener('resize', sync);
    return () => {
      vv?.removeEventListener('resize', sync);
      vv?.removeEventListener('scroll', sync);
      window.removeEventListener('resize', sync);
      root.style.removeProperty('--vv-bottom-inset');
    };
  }, []);
}
