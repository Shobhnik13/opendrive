import type { ReactNode } from 'react';

import { ClaudeIcon, CodexIcon, CursorIcon, OpenCodeIcon } from '../components/icons';

export type AgentId = 'claude-code' | 'codex' | 'cursor' | 'opencode';

export type AgentInfo = {
  id: AgentId;
  label: string;
  command: string;
  icon: ReactNode;
  where: string;
};

export const AGENTS: AgentInfo[] = [
  {
    id: 'claude-code',
    label: 'Claude Code',
    command: 'claude',
    icon: <ClaudeIcon />,
    where: 'Run this in your terminal, then restart Claude Code.',
  },
  {
    id: 'codex',
    label: 'Codex',
    command: 'codex',
    icon: <CodexIcon />,
    where: 'Run this in your terminal, then restart Codex.',
  },
  {
    id: 'cursor',
    label: 'Cursor',
    command: 'cursor-agent',
    icon: <CursorIcon />,
    where: 'Add this to ~/.cursor/mcp.json, then reload Cursor.',
  },
  {
    id: 'opencode',
    label: 'OpenCode',
    command: 'opencode',
    icon: <OpenCodeIcon />,
    where:
      'Add this to opencode.json in your project or ~/.config/opencode/, then restart OpenCode.',
  },
];

/** Shown when the server does not know where the MCP connector is built on this machine. */
export const MCP_ENTRY_PLACEHOLDER = '/path/to/open-drive/mcp/dist/index.js';

/** The line or config block that registers the Open Drive MCP server with an agent. */
export function connectSnippet(
  agent: AgentId,
  params: { url: string; key: string; mcpEntry: string | null },
): string {
  const runner = ['node', params.mcpEntry ?? MCP_ENTRY_PLACEHOLDER];
  const env = { OPEN_DRIVE_URL: params.url, OPEN_DRIVE_KEY: params.key };

  if (agent === 'claude-code') {
    return `claude mcp add open-drive --scope user -e OPEN_DRIVE_URL=${env.OPEN_DRIVE_URL} -e OPEN_DRIVE_KEY=${env.OPEN_DRIVE_KEY} -- ${runner.join(' ')}`;
  }

  if (agent === 'codex') {
    return `codex mcp add open-drive --env OPEN_DRIVE_URL=${env.OPEN_DRIVE_URL} --env OPEN_DRIVE_KEY=${env.OPEN_DRIVE_KEY} -- ${runner.join(' ')}`;
  }

  if (agent === 'cursor') {
    return JSON.stringify(
      { mcpServers: { 'open-drive': { command: runner[0], args: runner.slice(1), env } } },
      null,
      2,
    );
  }

  return JSON.stringify(
    {
      $schema: 'https://opencode.ai/config.json',
      mcp: { 'open-drive': { type: 'local', command: runner, environment: env, enabled: true } },
    },
    null,
    2,
  );
}

export const TRY_PROMPTS = [
  'List my PDFs on Open Drive',
  'Upload ~/Downloads/resume.pdf to Open Drive and give me a share link',
  'Which of my Open Drive files got the most views this month?',
  'How much free storage is left on Open Drive?',
];
