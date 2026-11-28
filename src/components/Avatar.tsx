import { createContext, useContext } from 'react';

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';
export type AvatarTone = 'neutral' | 'sage' | 'sky' | 'amber' | 'rose' | 'assistant';
export type AvatarStatus = 'online' | 'busy' | 'offline';

const AvatarGroupSizeContext = createContext<AvatarSize | null>(null);

const SIZE_STYLES: Record<
  AvatarSize,
  { box: string; pixelRadius: string; text: string; dotPx: number; ring: string }
> = {
  xs: { box: 'h-6 w-6', pixelRadius: 'rounded-[5px]', text: 'text-[10px]', dotPx: 8, ring: 'ring-2 ring-surface' },
  sm: { box: 'h-8 w-8', pixelRadius: 'rounded-[6px]', text: 'text-[11px]', dotPx: 9, ring: 'ring-2 ring-surface' },
  md: { box: 'h-9 w-9', pixelRadius: 'rounded-[7px]', text: 'text-[13px]', dotPx: 10, ring: 'ring-2 ring-surface' },
  lg: { box: 'h-12 w-12', pixelRadius: 'rounded-[9px]', text: 'text-[15px]', dotPx: 12, ring: 'ring-2 ring-surface' },
  xl: { box: 'h-14 w-14', pixelRadius: 'rounded-[10px]', text: 'text-[17px]', dotPx: 13, ring: 'ring-2 ring-surface' },
};

const TONE_POOL: AvatarTone[] = ['sage', 'sky', 'amber', 'rose', 'neutral'];

interface PixelPalette {
  backdrop: string;
  ink: string;
  border: string;
  face: string;
  highlight: string;
  shadow: string;
  eye: string;
  cheek: string;
  hatMain: string;
  hatBright: string;
}

/** Cozy crisp pixel palettes inspired by classic 8-bit character sprites (zero purple) */
const PIXEL_PALETTES: PixelPalette[] = [
  // 0: Golden Honey & Emerald Checkered Cap (signature Plugdin pixel buddy)
  {
    backdrop: '#233036',
    ink: '#090909',
    border: '#6f551a',
    face: '#ffd45a',
    highlight: '#fff7cc',
    shadow: '#e3a23d',
    eye: '#24160f',
    cheek: '#ff9a9a',
    hatMain: '#47b355',
    hatBright: '#72e07c',
  },
  // 1: Mint & Tangerine
  {
    backdrop: '#1b2b26',
    ink: '#090909',
    border: '#2d6e58',
    face: '#7be8be',
    highlight: '#e4fff3',
    shadow: '#4cc298',
    eye: '#122620',
    cheek: '#ff9a9e',
    hatMain: '#e06224',
    hatBright: '#ff9e5e',
  },
  // 2: Sky & Lemon
  {
    backdrop: '#1a2736',
    ink: '#090909',
    border: '#2c5b82',
    face: '#8ad4ff',
    highlight: '#e8f7ff',
    shadow: '#58a9dc',
    eye: '#102030',
    cheek: '#ffa3ad',
    hatMain: '#d9a416',
    hatBright: '#ffe066',
  },
  // 3: Warm Peach & Petrol Teal
  {
    backdrop: '#2d211e',
    ink: '#090909',
    border: '#8a4b32',
    face: '#ffbe98',
    highlight: '#fff0e5',
    shadow: '#e38d62',
    eye: '#2a1610',
    cheek: '#ff7e8a',
    hatMain: '#178f85',
    hatBright: '#4ce0d2',
  },
  // 4: Cream & Crimson
  {
    backdrop: '#242424',
    ink: '#090909',
    border: '#756856',
    face: '#f7ecd8',
    highlight: '#ffffff',
    shadow: '#d9c7aa',
    eye: '#1f1914',
    cheek: '#ff9c9c',
    hatMain: '#c93b3b',
    hatBright: '#f87171',
  },
  // 5: Lime & Cobalt
  {
    backdrop: '#1d291c',
    ink: '#090909',
    border: '#4d6e22',
    face: '#c8f065',
    highlight: '#f4ffd1',
    shadow: '#9bc73a',
    eye: '#18240d',
    cheek: '#ff9c9e',
    hatMain: '#2563eb',
    hatBright: '#60a5fa',
  },
  // 6: Sand & Forest Pine
  {
    backdrop: '#29241d',
    ink: '#090909',
    border: '#7a6142',
    face: '#f2d0a4',
    highlight: '#fff5e6',
    shadow: '#cfa470',
    eye: '#261b10',
    cheek: '#f78c8c',
    hatMain: '#15803d',
    hatBright: '#4ade80',
  },
];

export const DEFAULT_PIXEL_AVATAR_SEED = 'plugdin-pixel-classic';

export function generateRandomAvatarSeed(prefix = 'plugdin'): string {
  const rand = Math.random().toString(36).slice(2, 9);
  const tick = Date.now().toString(36).slice(-4);
  return `${prefix}-${rand}-${tick}`;
}

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makePrng(seed: string): () => number {
  let state = hashSeed(seed) || 1337;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickDeterministicTone(name: string): AvatarTone {
  return TONE_POOL[hashSeed(name) % TONE_POOL.length];
}

function extractInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

/**
 * Crisp 10x10 pixel-art character avatar generator for Plugdin AI assistants.
 * Renders a boxy pixel buddy with dark corner ink pixels, shaded border bars,
 * top-left highlight pixel, warm bottom-right shadow, expressive square eyes,
 * rosy blush cheeks, and a pixel hat/crest on top.
 */
function PixelAssistantArt({ seed }: { seed: string }) {
  const isClassic = seed === DEFAULT_PIXEL_AVATAR_SEED;
  const rng = makePrng(seed);
  const palette = isClassic
    ? PIXEL_PALETTES[0]
    : PIXEL_PALETTES[Math.floor(rng() * PIXEL_PALETTES.length)];
  const hatStyle = isClassic ? 0 : Math.floor(rng() * 4);
  const eyeStyle = isClassic ? 0 : Math.floor(rng() * 3);

  return (
    <svg
      viewBox="0 0 10 10"
      shapeRendering="crispEdges"
      className="w-full h-full block"
      aria-hidden="true"
    >
      {/* Crisp studio pixel backdrop */}
      <rect x="0" y="0" width="10" height="10" fill={palette.backdrop} />

      {/* Top Pixel Hat / Crest (rows 1..2, cols 3..6) */}
      {hatStyle === 0 && (
        <>
          {/* Classic checkered pixel cap */}
          <rect x="3" y="1" width="1" height="1" fill={palette.hatMain} />
          <rect x="4" y="1" width="1" height="1" fill={palette.ink} />
          <rect x="5" y="1" width="2" height="1" fill={palette.hatBright} />
          <rect x="3" y="2" width="1" height="1" fill={palette.ink} />
          <rect x="4" y="2" width="1" height="1" fill={palette.hatMain} />
          <rect x="5" y="2" width="2" height="1" fill={palette.ink} />
        </>
      )}
      {hatStyle === 1 && (
        <>
          {/* Twin pixel plug prongs */}
          <rect x="3" y="1" width="1" height="1" fill={palette.hatBright} />
          <rect x="6" y="1" width="1" height="1" fill={palette.hatBright} />
          <rect x="3" y="2" width="1" height="1" fill={palette.hatMain} />
          <rect x="4" y="2" width="2" height="1" fill={palette.ink} />
          <rect x="6" y="2" width="1" height="1" fill={palette.hatMain} />
        </>
      )}
      {hatStyle === 2 && (
        <>
          {/* Pixel sprout leaf */}
          <rect x="3" y="1" width="1" height="1" fill={palette.hatBright} />
          <rect x="4" y="1" width="1" height="1" fill={palette.hatMain} />
          <rect x="6" y="1" width="1" height="1" fill={palette.hatBright} />
          <rect x="4" y="2" width="1" height="1" fill={palette.ink} />
          <rect x="5" y="2" width="1" height="1" fill={palette.hatMain} />
        </>
      )}
      {hatStyle === 3 && (
        <>
          {/* Stepped pixel visor cap */}
          <rect x="3" y="1" width="3" height="1" fill={palette.hatBright} />
          <rect x="6" y="1" width="1" height="1" fill={palette.hatMain} />
          <rect x="2" y="2" width="1" height="1" fill={palette.ink} />
          <rect x="3" y="2" width="3" height="1" fill={palette.hatMain} />
          <rect x="6" y="2" width="2" height="1" fill={palette.ink} />
        </>
      )}

      {/* Boxy Pixel Head Frame (rows 3..8, cols 1..8) */}
      <rect x="1" y="3" width="8" height="6" fill={palette.border} />

      {/* Four Signature Corner Ink Pixels */}
      <rect x="1" y="3" width="1" height="1" fill={palette.ink} />
      <rect x="8" y="3" width="1" height="1" fill={palette.ink} />
      <rect x="1" y="8" width="1" height="1" fill={palette.ink} />
      <rect x="8" y="8" width="1" height="1" fill={palette.ink} />

      {/* Warm Inner Face Block (6x4) */}
      <rect x="2" y="4" width="6" height="4" fill={palette.face} />

      {/* Top-Left Specular Highlight Pixel */}
      <rect x="2" y="4" width="1" height="1" fill={palette.highlight} />

      {/* Bottom-Right Warm Chin Shadow (2px wide) */}
      <rect x="6" y="7" width="2" height="1" fill={palette.shadow} />

      {/* Expressive Pixel Eyes */}
      {eyeStyle === 0 && (
        <>
          <rect x="3" y="5" width="1" height="1" fill={palette.eye} />
          <rect x="6" y="5" width="1" height="1" fill={palette.eye} />
        </>
      )}
      {eyeStyle === 1 && (
        <>
          {/* Friendly wink */}
          <rect x="3" y="5" width="1" height="1" fill={palette.eye} />
          <rect x="6" y="5" width="1" height="1" fill={palette.border} />
          <rect x="5" y="4" width="1" height="1" fill={palette.highlight} />
        </>
      )}
      {eyeStyle === 2 && (
        <>
          {/* Wide curious eyes */}
          <rect x="3" y="5" width="1" height="1" fill={palette.eye} />
          <rect x="6" y="5" width="1" height="1" fill={palette.eye} />
          <rect x="4" y="6" width="2" height="1" fill={palette.shadow} />
        </>
      )}

      {/* Rosy Pixel Blush Cheeks */}
      <rect x="2" y="6" width="1" height="1" fill={palette.cheek} />
      <rect x="7" y="6" width="1" height="1" fill={palette.cheek} />
    </svg>
  );
}

interface AvatarStatusDotProps {
  status: AvatarStatus;
  size: AvatarSize;
}

/**
 * Astryx WCAG 1.4-compliant AvatarStatusDot:
 * Scales proportionally with parent Avatar size and pairs semantic color
 * with a distinct shape (filled = online, minus = busy, hollow ring = offline).
 */
export function AvatarStatusDot({ status, size }: AvatarStatusDotProps) {
  const px = SIZE_STYLES[size].dotPx;
  const label =
    status === 'online' ? 'Online' : status === 'busy' ? 'Busy' : 'Offline';

  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className="absolute -bottom-0.5 -right-0.5 inline-flex items-center justify-center rounded-full bg-surface p-[1.5px]"
    >
      <svg width={px} height={px} viewBox="0 0 10 10" aria-hidden="true">
        {status === 'online' && (
          <circle cx="5" cy="5" r="4.5" fill="var(--astryx-status-online)" />
        )}
        {status === 'busy' && (
          <>
            <circle cx="5" cy="5" r="4.5" fill="var(--astryx-status-busy)" />
            <rect x="2.4" y="4.25" width="5.2" height="1.5" rx="0.75" fill="var(--astryx-bg-surface)" />
          </>
        )}
        {status === 'offline' && (
          <circle
            cx="5"
            cy="5"
            r="3.5"
            fill="var(--astryx-bg-surface)"
            stroke="var(--astryx-status-offline)"
            strokeWidth="2"
          />
        )}
      </svg>
    </span>
  );
}

interface AvatarProps {
  name: string;
  size?: AvatarSize;
  tone?: AvatarTone;
  status?: AvatarStatus;
  ring?: boolean;
  seed?: string;
  creative?: boolean;
  className?: string;
}

export function Avatar({
  name,
  size = 'md',
  tone,
  status,
  ring = false,
  seed,
  creative,
  className = '',
}: AvatarProps) {
  const groupSize = useContext(AvatarGroupSizeContext);
  const resolvedSize = groupSize ?? size;
  const resolvedTone = tone ?? pickDeterministicTone(name);
  const s = SIZE_STYLES[resolvedSize];
  const usePixelArt = creative ?? resolvedTone === 'assistant';
  const artSeed = seed || DEFAULT_PIXEL_AVATAR_SEED;

  return (
    <span
      title={name}
      aria-label={name}
      className={`astryx-avatar ${s.box} ${usePixelArt ? s.pixelRadius : ''} ${
        ring || groupSize ? s.ring : ''
      } ${className}`.trim()}
    >
      {usePixelArt ? (
        <span
          className={`w-full h-full ${s.pixelRadius} overflow-hidden block border border-hairline/80`}
        >
          <PixelAssistantArt seed={artSeed} />
        </span>
      ) : (
        <span className={`astryx-avatar-fallback astryx-avatar-${resolvedTone} ${s.text}`}>
          {extractInitials(name)}
        </span>
      )}
      {status && <AvatarStatusDot status={status} size={resolvedSize} />}
    </span>
  );
}

interface AvatarGroupProps {
  members: { id: string; name: string; status?: AvatarStatus }[];
  size?: AvatarSize;
  max?: number;
}

/**
 * Astryx AvatarGroup: enforces uniform child sizing via context
 * and displays an accessible +N overflow fallback counter.
 */
export function AvatarGroup({ members, size = 'sm', max = 4 }: AvatarGroupProps) {
  const visible = members.slice(0, max);
  const overflow = Math.max(0, members.length - visible.length);
  const s = SIZE_STYLES[size];

  return (
    <AvatarGroupSizeContext.Provider value={size}>
      <div className="inline-flex items-center -space-x-2" aria-label={`${members.length} team members`}>
        {visible.map((m) => (
          <Avatar key={m.id} name={m.name} status={m.status} />
        ))}
        {overflow > 0 && (
          <span
            className={`astryx-avatar ${s.box} ${s.ring}`}
            aria-label={`${overflow} more members`}
          >
            <span className={`astryx-avatar-fallback astryx-avatar-neutral ${s.text} font-mono tabular-nums`}>
              +{overflow}
            </span>
          </span>
        )}
      </div>
    </AvatarGroupSizeContext.Provider>
  );
}
