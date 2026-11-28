import {useEffect, useState} from 'react';

import {api} from './api';
import type {User} from './api';
import {AppShell} from './components/AppShell';
import {Landing} from './pages/Landing';
import {Login} from './pages/Login';
import {Viewer} from './pages/Viewer';

const ADMIN_PATHS = ['app', 'login'];

export function App() {
  let segment = window.location.pathname.split('/').filter(Boolean)[0];

  if (!segment) {
    return <Landing />;
  }

  return ADMIN_PATHS.includes(segment) ? <Admin /> : <Viewer shareId={segment} />;
}

function Admin() {
  let [state, setState] = useState<'loading' | 'in' | 'out'>('loading');
  let [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    api<{auth: {user: User}}>('GET', '/auths')
      .then((data) => {
        setUser(data.auth.user);
        setState('in');
      })
      .catch(() => setState('out'));
  }, []);

  if (state === 'loading') {
    return <div className="brand-surface gate faint">Loading…</div>;
  }

  if (state === 'in' && user) {
    return <AppShell user={user} onUserChange={setUser} onLogout={() => setState('out')} />;
  }

  return (
    <Login
      onLogin={(loggedIn) => {
        setUser(loggedIn);
        setState('in');
        window.location.pathname.startsWith('/app') ? null : window.history.replaceState(null, '', '/app');
      }}
    />
  );
}
