import {useState} from 'react';
import type {FormEvent} from 'react';

import {api} from '../api';
import type {User} from '../api';
import {PasswordInput} from '../components/PasswordInput';
import {formatDate} from '../format';

const MIN_PASSWORD_LENGTH = 8;

export function Account({user, onUserChange}: {user: User; onUserChange: (user: User) => void}) {
  return (
    <section className="view">
      <div className="view-heading">
        <div>
          <p className="eyebrow">Signed in as {user.email}</p>
          <h1 className="app-title">
            Account. <em>Your keys to the drive.</em>
          </h1>
        </div>
      </div>

      <section className="panel">
        <div className="panel-head">
          <span>Profile</span>
          <span></span>
        </div>
        <dl className="profile">
          <div>
            <dt>Email</dt>
            <dd>{user.email}</dd>
          </div>
          <div>
            <dt>Member since</dt>
            <dd>{formatDate(user.created_at)}</dd>
          </div>
          <div>
            <dt>Last change</dt>
            <dd>{user.updated_at ? formatDate(user.updated_at) : 'never'}</dd>
          </div>
        </dl>
      </section>

      <div className="account-grid">
        <PasswordForm user={user} onUserChange={onUserChange} />
        <EmailForm user={user} onUserChange={onUserChange} />
      </div>
    </section>
  );
}

function PasswordForm({user, onUserChange}: {user: User; onUserChange: (user: User) => void}) {
  let [current, setCurrent] = useState('');
  let [next, setNext] = useState('');
  let [confirm, setConfirm] = useState('');
  let [status, setStatus] = useState<{kind: 'error' | 'good'; text: string} | null>(null);
  let [busy, setBusy] = useState(false);

  let problem = next && next.length < MIN_PASSWORD_LENGTH ? `At least ${MIN_PASSWORD_LENGTH} characters` : confirm && next !== confirm ? 'Passwords do not match' : '';

  let submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setStatus(null);

    try {
      let data = await api<{user: User}>('PUT', `/users/${user.id}`, {current_password: current, new_password: next});
      onUserChange(data.user);
      setCurrent('');
      setNext('');
      setConfirm('');
      setStatus({kind: 'good', text: 'Password changed. Other devices are signed out.'});
    } catch (err) {
      setStatus({kind: 'error', text: (err as Error).message});
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="panel form-panel" onSubmit={submit}>
      <div className="panel-head">
        <span>Change password</span>
        <span>signs out other devices</span>
      </div>
      <div className="form-body">
        <div className="field">
          <label htmlFor="current-password">Current password</label>
          <PasswordInput id="current-password" autoComplete="current-password" value={current} onChange={setCurrent} />
        </div>
        <div className="field">
          <label htmlFor="new-password">New password</label>
          <PasswordInput id="new-password" autoComplete="new-password" value={next} onChange={setNext} />
        </div>
        <div className="field">
          <label htmlFor="confirm-password">Confirm new password</label>
          <PasswordInput id="confirm-password" autoComplete="new-password" value={confirm} onChange={setConfirm} />
        </div>
        {problem ? <p className="error">{problem}</p> : null}
        {status ? <p className={status.kind}>{status.text}</p> : null}
        <button className="button button-primary" disabled={busy || !current || !next || next !== confirm || Boolean(problem)}>
          {busy ? 'Saving…' : 'Change password'}
        </button>
      </div>
    </form>
  );
}

function EmailForm({user, onUserChange}: {user: User; onUserChange: (user: User) => void}) {
  let [email, setEmail] = useState(user.email);
  let [current, setCurrent] = useState('');
  let [status, setStatus] = useState<{kind: 'error' | 'good'; text: string} | null>(null);
  let [busy, setBusy] = useState(false);

  let submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setStatus(null);

    try {
      let data = await api<{user: User}>('PUT', `/users/${user.id}`, {current_password: current, email});
      onUserChange(data.user);
      setCurrent('');
      setStatus({kind: 'good', text: 'Email updated. Use it next time you sign in.'});
    } catch (err) {
      setStatus({kind: 'error', text: (err as Error).message});
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="panel form-panel" onSubmit={submit}>
      <div className="panel-head">
        <span>Sign-in email</span>
        <span>needs current password</span>
      </div>
      <div className="form-body">
        <div className="field">
          <label htmlFor="account-email">Email</label>
          <input id="account-email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="email-current-password">Current password</label>
          <PasswordInput id="email-current-password" autoComplete="current-password" value={current} onChange={setCurrent} />
        </div>
        {status ? <p className={status.kind}>{status.text}</p> : null}
        <button className="button button-secondary" disabled={busy || !current || !email || email.trim().toLowerCase() === user.email}>
          {busy ? 'Saving…' : 'Update email'}
        </button>
      </div>
    </form>
  );
}
