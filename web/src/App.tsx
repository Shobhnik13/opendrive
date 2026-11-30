import { useEffect, useState } from 'react';

import { AppShell } from './components/AppShell';
import { api, type User } from './lib/api';
import { Landing } from './pages/Landing';
import { Login } from './pages/Login';
import { Viewer } from './pages/Viewer';

const LANDING_ONLY = import.meta.env.VITE_LANDING_ONLY === 'true';

/** Routes by the first path segment: / landing, /login, /app, anything else is a share link. */
export function App() {
  const segment = window.location.pathname.split('/').filter(Boolean)[0];

  if (!segment || LANDING_ONLY) {
    return <Landing />;
  }

  if (segment === 'login') {
    return <LoginRoute />;
  }

  if (segment === 'app') {
    return <DriveRoute />;
  }

  return <Viewer shareId={segment} />;
}

/** Where to go after login. Only paths inside the app are allowed, so ?next= cannot redirect off-site. */
function nextPath(): string {
  const next = new URLSearchParams(window.location.search).get('next') ?? '';

  return /^\/app(\/|$|\?)/.test(next) ? next : '/app';
}

function LoginRoute() {
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    api.auth
      .me()
      .then(() => window.location.replace(nextPath()))
      .catch(() => setChecking(false));
  }, []);

  if (checking) {
    return <div className="brand-surface gate faint">Loading…</div>;
  }

  return <Login onLogin={() => window.location.replace(nextPath())} />;
}

function DriveRoute() {
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    api.auth
      .me()
      .then(setUser)
      .catch(() => {
        const here = `${window.location.pathname}${window.location.search}`;
        const login = here === '/app' ? '/login' : `/login?next=${encodeURIComponent(here)}`;

        window.location.replace(login);
      });
  }, []);

  if (!user) {
    return <div className="brand-surface gate faint">Loading…</div>;
  }

  return <AppShell user={user} onLogout={() => window.location.replace('/login')} />;
}
