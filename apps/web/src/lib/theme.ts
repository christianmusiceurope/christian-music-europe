export const THEME_STORAGE_KEY = 'cme-theme';

export type ThemeName = 'light' | 'dark';

export function isThemeName(value: string | null | undefined): value is ThemeName {
  return value === 'light' || value === 'dark';
}

/** Saved choice wins. Otherwise follow the device preference. */
export function resolveTheme(saved: string | null | undefined, prefersDark: boolean): ThemeName {
  if (isThemeName(saved)) return saved;
  return prefersDark ? 'dark' : 'light';
}
