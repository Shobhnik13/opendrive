import type { User } from '../lib/api';
import { formatDate } from '../lib/format';

export function Account({ user }: { user: User }) {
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
    </section>
  );
}
