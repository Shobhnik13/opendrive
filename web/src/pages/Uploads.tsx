import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DragEvent, MouseEvent } from 'react';

import { api, shareUrl } from '../lib/api';
import type { FileItem } from '../lib/api';
import { FileDialog } from '../components/FileDialogs';
import type { FileAction } from '../components/FileDialogs';
import { UploadIcon } from '../components/icons';
import { formatBytes, formatDate, kindOf } from '../lib/format';
import type { Kind } from '../lib/format';
import { uploadFile } from '../lib/upload';

type UploadJob = {
  key: string;
  name: string;
  loaded: number;
  total: number;
  error?: string;
  controller: AbortController;
};

const FILTERS: ('all' | Kind)[] = ['all', 'pdf', 'video', 'image', 'audio', 'other'];

export function Uploads({
  hidden,
  onChange,
  onCount,
  onAnalytics,
}: {
  hidden: boolean;
  onChange: () => void;
  onCount: (count: number) => void;
  onAnalytics: (fileId: number) => void;
}) {
  const [files, setFiles] = useState<FileItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [jobs, setJobs] = useState<UploadJob[]>([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | Kind>('all');
  const [action, setAction] = useState<{ kind: FileAction; file: FileItem } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [toast, setToast] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const flash = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(''), 2500);
  };

  const loadFiles = useCallback(async () => {
    setFiles(await api.files.list());
    setLoaded(true);
  }, []);

  useEffect(() => {
    loadFiles().catch((err) => flash(err.message));
  }, [loadFiles]);

  useEffect(() => {
    if (loaded) {
      onCount(files.length);
    }
  }, [files.length, loaded, onCount]);

  const patchJob = (key: string, patch: Partial<UploadJob>) =>
    setJobs((all) => all.map((job) => (job.key === key ? { ...job, ...patch } : job)));

  const startUploads = (list: FileList | File[]) => {
    for (const file of Array.from(list)) {
      const key = `${file.name}-${file.size}-${Math.random()}`;
      const controller = new AbortController();

      setJobs((all) => [...all, { key, name: file.name, loaded: 0, total: file.size, controller }]);

      uploadFile(file, (progress) => patchJob(key, progress), controller.signal)
        .then((uploaded) => {
          setFiles((all) => [uploaded, ...all.filter((f) => f.id !== uploaded.id)]);
          setJobs((all) => all.filter((job) => job.key !== key));
          onChange();
        })
        .catch((err) => patchJob(key, { error: err.message }));
    }
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);

    if (event.dataTransfer.files.length) {
      startUploads(event.dataTransfer.files);
    }
  };

  const replaceFile = (updated: FileItem) =>
    setFiles((all) => all.map((f) => (f.id === updated.id ? updated : f)));

  /** Runs a change and shows its error as a toast. Resolves to null when it failed. */
  const attempt = async <T,>(change: () => Promise<T>): Promise<T | null> => {
    try {
      return await change();
    } catch (err) {
      flash((err as Error).message);

      return null;
    }
  };

  const copyLink = async (file: FileItem) => {
    await navigator.clipboard.writeText(shareUrl(file.share_id));
    flash(`Link copied · ${shareUrl(file.share_id).replace(/^https?:\/\//, '')}`);
  };

  const togglePublic = async (file: FileItem) => {
    const updated = await attempt(() =>
      api.files.update(file.id, {
        visibility: file.visibility === 'public' ? 'private' : 'public',
      }),
    );

    if (updated) {
      replaceFile(updated);

      if (updated.visibility === 'public') {
        await copyLink(updated);
      }
    }
  };

  const rename = async (file: FileItem, name: string) => {
    const updated = await attempt(() => api.files.update(file.id, { name }));

    if (updated) {
      replaceFile(updated);
    }

    return Boolean(updated);
  };

  const rotateLink = async (file: FileItem) => {
    const updated = await attempt(() => api.files.rotateLink(file.id));

    if (updated) {
      replaceFile(updated);
      await copyLink(updated);
    }

    return Boolean(updated);
  };

  const remove = async (file: FileItem) => {
    const removed = await attempt(async () => {
      await api.files.remove(file.id);

      return true;
    });

    if (removed) {
      setFiles((all) => all.filter((f) => f.id !== file.id));
      onChange();
      flash(`Deleted ${file.name}`);
    }

    return Boolean(removed);
  };

  const openAction = (kind: FileAction, file: FileItem, event: MouseEvent<HTMLButtonElement>) => {
    closeMenu(event);
    setAction({ kind, file });
  };

  const open = async (file: FileItem) => {
    const tab = window.open('', '_blank');

    try {
      const { view_url: viewUrl } = await api.files.get(file.id);

      if (tab) {
        tab.location.href = viewUrl;
      }
    } catch (err) {
      tab?.close();
      flash((err as Error).message);
    }
  };

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();

    return files.filter(
      (file) =>
        (filter === 'all' || kindOf(file.mime_type) === filter) &&
        (!q || file.name.toLowerCase().includes(q)),
    );
  }, [files, query, filter]);

  const publicCount = files.filter((file) => file.visibility === 'public').length;

  return (
    <section
      className="view"
      hidden={hidden}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target || !e.relatedTarget) {
          setDragging(false);
        }
      }}
      onDrop={onDrop}
    >
      <input
        ref={inputRef}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files) {
            startUploads(e.target.files);
          }

          e.target.value = '';
        }}
      />

      <div className="view-heading">
        <div>
          <p className="eyebrow">
            {files.length} files · {publicCount} public
          </p>
          <h1 className="app-title">
            Uploads. <em>Private until you share them.</em>
          </h1>
        </div>
        <button
          type="button"
          className="button button-primary"
          onClick={() => inputRef.current?.click()}
        >
          <UploadIcon /> Upload
        </button>
      </div>

      {jobs.length ? (
        <section className="panel jobs">
          <div className="panel-head">
            <span>Uploading</span>
            <span>{jobs.length}</span>
          </div>
          {jobs.map((job) => (
            <div key={job.key} className="job">
              <div className="job-row">
                <span className="truncate">{job.name}</span>
                <span className="mono faint">
                  {job.error ? '' : `${formatBytes(job.loaded)} / ${formatBytes(job.total)}`}
                </span>
                {job.error ? (
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => setJobs((all) => all.filter((j) => j.key !== job.key))}
                  >
                    Dismiss
                  </button>
                ) : (
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => job.controller.abort()}
                  >
                    Cancel
                  </button>
                )}
              </div>
              {job.error ? (
                <p className="error">{job.error}</p>
              ) : (
                <div className="track">
                  <div
                    className="fill"
                    style={{ width: `${job.total ? (job.loaded / job.total) * 100 : 0}%` }}
                  />
                </div>
              )}
            </div>
          ))}
        </section>
      ) : null}

      <section className="panel">
        <div className="toolbar">
          <input
            className="search"
            placeholder="Search files"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="filters" role="tablist" aria-label="File type">
            {FILTERS.map((value) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={filter === value}
                className={filter === value ? 'filter active' : 'filter'}
                onClick={() => setFilter(value)}
              >
                {value}
              </button>
            ))}
          </div>
        </div>

        {visible.length ? (
          <ul className="files">
            {visible.map((file) => (
              <li key={file.id} className="file">
                <span className={`kind kind-${kindOf(file.mime_type)}`}>
                  {kindOf(file.mime_type)}
                </span>
                <div className="file-main">
                  <button
                    type="button"
                    className="file-name"
                    onClick={() => open(file)}
                    disabled={file.status !== 'ready'}
                    title={file.name}
                  >
                    {file.name}
                  </button>
                  <span className="mono faint">
                    {formatBytes(file.size_bytes)} · {formatDate(file.created_at)}
                    {file.status === 'ready' ? (
                      <>
                        {' · '}
                        <button
                          type="button"
                          className="views-link"
                          onClick={() => onAnalytics(file.id)}
                        >
                          {file.view_count} {file.view_count === 1 ? 'view' : 'views'}
                        </button>
                      </>
                    ) : null}
                    {file.status === 'pending' ? ' · upload incomplete' : ''}
                  </span>
                </div>
                <div className="file-actions">
                  {file.status === 'ready' ? (
                    <label
                      className="switch"
                      title={
                        file.visibility === 'public'
                          ? 'Public: anyone with the link'
                          : 'Private: only you'
                      }
                    >
                      <input
                        type="checkbox"
                        checked={file.visibility === 'public'}
                        onChange={() => togglePublic(file)}
                      />
                      <span>{file.visibility}</span>
                    </label>
                  ) : null}
                  {file.visibility === 'public' ? (
                    <button
                      type="button"
                      className="button button-secondary button-small"
                      onClick={() => copyLink(file)}
                    >
                      Copy link
                    </button>
                  ) : null}
                  <details className="menu">
                    <summary aria-label="More actions">⋯</summary>
                    <div className="menu-items">
                      {file.status === 'ready' ? (
                        <button
                          type="button"
                          onClick={(event) => {
                            closeMenu(event);
                            onAnalytics(file.id);
                          }}
                        >
                          Analytics
                        </button>
                      ) : null}
                      <button type="button" onClick={(event) => openAction('rename', file, event)}>
                        Rename
                      </button>
                      {file.visibility === 'public' ? (
                        <button
                          type="button"
                          onClick={(event) => openAction('rotate', file, event)}
                        >
                          New link
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="danger"
                        onClick={(event) => openAction('delete', file, event)}
                      >
                        Delete
                      </button>
                    </div>
                  </details>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="empty">
            {!loaded ? (
              <span className="faint">Loading…</span>
            ) : files.length ? (
              <span className="faint">No files match.</span>
            ) : (
              <>
                <p className="empty-title">
                  Nothing here yet. <em>Drop a file anywhere.</em>
                </p>
                <button
                  type="button"
                  className="button button-primary"
                  onClick={() => inputRef.current?.click()}
                >
                  <UploadIcon /> Upload a file
                </button>
              </>
            )}
          </div>
        )}
      </section>

      {dragging ? <div className="dropzone">Drop to upload</div> : null}
      {action ? (
        <FileDialog
          action={action.kind}
          file={action.file}
          onClose={() => setAction(null)}
          onRename={(name) => rename(action.file, name)}
          onRotate={() => rotateLink(action.file)}
          onDelete={() => remove(action.file)}
        />
      ) : null}
      {toast ? <div className="toast">{toast}</div> : null}
    </section>
  );
}

/** Closes the ⋯ menu (a <details>) that the clicked item sits in. */
function closeMenu(event: MouseEvent<HTMLButtonElement>) {
  const menu = event.currentTarget.closest('details');

  if (menu) {
    menu.open = false;
  }
}
