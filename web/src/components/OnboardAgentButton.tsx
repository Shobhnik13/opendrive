import { useRef, useState } from 'react';
import type { CSSProperties } from 'react';

import { AGENTS } from '../lib/agents';
import type { AgentId } from '../lib/agents';
import { ArrowIcon, CheckIcon } from './icons';

export const REPOSITORY_URL = 'https://github.com/Shobhnik13/open-drive';

type Path = 'new' | 'existing';

const RUN_STEP: Record<AgentId, string> = {
  'claude-code':
    'Start the app with `npm run dev` as a background shell in this session and keep it running (API on http://localhost:3000, web on http://localhost:5173).',
  codex:
    'Start the app with `npm run dev` as a long-running process (API on http://localhost:3000, web on http://localhost:5173). If you cannot keep a process running, tell me to run it in its own terminal.',
  cursor:
    'Start the app with `npm run dev` as a long-running process (API on http://localhost:3000, web on http://localhost:5173). If you cannot keep a process running, tell me to run it in its own terminal.',
  opencode:
    'Start the app with `npm run dev` as a long-running process (API on http://localhost:3000, web on http://localhost:5173). If you cannot keep a process running, tell me to run it in its own terminal.',
};

const CONNECT_STEP: Record<AgentId, string> = {
  'claude-code':
    'Connect yourself to the drive: `claude mcp add open-drive --scope user -e OPEN_DRIVE_URL=http://localhost:5173 -e OPEN_DRIVE_KEY=<the key> -- node <absolute path to ./open-drive/mcp/dist/index.js>`. Tell me to restart Claude Code so the new tools load.',
  codex:
    'Connect yourself to the drive: `codex mcp add open-drive --env OPEN_DRIVE_URL=http://localhost:5173 --env OPEN_DRIVE_KEY=<the key> -- node <absolute path to ./open-drive/mcp/dist/index.js>`. Tell me to restart Codex so the new tools load.',
  cursor:
    'Connect Cursor to the drive: add an "open-drive" entry to ~/.cursor/mcp.json under "mcpServers" with command "node", args ["<absolute path to ./open-drive/mcp/dist/index.js>"] and env OPEN_DRIVE_URL=http://localhost:5173 and OPEN_DRIVE_KEY=<the key>. Tell me to reload Cursor.',
  opencode:
    'Connect OpenCode to the drive: add an "open-drive" entry under "mcp" in ~/.config/opencode/opencode.json with type "local", command ["node", "<absolute path to ./open-drive/mcp/dist/index.js>"], environment OPEN_DRIVE_URL=http://localhost:5173 and OPEN_DRIVE_KEY=<the key>, and enabled true. Tell me to restart OpenCode.',
};

export function buildPrompt(agent: AgentId): string {
  return `Set up Open Drive on this machine, get it running, and connect yourself to it. Work step by step and verify each step. If a step fails, stop and show me the exact error instead of working around it.

Open Drive is a self-hosted file drive: upload PDFs, videos and anything else to my own Cloudflare storage, keep them private or share them with a short link, and see who opened each file.

Repository: ${REPOSITORY_URL}

1. Check prerequisites: Node 22.9 or newer (\`node --version\`), npm and git.
2. Clone the repository into ./open-drive and work inside it.
3. Install dependencies with \`npm install\`, then build the agent connector with \`npm run build -w mcp\`.
4. Create the env file with \`cp .env.example .env\`. Generate JWT_SECRET with \`openssl rand -hex 32\` and write it into .env without printing it.
5. Ask me, one at a time, for what you cannot create yourself, and write each value into .env. Never print a secret back to me and never commit .env.
   - DATABASE_URL: a Postgres connection string. A free Neon database works (https://neon.tech); keep \`?sslmode=require\`.
   - ADMIN_EMAIL and ADMIN_PASSWORD: the email and password for my account (at least 8 characters). The server creates this account on first start.
   - Cloudflare R2: walk me through it. In the Cloudflare dashboard, R2 > Create bucket. Then R2 > Manage API tokens > Create token with "Admin Read & Write". Ask me for R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET.
6. Create the database tables with \`npm run db:init\`. It must print "Schema applied".
7. Allow browser uploads to the bucket with \`npm run r2:cors\`.
8. ${RUN_STEP[agent]} Wait until \`curl http://localhost:3000/api/health\` returns {"status":"ok"} and http://localhost:5173 loads.
9. Create an agent key for yourself with \`npm run agent:key -- --name "${AGENTS.find((entry) => entry.id === agent)!.label}"\`. It prints OPEN_DRIVE_URL and OPEN_DRIVE_KEY once; do not show the key to me.
10. ${CONNECT_STEP[agent]}
11. Once the tools are loaded, call list_files and get_usage to check the connection. Before any delete, rename, new link or making a file private, always show me the question the tool returns and wait for my yes.
12. Tell me to open http://localhost:5173/app and log in. Then summarise what is set up and ask me what I want next, for example: upload a file, share something, deploy the drive to my own domain, or something else. Wait for my answer before doing more.`;
}

export function OnboardAgentButton() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [agent, setAgent] = useState<AgentId>('claude-code');
  const [path, setPath] = useState<Path>('new');
  const [copied, setCopied] = useState(false);

  const selected = AGENTS.find((entry) => entry.id === agent) ?? AGENTS[0];
  const prompt = buildPrompt(agent);

  const copy = async () => {
    await navigator.clipboard.writeText(prompt);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const openWith = (next: AgentId) => {
    setAgent(next);
    setCopied(false);
    dialog.current?.showModal();
  };

  return (
    <>
      <div className="agent-pill">
        <button type="button" className="agent-pill-label" onClick={() => openWith('claude-code')}>
          Onboard your agent<span className="agent-pill-long"> to Open Drive</span>
        </button>
        <span className="agent-pill-logos">
          {AGENTS.map((entry, index) => (
            <button
              key={entry.id}
              type="button"
              className={`agent-pill-logo agent-pill-logo-${entry.id}`}
              style={{ '--logo-index': index } as CSSProperties}
              onClick={() => openWith(entry.id)}
              aria-label={`Onboard ${entry.label}`}
              title={entry.label}
            >
              {entry.icon}
            </button>
          ))}
        </span>
      </div>

      <dialog
        ref={dialog}
        className="onboard-dialog"
        aria-labelledby="onboard-title"
        onClick={(event) => {
          if (event.target === dialog.current) {
            dialog.current.close();
          }
        }}
      >
        <div className="onboard-panel">
          <div className="onboard-header">
            <div>
              <p className="eyebrow">Onboard your agent</p>
              <h2 id="onboard-title" className="onboard-title">
                Let {selected.label} run your drive
              </h2>
            </div>
            <button
              type="button"
              className="theme-toggle"
              aria-label="Close"
              onClick={() => dialog.current?.close()}
            >
              ✕
            </button>
          </div>

          <div className="onboard-tabs" role="tablist" aria-label="Coding agent">
            {AGENTS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                role="tab"
                aria-selected={entry.id === agent}
                className={`onboard-tab ${entry.id === agent ? 'onboard-tab-active' : ''}`}
                onClick={() => {
                  setAgent(entry.id);
                  setCopied(false);
                }}
              >
                <span className="onboard-tab-icon">{entry.icon}</span>
                {entry.label}
              </button>
            ))}
          </div>

          <div className="onboard-paths" role="radiogroup" aria-label="Do you have a drive?">
            <button
              type="button"
              role="radio"
              aria-checked={path === 'new'}
              className={path === 'new' ? 'onboard-path active' : 'onboard-path'}
              onClick={() => setPath('new')}
            >
              <strong>I need a drive</strong>
              <span>{selected.label} sets one up for you and connects itself.</span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={path === 'existing'}
              className={path === 'existing' ? 'onboard-path active' : 'onboard-path'}
              onClick={() => setPath('existing')}
            >
              <strong>I already have one</strong>
              <span>Connect {selected.label} to your running drive.</span>
            </button>
          </div>

          {path === 'new' ? (
            <>
              <ol className="onboard-steps">
                <li>
                  Open a terminal in an empty folder and run <code>{selected.command}</code>.
                </li>
                <li>
                  Paste the prompt below. It sets up the drive, asks you for each key it needs,
                  connects itself, and then asks what you want next.
                </li>
              </ol>

              <div className="onboard-prompt">
                <button
                  type="button"
                  className={`button button-primary onboard-copy ${copied ? 'onboard-copied' : ''}`}
                  onClick={copy}
                >
                  {copied ? (
                    <>
                      <CheckIcon /> Copied
                    </>
                  ) : (
                    'Copy prompt'
                  )}
                </button>
                <pre>{prompt}</pre>
              </div>

              <p className="onboard-keys">
                You will need a free Neon database and a Cloudflare account. The agent asks for them
                one at a time and keeps them private on your machine.
              </p>
            </>
          ) : (
            <>
              <ol className="onboard-steps onboard-steps-large">
                <li>
                  Open your drive at <code>/app/agents</code> and sign in.
                </li>
                <li>
                  Go to <strong>Agents</strong> in the sidebar and pick {selected.label}.
                </li>
                <li>
                  Create a key, copy the setup line it gives you, and paste it into {selected.label}
                  .
                </li>
                <li>
                  Ask it something like “List my PDFs on Open Drive”. It asks you before deleting,
                  renaming or changing a link.
                </li>
              </ol>
              {import.meta.env.VITE_LANDING_ONLY === 'true' ? null : (
                <a className="button button-primary" href="/app/agents">
                  Open my drive <ArrowIcon />
                </a>
              )}
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
