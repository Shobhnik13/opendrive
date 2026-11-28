import {useState} from 'react';
import type {FormEvent} from 'react';

import type {FileItem} from '../api';
import {Modal} from './Modal';

export type FileAction = 'rename' | 'rotate' | 'delete';

export function FileDialog({action, file, onClose, onConfirm}: {action: FileAction; file: FileItem; onClose: () => void; onConfirm: (body: Record<string, unknown>) => Promise<boolean>}) {
  let [busy, setBusy] = useState(false);

  let run = async (body: Record<string, unknown>) => {
    setBusy(true);
    let ok = await onConfirm(body);
    setBusy(false);
    ok ? onClose() : null;
  };

  if (action === 'rename') {
    return <RenameDialog file={file} busy={busy} onClose={onClose} onSave={(name) => run({name})} />;
  }

  if (action === 'rotate') {
    return (
      <Modal eyebrow="Share link" title={<>Make a new link?</>} onClose={onClose}>
        <p className="modal-body">
          <strong>{file.name}</strong> gets a fresh link and the old one stops working right away. Anyone you shared it with will need the new link.
        </p>
        <div className="modal-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="button button-primary" disabled={busy} onClick={() => run({rotate_share_id: true})}>
            {busy ? 'Making…' : 'Make new link'}
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal eyebrow="Delete file" title={<>Delete this file?</>} onClose={onClose}>
      <p className="modal-body">
        <strong>{file.name}</strong> is removed for good{file.visibility === 'public' ? ', and its share link stops working' : ''}. This cannot be undone.
      </p>
      <div className="modal-actions">
        <button type="button" className="button button-secondary" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="button button-danger" disabled={busy} onClick={() => run({active: 0})}>
          {busy ? 'Deleting…' : 'Delete file'}
        </button>
      </div>
    </Modal>
  );
}

function RenameDialog({file, busy, onClose, onSave}: {file: FileItem; busy: boolean; onClose: () => void; onSave: (name: string) => void}) {
  let [name, setName] = useState(file.name);
  let trimmed = name.trim();
  let problem = !trimmed ? 'Name cannot be empty' : trimmed.length > 255 ? 'Name is too long' : '';

  let submit = (event: FormEvent) => {
    event.preventDefault();
    !problem && trimmed !== file.name ? onSave(trimmed) : null;
  };

  return (
    <Modal eyebrow="Rename" title={<>Give it a new name</>} onClose={onClose}>
      <form className="modal-form" onSubmit={submit}>
        <div className="field">
          <label htmlFor="rename-input">File name</label>
          <input
            id="rename-input"
            value={name}
            autoFocus
            onFocus={(event) => {
              let dot = file.name.lastIndexOf('.');
              event.target.setSelectionRange(0, dot > 0 ? dot : file.name.length);
            }}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        {problem ? <p className="error">{problem}</p> : null}
        <div className="modal-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="button button-primary" disabled={busy || Boolean(problem) || trimmed === file.name}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
