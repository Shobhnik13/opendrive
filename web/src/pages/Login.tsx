import {useState} from 'react';
import type {FormEvent} from 'react';

import {api} from '../api';
import type {User} from '../api';
import {ArrowIcon} from '../components/icons';
import {Logo} from '../components/Logo';
import {PasswordInput} from '../components/PasswordInput';
import {ThemeToggle} from '../components/ThemeToggle';

export function Login({onLogin}: {onLogin: (user: User) => void}) {
  let [email, setEmail] = useState('');
  let [password, setPassword] = useState('');
  let [error, setError] = useState('');
  let [busy, setBusy] = useState(false);

  let submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');

    try {
      let data = await api<{auth: {user: User}}>('POST', '/auths/login', {email, password});
      onLogin(data.auth.user);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="brand-surface gate">
      <header className="gate-nav">
        <Logo />
        <ThemeToggle />
      </header>
      <form className="gate-card reveal" onSubmit={submit}>
        <p className="eyebrow">Private drive</p>
        <h1 className="gate-title">
          Welcome back. <em>Unlock your files.</em>
        </h1>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" type="email" autoFocus autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <PasswordInput id="password" autoComplete="current-password" value={password} onChange={setPassword} />
        </div>
        {error ? <p className="error">{error}</p> : null}
        <button className="button button-primary button-large" disabled={busy || !email || !password}>
          {busy ? 'Checking…' : 'Open drive'} <ArrowIcon />
        </button>
      </form>
    </div>
  );
}
