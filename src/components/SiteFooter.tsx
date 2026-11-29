import { HalftoneBand } from './footer/HalftoneBand';

/** Site close: only the pointer-reactive halftone wordmark. No link or text columns. */
export function SiteFooter() {
  return (
    <footer className="w-full max-w-[660px] mx-auto mt-10">
      <HalftoneBand word="Plugdin" />
    </footer>
  );
}
