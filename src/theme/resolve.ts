export const THEME_KEY = 'plugdin_theme';

export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system';
}

export function resolveTheme(preference: ThemePreference, systemDark: boolean): ResolvedTheme {
  if (preference === 'system') return systemDark ? 'dark' : 'light';
  return preference;
}

export function readStoredPreference(storage: Pick<Storage, 'getItem'> | null | undefined): ThemePreference {
  try {
    const raw = storage?.getItem(THEME_KEY);
    return isThemePreference(raw) ? raw : 'system';
  } catch {
    return 'system';
  }
}

export function writeStoredPreference(storage: Pick<Storage, 'setItem'> | null | undefined, value: ThemePreference): void {
  try {
    storage?.setItem(THEME_KEY, value);
  } catch {
    // ignore quota / private mode
  }
}

/** Relative luminance for sRGB hex (#rgb or #rrggbb). */
export function relativeLuminance(hex: string): number {
  const raw = hex.replace('#', '').trim();
  const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
  const n = parseInt(full, 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

export function contrastRatio(foreground: string, background: string): number {
  const l1 = relativeLuminance(foreground);
  const l2 = relativeLuminance(background);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/** Canonical pairs used by the CSS theme — keep in sync with src/index.css. */
export const THEME_CONTRAST_PAIRS: { name: string; fg: string; bg: string; min: number }[] = [
  { name: 'light primary on body', fg: '#1c1b19', bg: '#f6f4f0', min: 4.5 },
  { name: 'light secondary on body', fg: '#524e48', bg: '#f6f4f0', min: 4.5 },
  { name: 'light tertiary on body', fg: '#6f6a62', bg: '#f6f4f0', min: 4.5 },
  { name: 'light accent ink on accent', fg: '#fffcf8', bg: '#1c1b19', min: 4.5 },
  { name: 'light danger on body', fg: '#8a322e', bg: '#f6f4f0', min: 4.5 },
  { name: 'light success on body', fg: '#2f5d42', bg: '#f6f4f0', min: 4.5 },
  { name: 'dark primary on body', fg: '#f3f1ec', bg: '#111110', min: 4.5 },
  { name: 'dark secondary on body', fg: '#b4aea5', bg: '#111110', min: 4.5 },
  { name: 'dark tertiary on body', fg: '#8f8a82', bg: '#111110', min: 4.5 },
  { name: 'dark accent ink on accent', fg: '#111110', bg: '#f3f1ec', min: 4.5 },
  { name: 'dark danger on body', fg: '#e8a8a3', bg: '#111110', min: 4.5 },
  { name: 'dark success on body', fg: '#9ec5a8', bg: '#111110', min: 4.5 },
];
