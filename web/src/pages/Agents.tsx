import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';

import { api } from '../lib/api';
import type { ApiKey, KeyScope } from '../lib/api';
import { CheckIcon } from '../components/icons';
import { Modal } from '../components/Modal';
import { formatDate, timeAgo } from '../lib/format';
import { AGENTS, connectSnippet, MCP_ENTRY_PLACEHOLDER, TRY_PROMPTS } from '../lib/agents';
import type { AgentId } from '../lib/agents';

export function Agents() {
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [mcpEntry, setMcpEntry] = useState<string | null>(null);
  const [agent, setAgent] = useState<AgentId>('claude-code');
  const [name, setName] = useState('Claude Code');
  const [nameTouched, setNameTouched] = useState(false);
  const [scope, setScope] = useState<KeyScope>('full');
  const [created, setCreated] = useState<(ApiKey & { key: string; agent: AgentId }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');
  const [revoking, setRevoking] = useState<ApiKey | null>(null);

  const load = useCallback(async () => {
    const data = await api.apiKeys.list();
    setKeys(data.api_keys);
    setMcpEntry(data.mcp_entry);

    return data.api_keys;
  }, []);

  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, [load]);

  const connected = Boolean(created && keys.find((key) => key.id === created.id)?.last_used_at);

  useEffect(() => {
    if (!created || connected) {
      return;
    }

    const timer = window.setInterval(() => load().catch(() => null), 3000);

    return () => window.clearInterval(timer);
  }, [created, connected, load]);

  const pickAgent = (next: AgentId) => {
    setAgent(next);

    if (!nameTouched) {
      setName(AGENTS.find((entry) => entry.id === next)!.label);
    }
  };

  const create = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');

    try {
      const apiKey = await api.apiKeys.create(name, scope);
      setCreated({ ...apiKey, agent });
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const copy = async (text: string, label: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(label);
    window.setTimeout(() => setCopied(''), 1800);
  };

  const revoke = async (key: ApiKey) => {
    try {
      await api.apiKeys.revoke(key.id);
      setKeys((all) => all.filter((entry) => entry.id !== key.id));

      if (created?.id === key.id) {
        setCreated(null);
      }

      setRevoking(null);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const createdAgent = created ? AGENTS.find((entry) => entry.id === created.agent)! : null;
  const snippet = created
    ? connectSnippet(created.agent, { url: window.location.origin, key: created.key, mcpEntry })
    : '';

  return (
    <section className="view">
      <div className="view-heading">
        <div>
          <p className="eyebrow">Claude Code · Codex · Cursor · OpenCode</p>
          <h1 className="app-title">
            Agents. <em>Let your agent run the drive.</em>
          </h1>
        </div>
      </div>

      <section className="panel">
        <div className="panel-head">
          <span>Connect an agent</span>
          <span>about a minute</span>
        </div>

        <ol className="steps">
          <li className="step">
            <span className="step-number">1</span>
            <div className="step-body">
              <h3>Pick your agent</h3>
              <div className="agent-picker" role="radiogroup" aria-label="Agent">
                {AGENTS.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    role="radio"
                    aria-checked={agent === entry.id}
                    className={agent === entry.id ? 'agent-choice active' : 'agent-choice'}
                    onClick={() => pickAgent(entry.id)}
                  >
                    <span className="agent-choice-icon">{entry.icon}</span>
                    {entry.label}
                  </button>
                ))}
              </div>
            </div>
          </li>

          <li className="step">
            <span className="step-number">2</span>
            <form className="step-body" onSubmit={create}>
              <h3>Name it and choose what it can do</h3>
              <div className="step-fields">
                <div className="field">
                  <label htmlFor="key-name">Name</label>
                  <input
                    id="key-name"
                    value={name}
                    maxLength={60}
                    onChange={(e) => {
                      setName(e.target.value);
                      setNameTouched(true);
                    }}
                  />
                </div>
                <div className="field">
                  <span className="field-label">Access</span>
                  <div className="access-options">
                    <button
                      type="button"
                      className={scope === 'full' ? 'access-option active' : 'access-option'}
                      onClick={() => setScope('full')}
                    >
                      <strong>Full access</strong>
                      <span>Upload, share, rename and delete. Asks you before anything risky.</span>
                    </button>
                    <button
                      type="button"
                      className={scope === 'read' ? 'access-option active' : 'access-option'}
                      onClick={() => setScope('read')}
                    >
                      <strong>Read only</strong>
                      <span>Look through files, links, views and storage. Changes nothing.</span>
                    </button>
                  </div>
                </div>
              </div>
              {error ? <p className="error">{error}</p> : null}
              <button className="button button-primary" disabled={busy || !name.trim()}>
                {busy ? 'Creating…' : created ? 'Create another key' : 'Create key'}
              </button>
            </form>
          </li>

          <li className={created ? 'step' : 'step step-locked'}>
            <span className="step-number">3</span>
            <div className="step-body">
              <h3>Add it to {createdAgent ? createdAgent.label : 'your agent'}</h3>
              {created && createdAgent ? (
                <>
                  <p className="step-note">
                    {mcpEntry ? null : (
                      <>
                        The connector runs on your computer. Clone the repo, run{' '}
                        <code>npm install && npm run build -w mcp</code>, and put its path in place
                        of <code>{MCP_ENTRY_PLACEHOLDER}</code>.{' '}
                      </>
                    )}
                    {createdAgent.where} The key is inside, and this is the only time it is shown.
                  </p>
                  <div className="snippet">
                    <button
                      type="button"
                      className="button button-primary button-small snippet-copy"
                      onClick={() => copy(snippet, 'snippet')}
                    >
                      {copied === 'snippet' ? (
                        <>
                          <CheckIcon /> Copied
                        </>
                      ) : (
                        'Copy'
                      )}
                    </button>
                    <pre>{snippet}</pre>
                  </div>
                  <p className={connected ? 'connection connected' : 'connection'}>
                    <span className="connection-dot" />
                    {connected
                      ? `${createdAgent.label} is connected`
                      : `Waiting for ${createdAgent.label} to connect…`}
                  </p>
                </>
              ) : (
                <p className="step-note">Create a key first. The setup line appears here.</p>
              )}
            </div>
          </li>

          <li className={created ? 'step' : 'step step-locked'}>
            <span className="step-number">4</span>
            <div className="step-body">
              <h3>Try asking</h3>
              <div className="prompt-chips">
                {TRY_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    className="prompt-chip"
                    disabled={!created}
                    onClick={() => copy(prompt, prompt)}
                  >
                    {copied === prompt ? 'Copied' : prompt}
                  </button>
                ))}
              </div>
            </div>
          </li>
        </ol>
      </section>

      <section className="panel">
        <div className="panel-head">
          <span>Agent keys</span>
          <span>{keys.length ? `${keys.length} active` : ''}</span>
        </div>
        {keys.length ? (
          <ul className="key-list">
            {keys.map((key) => (
              <li key={key.id}>
                <div className="file-main">
                  <strong className="truncate">{key.name}</strong>
                  <span className="mono faint">
                    {key.key_prefix}… · made {formatDate(key.created_at)}
                  </span>
                </div>
                <span className={key.scope === 'full' ? 'scope-chip full' : 'scope-chip'}>
                  {key.scope === 'full' ? 'Full access' : 'Read only'}
                </span>
                <span className="mono faint">
                  {key.last_used_at ? `used ${timeAgo(key.last_used_at)}` : 'never used'}
                </span>
                <button
                  type="button"
                  className="button button-secondary button-small"
                  onClick={() => setRevoking(key)}
                >
                  Revoke
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="note padded">No agents yet. Connect one above.</p>
        )}
      </section>

      {revoking ? (
        <Modal eyebrow="Agent key" title={<>Revoke this key?</>} onClose={() => setRevoking(null)}>
          <p className="modal-body">
            <strong>{revoking.name}</strong> stops working right away. Any agent using it loses
            access to your drive. Your files are not touched.
          </p>
          <div className="modal-actions">
            <button
              type="button"
              className="button button-secondary"
              onClick={() => setRevoking(null)}
            >
              Cancel
            </button>
            <button type="button" className="button button-danger" onClick={() => revoke(revoking)}>
              Revoke key
            </button>
          </div>
        </Modal>
      ) : null}
    </section>
  );
}
