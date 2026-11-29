import { afterEach, describe, expect, it } from 'vitest';
import {
  contrastRatio,
  readStoredPreference,
  resolveTheme,
  THEME_CONTRAST_PAIRS,
  THEME_KEY,
  writeStoredPreference,
} from '../theme/resolve';

describe('resolveTheme', () => {
  it('follows the system preference when set to system', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
  });

  it('honours an explicit light or dark toggle over the system', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });
});

describe('stored preference', () => {
  const mem = new Map<string, string>();
  const storage = {
    getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };

  afterEach(() => mem.clear());

  it('defaults to system and round-trips a toggle', () => {
    expect(readStoredPreference(storage)).toBe('system');
    writeStoredPreference(storage, 'dark');
    expect(readStoredPreference(storage)).toBe('dark');
    expect(mem.get(THEME_KEY)).toBe('dark');
  });

  it('ignores unknown stored values', () => {
    mem.set(THEME_KEY, 'midnight');
    expect(readStoredPreference(storage)).toBe('system');
  });
});

describe('theme contrast (WCAG AA)', () => {
  it('keeps body text, accent, danger, and success at or above 4.5:1 in light and dark', () => {
    for (const pair of THEME_CONTRAST_PAIRS) {
      expect(contrastRatio(pair.fg, pair.bg), pair.name).toBeGreaterThanOrEqual(pair.min);
    }
  });
});
