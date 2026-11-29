import { useEffect, useRef } from 'react';
import { onReducedMotionChange, prefersReducedMotion } from './motion';

/**
 * A quiet dot-matrix wordmark. Dots sit still until you move a pointer over them: they get pushed away
 * and spring back, tinting toward the accent colour as they move. A press sends a ring outward.
 * Decorative only (aria-hidden). With reduced motion it is drawn once and never moves.
 */

const SPRING = 0.06;
const DAMPING = 0.82;
const PUSH_RADIUS = 72;
const PUSH_FORCE = 2.4;
const RING_SPEED = 0.85; // px per ms
const RING_LIFE = 950; // ms
const RING_WIDTH = 24;
const RING_FORCE = 3;
const LEVELS = 8;

function toRgb(css: string): [number, number, number] {
  const c = document.createElement('canvas');
  c.width = c.height = 1;
  const x = c.getContext('2d', { willReadFrequently: true });
  if (!x) return [200, 200, 200];
  x.fillStyle = css;
  x.fillRect(0, 0, 1, 1);
  const d = x.getImageData(0, 0, 1, 1).data;
  return [d[0], d[1], d[2]];
}

interface Props {
  word: string;
}

export function HalftoneBand({ word }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!wrap || !canvas || !ctx) return;

    let w = 1;
    let h = 1;
    let dpr = 1;
    // x, y, vx, vy, homeX, homeY, radius
    let dots = new Float32Array(0);
    let count = 0;
    let base: [number, number, number] = [200, 200, 200];
    let accent: [number, number, number] = [30, 90, 220];
    let levelColors: string[] = [];
    let px = -1e5;
    let py = -1e5;
    let ring = { x: 0, y: 0, t: -1 };
    let raf = 0;
    let onScreen = true;
    let alive = true;

    const build = () => {
      const box = wrap.getBoundingClientRect();
      w = Math.max(1, Math.round(box.width));
      h = Math.max(1, Math.round(box.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const cs = getComputedStyle(wrap);
      base = toRgb(cs.color);
      accent = toRgb(cs.getPropertyValue('--band-accent').trim() || cs.color);
      levelColors = Array.from({ length: LEVELS }, (_, i) => {
        const t = i / (LEVELS - 1);
        const m = (a: number, b: number) => Math.round(a + (b - a) * t);
        return `rgb(${m(base[0], accent[0])} ${m(base[1], accent[1])} ${m(base[2], accent[2])})`;
      });

      const cell = Math.max(3, Math.min(6, Math.round(w / 150)));
      const mask = document.createElement('canvas');
      mask.width = w;
      mask.height = h;
      const m = mask.getContext('2d', { willReadFrequently: true });
      if (!m) return;
      const face = getComputedStyle(document.body).fontFamily || 'sans-serif';
      m.font = `800 100px ${face}`;
      const size = (w * 1.01 * 100) / Math.max(1, m.measureText(word).width);
      m.font = `800 ${size}px ${face}`;
      const met = m.measureText(word);
      const ascent = met.actualBoundingBoxAscent || size * 0.72;
      m.fillStyle = '#000';
      m.textBaseline = 'alphabetic';
      // Baseline sits below the box so the bottom of the letters is cropped, like a horizon.
      m.fillText(word, (w - met.width) / 2, h + ascent * 0.12);
      const px8 = m.getImageData(0, 0, w, h).data;

      const cols = Math.ceil(w / cell);
      const rows = Math.ceil(h / cell);
      const out: number[] = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          let cover = 0;
          for (let j = 0; j < 3; j++) {
            for (let i = 0; i < 3; i++) {
              const sx = Math.min(w - 1, Math.floor(c * cell + ((i + 0.5) * cell) / 3));
              const sy = Math.min(h - 1, Math.floor(r * cell + ((j + 0.5) * cell) / 3));
              cover += px8[(sy * w + sx) * 4 + 3];
            }
          }
          cover /= 9 * 255;
          if (cover < 0.06) continue;
          const x = c * cell + cell / 2;
          const y = r * cell + cell / 2;
          out.push(x, y, 0, 0, x, y, Math.sqrt(Math.min(1, cover)) * cell * 0.54);
        }
      }
      dots = new Float32Array(out);
      count = out.length / 7;
      wrap.dataset.dots = String(count);
    };

    const draw = (now: number): boolean => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const still = prefersReducedMotion();
      const age = ring.t < 0 ? 1e9 : now - ring.t;
      const ringR = age * RING_SPEED;
      let moving = false;
      const buckets: Path2D[] = Array.from({ length: LEVELS }, () => new Path2D());

      for (let n = 0; n < count; n++) {
        const o = n * 7;
        let x = dots[o];
        let y = dots[o + 1];
        let vx = dots[o + 2];
        let vy = dots[o + 3];
        const hx = dots[o + 4];
        const hy = dots[o + 5];
        if (!still) {
          if (age < RING_LIFE) {
            const dx = hx - ring.x;
            const dy = hy - ring.y;
            const d = Math.hypot(dx, dy) + 0.001;
            const near = 1 - Math.min(1, Math.abs(d - ringR) / RING_WIDTH);
            if (near > 0) {
              const f = near * RING_FORCE * (1 - age / RING_LIFE);
              vx += (dx / d) * f;
              vy += (dy / d) * f;
            }
          }
          const dx = x - px;
          const dy = y - py;
          const d2 = dx * dx + dy * dy;
          if (d2 < PUSH_RADIUS * PUSH_RADIUS) {
            const d = Math.sqrt(d2) + 0.001;
            const f = (1 - d / PUSH_RADIUS) * PUSH_FORCE;
            vx += (dx / d) * f;
            vy += (dy / d) * f;
          }
          vx = (vx + (hx - x) * SPRING) * DAMPING;
          vy = (vy + (hy - y) * SPRING) * DAMPING;
          x += vx;
          y += vy;
          if (Math.abs(vx) + Math.abs(vy) > 0.02 || Math.abs(x - hx) + Math.abs(y - hy) > 0.05) moving = true;
          else {
            x = hx;
            y = hy;
            vx = 0;
            vy = 0;
          }
          dots[o] = x;
          dots[o + 1] = y;
          dots[o + 2] = vx;
          dots[o + 3] = vy;
        }
        const lvl = Math.min(LEVELS - 1, Math.round(Math.min(1, Math.hypot(x - hx, y - hy) / 26) * (LEVELS - 1)));
        const r = dots[o + 6];
        buckets[lvl].moveTo(x + r, y);
        buckets[lvl].arc(x, y, r, 0, Math.PI * 2);
      }
      for (let i = 0; i < LEVELS; i++) {
        ctx.fillStyle = levelColors[i];
        ctx.fill(buckets[i]);
      }
      return moving || age < RING_LIFE || px > -1e4;
    };

    const frame = (now: number) => {
      raf = 0;
      if (!alive || !onScreen) return;
      const again = draw(now);
      if (again && !prefersReducedMotion()) raf = requestAnimationFrame(frame);
    };
    const kick = () => {
      if (!raf && alive && onScreen) raf = requestAnimationFrame(frame);
    };
    const rebuild = () => {
      build();
      draw(performance.now());
      kick();
    };

    const local = (e: PointerEvent): [number, number] => {
      const r = wrap.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    const onMove = (e: PointerEvent) => {
      [px, py] = local(e);
      kick();
    };
    const onLeave = () => {
      px = py = -1e5;
      kick();
    };
    const onDown = (e: PointerEvent) => {
      if (prefersReducedMotion()) return;
      const [x, y] = local(e);
      ring = { x, y, t: performance.now() };
      kick();
    };
    wrap.addEventListener('pointermove', onMove);
    wrap.addEventListener('pointerleave', onLeave);
    wrap.addEventListener('pointerdown', onDown);

    build();
    draw(performance.now());

    const resize = new ResizeObserver(rebuild);
    resize.observe(wrap);
    const io = new IntersectionObserver((entries) => {
      onScreen = entries[0]?.isIntersecting ?? true;
      if (onScreen) kick();
    });
    io.observe(wrap);
    void document.fonts?.ready.then(() => alive && rebuild());
    // Theme switches change the dot colours.
    const theme = new MutationObserver(rebuild);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    const offMotion = onReducedMotionChange(rebuild);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      wrap.removeEventListener('pointermove', onMove);
      wrap.removeEventListener('pointerleave', onLeave);
      wrap.removeEventListener('pointerdown', onDown);
      resize.disconnect();
      io.disconnect();
      theme.disconnect();
      offMotion();
    };
  }, [word]);

  return (
    <div
      ref={wrapRef}
      aria-hidden="true"
      data-footer-band=""
      className="relative text-hairline select-none opacity-90"
      style={{ aspectRatio: '100 / 17', touchAction: 'pan-y', ['--band-accent' as string]: 'var(--color-muted)' }}
    >
      <canvas ref={canvasRef} className="absolute inset-0 block w-full h-full" />
    </div>
  );
}
