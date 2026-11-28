import {useCallback, useEffect, useState} from 'react';
import type {FormEvent} from 'react';

import {api} from '../api';
import {CheckIcon} from '../components/icons';
import {Modal} from '../components/Modal';
import {formatDate, timeAgo} from '../format';
import {AGENTS, connectSnippet, TRY_PROMPTS} from '../lib/agents';
import type {AgentId} from '../lib/agents';

type ApiKey = {id: number; name: string; key_prefix: string; scope: 'read' | 'full'; last_used_at: string | null; created_at: string};

type Connect = {package: string; local_entry: string | null};

export function Agents() {
  let [keys, setKeys] = useState<ApiKey[]>([]);
  let [connect, setConnect] = useState<Connect>({package: 'open-drive-mcp', local_entry: null});
  let [agent, setAgent] = useState<AgentId>('claude-code');
  let [name, setName] = useState('Claude Code');
  let [nameTouched, setNameTouched] = useState(false);
  let [scope, setScope] = useState<'full' | 'read'>('full');
  let [created, setCreated] = useState<(ApiKey & {key: string; agent: AgentId}) | null>(null);
  let [busy, setBusy] = useState(false);
  let [error, setError] = useState('');
  let [copied, setCopied] = useState('');
  let [revoking, setRevoking] = useState<ApiKey | null>(null);

  let load = useCallback(async () => {
    let data = await api<{api_keys: ApiKey[]; connect: Connect}>('GET', '/api-keys');
    setKeys(data.api_keys);
    setConnect(data.connect);

    return data.api_keys;
  }, []);

  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, [load]);

  let connected = Boolean(created && keys.find((key) => key.id === created.id)?.last_used_at);

  useEffect(() => {
    if (!created || connected) {
      return;
    }

    let timer = window.setInterval(() => load().catch(() => null), 3000);

    return () => window.clearInterval(timer);
  }, [created, connected, load]);

  let pickAgent = (next: AgentId) => {
    setAgent(next);
    nameTouched ? null : setName(AGENTS.find((entry) => entry.id === next)!.label);
  };

  let create = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');

    try {
      let data = await api<{api_key: ApiKey & {key: string}}>('POST', '/api-keys', {name, scope});
      setCreated({...data.api_key, agent});
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  let copy = async (text: string, label: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(label);
    window.setTimeout(() => setCopied(''), 1800);
  };

  let revoke = async (key: ApiKey) => {
    try {
      await api('PUT', `/api-keys/${key.id}`, {active: 0});
      setKeys((all) => all.filter((entry) => entry.id !== key.id));
      created?.id === key.id ? setCreated(null) : null;
      setRevoking(null);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  let createdAgent = created ? AGENTS.find((entry) => entry.id === created.agent)! : null;
  let snippet = created ? connectSnippet(created.agent, {url: window.location.origin, key: created.key, localEntry: connect.local_entry, packageName: connect.package}) : '';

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
                  <button key={entry.id} type="button" role="radio" aria-checked={agent === entry.id} className={agent === entry.id ? 'agent-choice active' : 'agent-choice'} onClick={() => pickAgent(entry.id)}>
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
                    <button type="button" className={scope === 'full' ? 'access-option active' : 'access-option'} onClick={() => setScope('full')}>
                      <strong>Full access</strong>
                      <span>Upload, share, rename and delete. Asks you before anything risky.</span>
                    </button>
                    <button type="button" className={scope === 'read' ? 'access-option active' : 'access-option'} onClick={() => setScope('read')}>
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
                  <p className="step-note">{createdAgent.where} The key is inside, and this is the only time it is shown.</p>
                  <div className="snippet">
                    <button type="button" className="button button-primary button-small snippet-copy" onClick={() => copy(snippet, 'snippet')}>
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
                    {connected ? `${createdAgent.label} is connected` : `Waiting for ${createdAgent.label} to connect…`}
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
                  <button key={prompt} type="button" className="prompt-chip" disabled={!created} onClick={() => copy(prompt, prompt)}>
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
                <span className={key.scope === 'full' ? 'scope-chip full' : 'scope-chip'}>{key.scope === 'full' ? 'Full access' : 'Read only'}</span>
                <span className="mono faint">{key.last_used_at ? `used ${timeAgo(key.last_used_at)}` : 'never used'}</span>
                <button type="button" className="button button-secondary button-small" onClick={() => setRevoking(key)}>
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
            <strong>{revoking.name}</strong> stops working right away. Any agent using it loses access to your drive. Your files are not touched.
          </p>
          <div className="modal-actions">
            <button type="button" className="button button-secondary" onClick={() => setRevoking(null)}>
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
