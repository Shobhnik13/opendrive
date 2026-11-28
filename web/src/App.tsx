import {useEffect, useState} from 'react';

import {api} from './api';
import type {User} from './api';
import {AppShell} from './components/AppShell';
import {Landing} from './pages/Landing';
import {Login} from './pages/Login';
import {Viewer} from './pages/Viewer';

const LANDING_ONLY = import.meta.env.VITE_LANDING_ONLY === 'true';

export function App() {
  let segment = window.location.pathname.split('/').filter(Boolean)[0];

  if (!segment || LANDING_ONLY) {
    return <Landing />;
  }

  if (segment === 'login') {
    return <LoginRoute />;
  }

  return segment === 'app' ? <Drive /> : <Viewer shareId={segment} />;
}

function safeNext(): string {
  let next = new URLSearchParams(window.location.search).get('next') || '';

  return /^\/app(\/|$|\?)/.test(next) ? next : '/app';
}

function LoginRoute() {
  let [checking, setChecking] = useState(true);

  useEffect(() => {
    api('GET', '/auths')
      .then(() => window.location.replace(safeNext()))
      .catch(() => setChecking(false));
  }, []);

  if (checking) {
    return <div className="brand-surface gate faint">Loading…</div>;
  }

  return <Login onLogin={() => window.location.replace(safeNext())} />;
}

function Drive() {
  let [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    api<{auth: {user: User}}>('GET', '/auths')
      .then((data) => setUser(data.auth.user))
      .catch(() => {
        let here = `${window.location.pathname}${window.location.search}`;
        window.location.replace(here === '/app' ? '/login' : `/login?next=${encodeURIComponent(here)}`);
      });
  }, []);

  if (!user) {
    return <div className="brand-surface gate faint">Loading…</div>;
  }

  return <AppShell user={user} onUserChange={setUser} onLogout={() => window.location.replace('/login')} />;
}
