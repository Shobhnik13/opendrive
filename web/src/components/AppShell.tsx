import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';

import { api } from '../lib/api';
import type { Usage, User } from '../lib/api';
import { formatBytes } from '../lib/format';
import { Account } from '../pages/Account';
import { Agents } from '../pages/Agents';
import { FileAnalytics } from '../pages/FileAnalytics';
import { Uploads } from '../pages/Uploads';
import { UsagePage } from '../pages/UsagePage';
import { AgentIcon, FolderIcon, GaugeIcon, LogoutIcon, UserIcon } from './icons';
import { Logo } from './Logo';
import { Modal } from './Modal';
import { ThemeToggle } from './ThemeToggle';

type View = 'uploads' | 'usage' | 'agents' | 'account' | 'analytics';

const TITLES: Record<View, string> = {
  uploads: 'Uploads',
  usage: 'Usage',
  agents: 'Agents',
  account: 'Account',
  analytics: 'Analytics',
};

function viewFromPath(): View {
  const [, segment, id] = window.location.pathname.split('/').filter(Boolean);

  if (segment === 'files' && /^[0-9]+$/.test(id || '')) {
    return 'analytics';
  }

  return segment === 'usage' || segment === 'agents' || segment === 'account' ? segment : 'uploads';
}

function fileIdFromPath(): number | null {
  const [, segment, id] = window.location.pathname.split('/').filter(Boolean);

  return segment === 'files' && /^[0-9]+$/.test(id || '') ? parseInt(id) : null;
}

export function AppShell({ user, onLogout }: { user: User; onLogout: () => void }) {
  const [view, setView] = useState<View>(viewFromPath);
  const [fileId, setFileId] = useState<number | null>(fileIdFromPath);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [fileCount, setFileCount] = useState<number | null>(null);

  const loadUsage = useCallback(async (refresh = false) => {
    setRefreshing(true);

    try {
      setUsage(await api.usage.get(refresh));
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadUsage().catch(() => null);

    const onPop = () => {
      setView(viewFromPath());
      setFileId(fileIdFromPath());
    };
    window.addEventListener('popstate', onPop);

    return () => window.removeEventListener('popstate', onPop);
  }, [loadUsage]);

  useEffect(() => {
    document.title = `${TITLES[view]} · Open Drive`;
  }, [view]);

  const go = (next: Exclude<View, 'analytics'>) => {
    window.history.pushState(null, '', next === 'uploads' ? '/app' : `/app/${next}`);
    setView(next);
  };

  const openAnalytics = (id: number) => {
    window.history.pushState(null, '', `/app/files/${id}`);
    setFileId(id);
    setView('analytics');
    window.scrollTo(0, 0);
  };

  const [confirmLogout, setConfirmLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const logout = async () => {
    setLoggingOut(true);
    await api.auth.logout().catch(() => null);
    onLogout();
  };

  const storagePercent = usage
    ? Math.min(100, (usage.storage.bytes / usage.limits.storage_bytes) * 100)
    : 0;

  return (
    <div className="brand-surface shell">
      <aside className="sidebar">
        <div className="sidebar-top">
          <Logo />
        </div>

        <nav className="sidebar-nav" aria-label="Drive">
          <NavItem
            icon={<FolderIcon />}
            label="Uploads"
            meta={fileCount === null ? '' : String(fileCount)}
            active={view === 'uploads' || view === 'analytics'}
            onClick={() => go('uploads')}
          />
          <NavItem
            icon={<GaugeIcon />}
            label="Usage"
            meta={
              usage
                ? `${storagePercent.toFixed(storagePercent > 0 && storagePercent < 1 ? 1 : 0)}%`
                : ''
            }
            active={view === 'usage'}
            onClick={() => go('usage')}
          />
          <NavItem
            icon={<AgentIcon />}
            label="Agents"
            meta=""
            active={view === 'agents'}
            onClick={() => go('agents')}
          />
          <NavItem
            icon={<UserIcon />}
            label="Account"
            meta=""
            active={view === 'account'}
            onClick={() => go('account')}
          />
        </nav>

        <button
          type="button"
          className="sidebar-meter"
          onClick={() => go('usage')}
          title="Storage used"
        >
          <span className="sidebar-meter-head">
            <span>Storage</span>
            <span>{usage ? formatBytes(usage.storage.bytes) : '—'}</span>
          </span>
          <span className="track">
            <span
              className={`fill ${storagePercent >= 90 ? 'danger' : storagePercent >= 70 ? 'warn' : 'ok'}`}
              style={{ width: `${storagePercent}%` }}
            />
          </span>
          <span className="faint">
            of {usage ? formatBytes(usage.limits.storage_bytes) : '10 GB'} free
          </span>
        </button>

        <div className="sidebar-foot">
          <span className="avatar" aria-hidden="true">
            {user.email.slice(0, 1).toUpperCase()}
          </span>
          <span className="sidebar-user truncate" title={user.email}>
            {user.email}
          </span>
          <ThemeToggle />
          <button
            type="button"
            className="theme-toggle"
            onClick={() => setConfirmLogout(true)}
            aria-label="Log out"
            title="Log out"
          >
            <LogoutIcon />
          </button>
        </div>
      </aside>

      <main className="shell-main">
        <Uploads
          hidden={view !== 'uploads'}
          onChange={() => loadUsage(true).catch(() => null)}
          onCount={setFileCount}
          onAnalytics={openAnalytics}
        />
        {view === 'analytics' && fileId ? (
          <FileAnalytics key={fileId} fileId={fileId} onBack={() => go('uploads')} />
        ) : null}
        {view === 'usage' ? (
          <UsagePage
            usage={usage}
            refreshing={refreshing}
            onRefresh={() => loadUsage(true).catch(() => null)}
          />
        ) : null}
        {view === 'agents' ? <Agents /> : null}
        {view === 'account' ? <Account user={user} /> : null}
      </main>

      {confirmLogout ? (
        <Modal
          eyebrow="Log out"
          title={<>Log out of your drive?</>}
          onClose={() => setConfirmLogout(false)}
        >
          <p className="modal-body">
            You are signed in as <strong>{user.email}</strong>. Your files stay where they are, and
            connected agents keep working.
          </p>
          <div className="modal-actions">
            <button
              type="button"
              className="button button-secondary"
              onClick={() => setConfirmLogout(false)}
            >
              Stay signed in
            </button>
            <button
              type="button"
              className="button button-primary"
              disabled={loggingOut}
              onClick={logout}
            >
              {loggingOut ? 'Logging out…' : 'Log out'}
            </button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}

function NavItem({
  icon,
  label,
  meta,
  active,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  meta: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={active ? 'nav-item active' : 'nav-item'}
      aria-current={active ? 'page' : undefined}
      onClick={onClick}
    >
      {icon}
      <span>{label}</span>
      {meta ? <span className="nav-meta">{meta}</span> : null}
    </button>
  );
}
