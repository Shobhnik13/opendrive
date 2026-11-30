import { useEffect, useState } from 'react';

import { api } from '../lib/api';
import type { PublicFile } from '../lib/api';
import { Logo } from '../components/Logo';
import { ThemeToggle } from '../components/ThemeToggle';
import { formatBytes, formatDate, kindOf } from '../lib/format';

export function Viewer({ shareId }: { shareId: string }) {
  const [file, setFile] = useState<PublicFile | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    const source = new URLSearchParams(window.location.search).get('s') || '';

    api.publicFiles
      .get(shareId, { referrer: document.referrer, source })
      .then((shared) => {
        setFile(shared);
        document.title = shared.name;
      })
      .catch(() => setMissing(true));
  }, [shareId]);

  if (missing) {
    return (
      <div className="brand-surface gate">
        <header className="gate-nav">
          <Logo />
          <ThemeToggle />
        </header>
        <div className="gate-card reveal">
          <p className="eyebrow">404</p>
          <h1 className="gate-title">
            Nothing here. <em>This link is private, removed, or never existed.</em>
          </h1>
        </div>
      </div>
    );
  }

  if (!file) {
    return <div className="brand-surface gate faint">Loading…</div>;
  }

  const kind = kindOf(file.mime_type);
  const downloadHref = `/api/public/${encodeURIComponent(shareId)}/raw?download=1`;

  return (
    <div className="brand-surface viewer">
      <header className="viewer-head">
        <Logo />
        <div className="viewer-file">
          <span className={`kind kind-${kind}`}>{kind}</span>
          <div className="file-main">
            <strong className="truncate">{file.name}</strong>
            <span className="mono faint">
              {formatBytes(file.size_bytes)} · {formatDate(file.created_at)}
            </span>
          </div>
        </div>
        <div className="viewer-actions">
          <ThemeToggle />
          <a className="button button-primary" href={downloadHref}>
            Download
          </a>
        </div>
      </header>

      <main className="viewer-body">
        {kind === 'pdf' ? <iframe title={file.name} src={file.view_url} /> : null}
        {kind === 'video' ? (
          <video src={file.view_url} controls playsInline preload="metadata" />
        ) : null}
        {kind === 'image' ? <img src={file.view_url} alt={file.name} /> : null}
        {kind === 'audio' ? <audio src={file.view_url} controls preload="metadata" /> : null}
        {kind === 'other' ? (
          <div className="gate-card">
            <p className="eyebrow">No preview</p>
            <h1 className="gate-title">
              {file.name} <em>is ready to download.</em>
            </h1>
            <a className="button button-primary button-large" href={downloadHref}>
              Download {formatBytes(file.size_bytes)}
            </a>
          </div>
        ) : null}
      </main>
    </div>
  );
}
