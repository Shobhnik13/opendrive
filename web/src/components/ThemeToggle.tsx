import {useState} from 'react';
import type {MouseEvent} from 'react';
import {flushSync} from 'react-dom';

import {applyTheme, readTheme} from '../theme';
import type {Theme} from '../theme';
import {MoonIcon, SunIcon} from './icons';

export function ThemeToggle() {
  let [theme, setTheme] = useState<Theme>(readTheme);

  let toggle = (event: MouseEvent<HTMLButtonElement>) => {
    let next: Theme = readTheme() === 'dark' ? 'light' : 'dark';
    let swap = () => {
      applyTheme(next);
      setTheme(next);
    };

    if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      swap();
      return;
    }

    let bounds = event.currentTarget.getBoundingClientRect();
    let x = bounds.left + bounds.width / 2;
    let y = bounds.top + bounds.height / 2;
    let radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

    let transition = document.startViewTransition(() => flushSync(swap));

    transition.ready
      .then(() =>
        document.documentElement.animate({clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`]}, {duration: 520, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', pseudoElement: '::view-transition-new(root)'}),
      )
      .catch(() => null);
  };

  let label = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';

  return (
    <button type="button" className="theme-toggle" onClick={toggle} aria-label={label} title={label}>
      {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
    </button>
  );
}
