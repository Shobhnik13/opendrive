import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import type {DragEvent, MouseEvent} from 'react';

import {api, shareUrl} from '../api';
import type {FileItem} from '../api';
import {FileDialog} from '../components/FileDialogs';
import type {FileAction} from '../components/FileDialogs';
import {UploadIcon} from '../components/icons';
import {formatBytes, formatDate, kindOf} from '../format';
import type {Kind} from '../format';
import {uploadFile} from '../upload';

type UploadJob = {key: string; name: string; loaded: number; total: number; error?: string; controller: AbortController};

const FILTERS: ('all' | Kind)[] = ['all', 'pdf', 'video', 'image', 'audio', 'other'];

export function Uploads({hidden, onChange, onCount, onAnalytics}: {hidden: boolean; onChange: () => void; onCount: (count: number) => void; onAnalytics: (fileId: number) => void}) {
  let [files, setFiles] = useState<FileItem[]>([]);
  let [loaded, setLoaded] = useState(false);
  let [jobs, setJobs] = useState<UploadJob[]>([]);
  let [query, setQuery] = useState('');
  let [filter, setFilter] = useState<'all' | Kind>('all');
  let [action, setAction] = useState<{kind: FileAction; file: FileItem} | null>(null);
  let [dragging, setDragging] = useState(false);
  let [toast, setToast] = useState('');
  let inputRef = useRef<HTMLInputElement>(null);

  let flash = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(''), 2500);
  };

  let loadFiles = useCallback(async () => {
    let data = await api<{files: FileItem[]}>('GET', '/files');
    setFiles(data.files);
    setLoaded(true);
  }, []);

  useEffect(() => {
    loadFiles().catch((err) => flash(err.message));
  }, [loadFiles]);

  useEffect(() => {
    loaded ? onCount(files.length) : null;
  }, [files.length, loaded, onCount]);

  let patchJob = (key: string, patch: Partial<UploadJob>) => setJobs((all) => all.map((job) => (job.key === key ? {...job, ...patch} : job)));

  let startUploads = (list: FileList | File[]) => {
    for (let file of Array.from(list)) {
      let key = `${file.name}-${file.size}-${Math.random()}`;
      let controller = new AbortController();

      setJobs((all) => [...all, {key, name: file.name, loaded: 0, total: file.size, controller}]);

      uploadFile(file, (progress) => patchJob(key, progress), controller.signal)
        .then((uploaded) => {
          setFiles((all) => [uploaded, ...all.filter((f) => f.id !== uploaded.id)]);
          setJobs((all) => all.filter((job) => job.key !== key));
          onChange();
        })
        .catch((err) => patchJob(key, {error: err.message}));
    }
  };

  let onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    event.dataTransfer.files.length ? startUploads(event.dataTransfer.files) : null;
  };

  let update = async (file: FileItem, body: Record<string, unknown>) => {
    try {
      let data = await api<{file: FileItem}>('PUT', `/files/${file.id}`, body);

      if (body.active === 0) {
        setFiles((all) => all.filter((f) => f.id !== file.id));
        onChange();
      } else {
        setFiles((all) => all.map((f) => (f.id === file.id ? data.file : f)));
      }

      return data.file;
    } catch (err) {
      flash((err as Error).message);

      return null;
    }
  };

  let copyLink = async (file: FileItem) => {
    await navigator.clipboard.writeText(shareUrl(file.share_id));
    flash(`Link copied · ${shareUrl(file.share_id).replace(/^https?:\/\//, '')}`);
  };

  let togglePublic = async (file: FileItem) => {
    let updated = await update(file, {visibility: file.visibility === 'public' ? 'private' : 'public'});

    updated?.visibility === 'public' ? await copyLink(updated) : null;
  };

  let runAction = async (file: FileItem, body: Record<string, unknown>) => {
    let updated = await update(file, body);

    if (updated && body.rotate_share_id) {
      await copyLink(updated);
    }

    if (updated && body.active === 0) {
      flash(`Deleted ${file.name}`);
    }

    return Boolean(updated);
  };

  let openAction = (kind: FileAction, file: FileItem, event: MouseEvent<HTMLButtonElement>) => {
    let menu = event.currentTarget.closest('details');
    menu ? (menu.open = false) : null;
    setAction({kind, file});
  };

  let open = async (file: FileItem) => {
    let tab = window.open('', '_blank');

    try {
      let data = await api<{file: FileItem}>('GET', `/files/${file.id}`);
      tab ? (tab.location.href = data.file.view_url!) : null;
    } catch (err) {
      tab?.close();
      flash((err as Error).message);
    }
  };

  let visible = useMemo(() => {
    let q = query.trim().toLowerCase();

    return files.filter((file) => (filter === 'all' || kindOf(file.mime_type) === filter) && (!q || file.name.toLowerCase().includes(q)));
  }, [files, query, filter]);

  let publicCount = files.filter((file) => file.visibility === 'public').length;

  return (
    <section
      className="view"
      hidden={hidden}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => (e.currentTarget === e.target || !e.relatedTarget ? setDragging(false) : null)}
      onDrop={onDrop}
    >
      <input
        ref={inputRef}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          e.target.files ? startUploads(e.target.files) : null;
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
        <button type="button" className="button button-primary" onClick={() => inputRef.current?.click()}>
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
                <span className="mono faint">{job.error ? '' : `${formatBytes(job.loaded)} / ${formatBytes(job.total)}`}</span>
                {job.error ? (
                  <button type="button" className="text-button" onClick={() => setJobs((all) => all.filter((j) => j.key !== job.key))}>
                    Dismiss
                  </button>
                ) : (
                  <button type="button" className="text-button" onClick={() => job.controller.abort()}>
                    Cancel
                  </button>
                )}
              </div>
              {job.error ? (
                <p className="error">{job.error}</p>
              ) : (
                <div className="track">
                  <div className="fill" style={{width: `${job.total ? (job.loaded / job.total) * 100 : 0}%`}} />
                </div>
              )}
            </div>
          ))}
        </section>
      ) : null}

      <section className="panel">
        <div className="toolbar">
          <input className="search" placeholder="Search files" value={query} onChange={(e) => setQuery(e.target.value)} />
          <div className="filters" role="tablist" aria-label="File type">
            {FILTERS.map((value) => (
              <button key={value} type="button" role="tab" aria-selected={filter === value} className={filter === value ? 'filter active' : 'filter'} onClick={() => setFilter(value)}>
                {value}
              </button>
            ))}
          </div>
        </div>

        {visible.length ? (
          <ul className="files">
            {visible.map((file) => (
              <li key={file.id} className="file">
                <span className={`kind kind-${kindOf(file.mime_type)}`}>{kindOf(file.mime_type)}</span>
                <div className="file-main">
                  <button type="button" className="file-name" onClick={() => open(file)} disabled={file.status !== 'ready'} title={file.name}>
                    {file.name}
                  </button>
                  <span className="mono faint">
                    {formatBytes(file.size_bytes)} · {formatDate(file.created_at)}
                    {file.status === 'ready' ? (
                      <>
                        {' · '}
                        <button type="button" className="views-link" onClick={() => onAnalytics(file.id)}>
                          {file.view_count} {file.view_count === 1 ? 'view' : 'views'}
                        </button>
                      </>
                    ) : null}
                    {file.status === 'pending' ? ' · upload incomplete' : ''}
                  </span>
                </div>
                <div className="file-actions">
                  {file.status === 'ready' ? (
                    <label className="switch" title={file.visibility === 'public' ? 'Public: anyone with the link' : 'Private: only you'}>
                      <input type="checkbox" checked={file.visibility === 'public'} onChange={() => togglePublic(file)} />
                      <span>{file.visibility}</span>
                    </label>
                  ) : null}
                  {file.visibility === 'public' ? (
                    <button type="button" className="button button-secondary button-small" onClick={() => copyLink(file)}>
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
                            let menu = event.currentTarget.closest('details');
                            menu ? (menu.open = false) : null;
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
                        <button type="button" onClick={(event) => openAction('rotate', file, event)}>
                          New link
                        </button>
                      ) : null}
                      <button type="button" className="danger" onClick={(event) => openAction('delete', file, event)}>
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
                <button type="button" className="button button-primary" onClick={() => inputRef.current?.click()}>
                  <UploadIcon /> Upload a file
                </button>
              </>
            )}
          </div>
        )}
      </section>

      {dragging ? <div className="dropzone">Drop to upload</div> : null}
      {action ? <FileDialog action={action.kind} file={action.file} onClose={() => setAction(null)} onConfirm={(body) => runAction(action.file, body)} /> : null}
      {toast ? <div className="toast">{toast}</div> : null}
    </section>
  );
}
