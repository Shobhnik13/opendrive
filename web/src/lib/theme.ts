export type Theme = 'light' | 'dark';

const THEME_KEY = 'opendrive-theme';

export function readTheme(): Theme {
  const chosen = document.documentElement.dataset.theme;

  if (chosen === 'light' || chosen === 'dark') {
    return chosen;
  }

  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem(THEME_KEY, theme);
}

export function restoreTheme(): void {
  const stored = localStorage.getItem(THEME_KEY);

  if (stored === 'light' || stored === 'dark') {
    document.documentElement.dataset.theme = stored;
  }
}
