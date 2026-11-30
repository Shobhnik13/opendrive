import { useState, type FormEvent } from 'react';

import type { FileItem } from '../lib/api';
import { Modal } from './Modal';

export type FileAction = 'rename' | 'rotate' | 'delete';

type Props = {
  action: FileAction;
  file: FileItem;
  onClose: () => void;
  /** Each handler resolves to true when the change worked, which closes the dialog. */
  onRename: (name: string) => Promise<boolean>;
  onRotate: () => Promise<boolean>;
  onDelete: () => Promise<boolean>;
};

export function FileDialog({ action, file, onClose, onRename, onRotate, onDelete }: Props) {
  const [busy, setBusy] = useState(false);

  const run = async (change: () => Promise<boolean>) => {
    setBusy(true);
    const ok = await change();
    setBusy(false);

    if (ok) {
      onClose();
    }
  };

  if (action === 'rename') {
    return (
      <RenameDialog
        file={file}
        busy={busy}
        onClose={onClose}
        onSave={(name) => run(() => onRename(name))}
      />
    );
  }

  if (action === 'rotate') {
    return (
      <Modal eyebrow="Share link" title={<>Make a new link?</>} onClose={onClose}>
        <p className="modal-body">
          <strong>{file.name}</strong> gets a fresh link and the old one stops working right away.
          Anyone you shared it with will need the new link.
        </p>
        <div className="modal-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="button button-primary"
            disabled={busy}
            onClick={() => run(onRotate)}
          >
            {busy ? 'Making…' : 'Make new link'}
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal eyebrow="Delete file" title={<>Delete this file?</>} onClose={onClose}>
      <p className="modal-body">
        <strong>{file.name}</strong> is removed for good
        {file.visibility === 'public' ? ', and its share link stops working' : ''}. This cannot be
        undone.
      </p>
      <div className="modal-actions">
        <button type="button" className="button button-secondary" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="button button-danger"
          disabled={busy}
          onClick={() => run(onDelete)}
        >
          {busy ? 'Deleting…' : 'Delete file'}
        </button>
      </div>
    </Modal>
  );
}

type RenameProps = {
  file: FileItem;
  busy: boolean;
  onClose: () => void;
  onSave: (name: string) => void;
};

function RenameDialog({ file, busy, onClose, onSave }: RenameProps) {
  const [name, setName] = useState(file.name);
  const trimmed = name.trim();
  const problem = !trimmed
    ? 'Name cannot be empty'
    : trimmed.length > 255
      ? 'Name is too long'
      : '';
  const unchanged = trimmed === file.name;

  const submit = (event: FormEvent) => {
    event.preventDefault();

    if (!problem && !unchanged) {
      onSave(trimmed);
    }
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
              // Select the name without its extension, like Finder does.
              const dot = file.name.lastIndexOf('.');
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
          <button
            className="button button-primary"
            disabled={busy || Boolean(problem) || unchanged}
          >
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
