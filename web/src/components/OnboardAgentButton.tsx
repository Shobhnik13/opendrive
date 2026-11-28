import {useRef, useState} from 'react';
import type {ReactNode} from 'react';

import {CheckIcon, ClaudeIcon, CodexIcon, TerminalIcon} from './icons';

export const REPOSITORY_URL = 'https://github.com/Shobhnik13/open-drive';

type Agent = 'claude-code' | 'codex';

const AGENTS: {agent: Agent; label: string; command: string; icon: ReactNode}[] = [
  {agent: 'claude-code', label: 'Claude Code', command: 'claude', icon: <ClaudeIcon />},
  {agent: 'codex', label: 'Codex', command: 'codex', icon: <CodexIcon />},
];

const RUN_STEP: Record<Agent, string> = {
  'claude-code': 'Start the app with `npm run dev` as a background shell in this session and keep it running (API on http://localhost:3000, web on http://localhost:5173).',
  codex: 'Start the app with `npm run dev` as a long-running process (API on http://localhost:3000, web on http://localhost:5173). If you cannot keep a process running, tell me to run it in its own terminal.',
};

export function buildPrompt(agent: Agent): string {
  return `Set up Open Drive on this machine and get it running locally. Work step by step and verify each step. If a step fails, stop and show me the exact error instead of working around it.

Open Drive is a personal file drive: upload PDFs, videos and anything else to Cloudflare R2, keep them private or share them with a short public link, and watch the month's R2 free-tier usage. Node + Express + TypeScript API, React + Vite web app, Postgres for metadata.

Repository: ${REPOSITORY_URL}

1. Check prerequisites: Node 22.9 or newer (\`node --version\`), npm and git.
2. Clone the repository into ./open-drive and work inside it.
3. Install dependencies with \`npm install\`.
4. Create the env file with \`cp .env.example .env\`. Generate JWT_SECRET with \`openssl rand -hex 32\` and write it into .env without printing it.
5. Ask me, one at a time, for what you cannot create yourself, and write each value into .env. Never print a secret back to me and never commit .env.
   - DATABASE_URL: a Postgres connection string. A free Neon database works (https://neon.tech); keep \`?sslmode=require\`.
   - ADMIN_EMAIL and ADMIN_PASSWORD: ask me for the email and password of my account (at least 8 characters). The server creates this account on first start; after that I change them from Account in the app.
   - Cloudflare R2: walk me through it. In the Cloudflare dashboard, R2 > Create bucket. Then R2 > Manage API tokens > Create token with "Admin Read & Write" scoped to that bucket. Ask me for R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET.
   - CF_API_TOKEN (optional): a Cloudflare API token with Account > Account Analytics > Read, so the dashboard shows the month's R2 operations. Skip it if I say no.
6. Create the database tables with \`npm run db:init\`. It must print "Schema applied".
7. Allow browser uploads to the bucket with \`npm run r2:cors\` (it uses CORS_ORIGINS from .env).
8. ${RUN_STEP[agent]} Wait until \`curl http://localhost:3000/api/healthchecks\` returns "success" and http://localhost:5173 loads.
9. Tell me to open http://localhost:5173/app, log in with that email and password, upload a small PDF, flip it to public, and open the copied link in a private window to check that sharing works.
10. When everything works, summarise what is set up and ask me what I want next, for example: deploy it to my own domain (files.<my-domain>), change the password, restyle the landing page, or something else. Wait for my answer before doing more.`;
}

export function OnboardAgentButton({large = false}: {large?: boolean}) {
  let dialog = useRef<HTMLDialogElement>(null);
  let [agent, setAgent] = useState<Agent>('claude-code');
  let [copied, setCopied] = useState(false);

  let selected = AGENTS.find((entry) => entry.agent === agent) ?? AGENTS[0];
  let prompt = buildPrompt(agent);

  let copy = async () => {
    await navigator.clipboard.writeText(prompt);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <>
      <button type="button" className={`button button-secondary ${large ? 'button-large' : ''}`} onClick={() => dialog.current?.showModal()}>
        <TerminalIcon /> Onboard your agent
      </button>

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
              <p className="eyebrow">Run your own</p>
              <h2 id="onboard-title" className="onboard-title">
                Let your coding agent set up Open Drive
              </h2>
            </div>
            <button type="button" className="theme-toggle" aria-label="Close" onClick={() => dialog.current?.close()}>
              ✕
            </button>
          </div>

          <div className="onboard-tabs" role="tablist" aria-label="Coding agent">
            {AGENTS.map((entry) => (
              <button
                key={entry.agent}
                type="button"
                role="tab"
                aria-selected={entry.agent === agent}
                className={`onboard-tab ${entry.agent === agent ? 'onboard-tab-active' : ''}`}
                onClick={() => {
                  setAgent(entry.agent);
                  setCopied(false);
                }}
              >
                <span className="onboard-tab-icon">{entry.icon}</span>
                {entry.label}
              </button>
            ))}
          </div>

          <ol className="onboard-steps">
            <li>
              Open a terminal in an empty folder and run <code>{selected.command}</code>.
            </li>
            <li>Paste the prompt below. The agent installs everything, asks you for the keys it needs, starts the app, and then asks what you want next.</li>
          </ol>

          <div className="onboard-prompt">
            <button type="button" className={`button button-primary onboard-copy ${copied ? 'onboard-copied' : ''}`} onClick={copy}>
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
            You will need: a Postgres URL (Neon works) and a Cloudflare account with R2. The agent asks for them one at a time and keeps them in a git-ignored <code>.env</code>.
          </p>
        </div>
      </dialog>
    </>
  );
}
