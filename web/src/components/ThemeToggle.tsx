import {useState} from 'react';

import {applyTheme, readTheme} from '../theme';
import type {Theme} from '../theme';
import {MoonIcon, SunIcon} from './icons';

export function ThemeToggle() {
  let [theme, setTheme] = useState<Theme>(readTheme);

  let toggle = () => {
    let next: Theme = readTheme() === 'dark' ? 'light' : 'dark';

    applyTheme(next);
    setTheme(next);
  };

  let label = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';

  return (
    <button type="button" className="theme-toggle" onClick={toggle} aria-label={label} title={label}>
      {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
    </button>
  );
}
