#!/usr/bin/env node
import {randomBytes} from 'node:crypto';

import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js';
import {z} from 'zod';

import {DriveClient} from './client.js';
import type {DriveFile} from './client.js';
import {uploadFromUrl, uploadLocalFile} from './upload.js';

const baseUrl = (process.env.OPEN_DRIVE_URL || '').replace(/\/+$/, '');
const key = process.env.OPEN_DRIVE_KEY || '';

if (!baseUrl || !key) {
  console.error('open-drive-mcp needs OPEN_DRIVE_URL (your drive, e.g. https://files.example.com) and OPEN_DRIVE_KEY (an agent key from the Agents page).');
  process.exit(1);
}

const client = new DriveClient(baseUrl, key);

const server = new McpServer({name: 'open-drive', version: '0.1.0'});

const KINDS = ['pdf', 'video', 'image', 'audio', 'other'] as const;

type Kind = (typeof KINDS)[number];

function kindOf(mimeType: string): Kind {
  if (mimeType === 'application/pdf') {
    return 'pdf';
  }

  let prefix = mimeType.split('/')[0];

  return prefix === 'video' || prefix === 'image' || prefix === 'audio' ? prefix : 'other';
}

function describe(file: DriveFile) {
  return {
    id: file.id,
    name: file.name,
    type: kindOf(file.mime_type),
    size: formatBytes(file.size_bytes),
    visibility: file.visibility,
    share_link: file.visibility === 'public' ? client.shareLink(file.share_id) : null,
    views: file.view_count,
    uploaded_at: file.created_at,
    ...(file.status === 'pending' ? {status: 'upload incomplete'} : {}),
  };
}

function formatBytes(bytes: number): string {
  let units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = 0;

  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }

  return `${value.toFixed(unit === 0 ? 0 : 1)} ${units[unit]}`;
}

function reply(data: unknown) {
  return {content: [{type: 'text' as const, text: typeof data === 'string' ? data : JSON.stringify(data, null, 2)}]};
}

function tool<T>(handler: (args: T) => Promise<unknown>) {
  return async (args: T) => {
    try {
      return reply(await handler(args));
    } catch (err) {
      return {isError: true, content: [{type: 'text' as const, text: (err as Error).message}]};
    }
  };
}

async function findFile(fileId: number): Promise<DriveFile> {
  return (await client.request<{file: DriveFile}>('GET', `/files/${fileId}`)).file;
}

async function updateFile(fileId: number, body: Record<string, unknown>): Promise<DriveFile> {
  return (await client.request<{file: DriveFile}>('PUT', `/files/${fileId}`, body)).file;
}

const fileId = z.number().int().positive().describe('The file id, from list_files');

const CONFIRM_NOTE = 'Needs the user to confirm: the first call returns a question and a confirmation_token. Show the question to the user, and only if they say yes, call again with that token. Never confirm on their behalf.';

const confirmationToken = z.string().optional().describe('Only set this after the user has said yes to the question from the previous call');

const CONFIRM_TTL_MS = 5 * 60 * 1000;

const pending = new Map<string, {action: string; expiresAt: number}>();

async function confirm(params: {tool: string; file: DriveFile; detail?: string; token?: string; question: string}): Promise<{go: true} | {go: false; reply: unknown}> {
  let action = `${params.tool}:${params.file.id}:${params.detail ?? ''}`;

  if (params.token) {
    let entry = pending.get(params.token);
    pending.delete(params.token);

    if (entry && entry.action === action && entry.expiresAt > Date.now()) {
      return {go: true};
    }

    return {go: false, reply: {status: 'not_done', reason: 'That confirmation token is wrong, used or expired. Call again without a token to get a new question for the user.'}};
  }

  if (server.server.getClientCapabilities()?.elicitation) {
    let answer = await server.server
      .elicitInput({
        message: params.question,
        requestedSchema: {type: 'object', properties: {confirm: {type: 'boolean', title: 'Yes, go ahead'}}, required: ['confirm']},
      })
      .catch(() => null);

    if (answer) {
      return answer.action === 'accept' && answer.content?.confirm === true ? {go: true} : {go: false, reply: {status: 'cancelled', reason: 'The user did not confirm, so nothing was changed.'}};
    }
  }

  let token = randomBytes(6).toString('base64url');

  pending.set(token, {action, expiresAt: Date.now() + CONFIRM_TTL_MS});

  return {
    go: false,
    reply: {
      status: 'needs_confirmation',
      question: params.question,
      confirmation_token: token,
      next_step: `Ask the user exactly this question and wait for their answer. Only if they say yes, call ${params.tool} again with the same arguments and confirmation_token "${token}". It expires in 5 minutes.`,
    },
  };
}

server.registerTool(
  'list_files',
  {
    title: 'List files',
    description: 'List files in the drive, newest first. Filter by name, type or visibility.',
    inputSchema: {
      query: z.string().optional().describe('Part of the file name to look for, case-insensitive'),
      type: z.enum(KINDS).optional().describe('Only files of this type'),
      visibility: z.enum(['private', 'public']).optional().describe('Only private or only public files'),
      limit: z.number().int().min(1).max(500).optional().describe('Maximum number of files to return, default 50'),
    },
    annotations: {readOnlyHint: true},
  },
  tool(async ({query, type, visibility, limit}: {query?: string; type?: Kind; visibility?: 'private' | 'public'; limit?: number}) => {
    let {files} = await client.request<{files: DriveFile[]}>('GET', `/files${visibility ? `?visibility=${visibility}` : ''}`);
    let needle = query?.trim().toLowerCase();
    let matches = files.filter((file) => (!type || kindOf(file.mime_type) === type) && (!needle || file.name.toLowerCase().includes(needle)));

    return {total: matches.length, files: matches.slice(0, limit || 50).map(describe)};
  }),
);

server.registerTool(
  'get_file',
  {
    title: 'Get file',
    description: 'Details of one file, with links to open and download it that work for 6 hours.',
    inputSchema: {file_id: fileId},
    annotations: {readOnlyHint: true},
  },
  tool(async ({file_id}: {file_id: number}) => {
    let file = await findFile(file_id);

    return {...describe(file), open_url: file.view_url, download_url: file.download_url};
  }),
);

server.registerTool(
  'upload_file',
  {
    title: 'Upload file',
    description: 'Upload a file from this computer (path) or from the web (url). It starts private unless make_public is true.',
    inputSchema: {
      path: z.string().optional().describe('Path to a file on this computer, e.g. ~/Downloads/resume.pdf'),
      url: z.string().url().optional().describe('A public URL to download and store instead of a local path'),
      name: z.string().max(255).optional().describe('Name to store it under. Defaults to the original file name'),
      make_public: z.boolean().optional().describe('Share it right away and return the link'),
    },
  },
  tool(async ({path, url, name, make_public}: {path?: string; url?: string; name?: string; make_public?: boolean}) => {
    if (!path === !url) {
      throw new Error('Give either path or url, not both');
    }

    let file = path ? await uploadLocalFile(client, path, name) : await uploadFromUrl(client, url!, name);

    file = make_public ? await updateFile(file.id, {visibility: 'public'}) : file;

    return {uploaded: describe(file)};
  }),
);

server.registerTool(
  'rename_file',
  {
    title: 'Rename file',
    description: `Change the name a file is shown and downloaded with. The share link stays the same. ${CONFIRM_NOTE}`,
    inputSchema: {file_id: fileId, name: z.string().min(1).max(255).describe('The new name, usually with its extension'), confirmation_token: confirmationToken},
    annotations: {destructiveHint: true},
  },
  tool(async ({file_id, name, confirmation_token}: {file_id: number; name: string; confirmation_token?: string}) => {
    let file = await findFile(file_id);
    let gate = await confirm({tool: 'rename_file', file, detail: name, token: confirmation_token, question: `Rename "${file.name}" to "${name}"?`});

    return gate.go ? {renamed: describe(await updateFile(file_id, {name}))} : gate.reply;
  }),
);

server.registerTool(
  'share_file',
  {
    title: 'Share file',
    description: 'Make a file public and return its share link. Anyone with the link can open and download it.',
    inputSchema: {file_id: fileId},
    annotations: {idempotentHint: true},
  },
  tool(async ({file_id}: {file_id: number}) => {
    let file = await updateFile(file_id, {visibility: 'public'});

    return {shared: describe(file), link: client.shareLink(file.share_id)};
  }),
);

server.registerTool(
  'unshare_file',
  {
    title: 'Make file private',
    description: `Make a file private again. Its share link stops working until it is shared again. ${CONFIRM_NOTE}`,
    inputSchema: {file_id: fileId, confirmation_token: confirmationToken},
    annotations: {destructiveHint: true},
  },
  tool(async ({file_id, confirmation_token}: {file_id: number; confirmation_token?: string}) => {
    let file = await findFile(file_id);
    let gate = await confirm({tool: 'unshare_file', file, token: confirmation_token, question: `Make "${file.name}" private? Its share link stops working for everyone.`});

    return gate.go ? {private: describe(await updateFile(file_id, {visibility: 'private'}))} : gate.reply;
  }),
);

server.registerTool(
  'new_share_link',
  {
    title: 'New share link',
    description: `Give a public file a new share link. The old link stops working at once. ${CONFIRM_NOTE}`,
    inputSchema: {file_id: fileId, confirmation_token: confirmationToken},
    annotations: {destructiveHint: true},
  },
  tool(async ({file_id, confirmation_token}: {file_id: number; confirmation_token?: string}) => {
    let file = await findFile(file_id);
    let gate = await confirm({tool: 'new_share_link', file, token: confirmation_token, question: `Make a new link for "${file.name}"? The old link stops working at once.`});

    if (!gate.go) {
      return gate.reply;
    }

    let updated = await updateFile(file_id, {rotate_share_id: true});

    return {file: describe(updated), new_link: client.shareLink(updated.share_id)};
  }),
);

server.registerTool(
  'delete_file',
  {
    title: 'Delete file',
    description: `Delete a file for good. It is removed from storage and its share link stops working. This cannot be undone. ${CONFIRM_NOTE}`,
    inputSchema: {file_id: fileId, confirmation_token: confirmationToken},
    annotations: {destructiveHint: true},
  },
  tool(async ({file_id, confirmation_token}: {file_id: number; confirmation_token?: string}) => {
    let file = await findFile(file_id);
    let gate = await confirm({tool: 'delete_file', file, token: confirmation_token, question: `Delete "${file.name}" (${formatBytes(file.size_bytes)}) for good? This cannot be undone.`});

    if (!gate.go) {
      return gate.reply;
    }

    await updateFile(file_id, {active: 0});

    return `Deleted ${file.name}.`;
  }),
);

server.registerTool(
  'get_file_analytics',
  {
    title: 'File analytics',
    description: 'Views, unique visitors, downloads, sources, devices, countries and recent activity for one file.',
    inputSchema: {
      file_id: fileId,
      days: z
        .union([z.literal(7), z.literal(30), z.literal(90)])
        .optional()
        .describe('Time range in days, default 30'),
    },
    annotations: {readOnlyHint: true},
  },
  tool(async ({file_id, days}: {file_id: number; days?: number}) => {
    type Count = {value: string | null; count: number};
    let {analytics} = await client.request<{
      analytics: {
        file: DriveFile;
        period: {days: number};
        totals: {views: number; downloads: number; unique_visitors: number; last_event_at: string | null};
        daily: {date: string; views: number; downloads: number; unique_visitors: number}[];
        sources: Count[];
        devices: Count[];
        browsers: Count[];
        systems: Count[];
        countries: Count[];
        recent: {event: string; source: string; device: string; browser: string; country: string | null; created_at: string}[];
      };
    }>('GET', `/files/${file_id}/analytics?days=${days || 30}`);
    let counts = (rows: Count[]) => Object.fromEntries(rows.map((row) => [row.value || 'Unknown', row.count]));

    return {
      file: analytics.file.name,
      period_days: analytics.period.days,
      totals: {...analytics.totals, all_time_views: analytics.file.view_count},
      days_with_activity: analytics.daily.filter((day) => day.views || day.downloads),
      sources: counts(analytics.sources),
      devices: counts(analytics.devices),
      browsers: counts(analytics.browsers),
      operating_systems: counts(analytics.systems),
      countries: counts(analytics.countries),
      recent: analytics.recent.slice(0, 10),
    };
  }),
);

server.registerTool(
  'get_usage',
  {
    title: 'Storage usage',
    description: "This month's storage, uploads and views against the free plan, and files by type.",
    inputSchema: {},
    annotations: {readOnlyHint: true},
  },
  tool(async () => {
    let {usage} = await client.request<{
      usage: {
        storage: {bytes: number};
        limits: {storage_bytes: number; class_a_ops: number; class_b_ops: number};
        operations: {class_a: number; class_b: number} | null;
        files: {count: number; by_type: {category: string; count: number; bytes: number}[]};
        estimated_cost_usd: number;
      };
    }>('GET', '/usage?refresh=1');

    return {
      storage: `${formatBytes(usage.storage.bytes)} of ${formatBytes(usage.limits.storage_bytes)} free`,
      uploads_this_month: usage.operations ? `${usage.operations.class_a} of ${usage.limits.class_a_ops} free` : 'not tracked',
      views_this_month: usage.operations ? `${usage.operations.class_b} of ${usage.limits.class_b_ops} free` : 'not tracked',
      files: usage.files.count,
      by_type: usage.files.by_type.map((row) => ({type: row.category, files: row.count, size: formatBytes(row.bytes)})),
      estimated_bill_usd: usage.estimated_cost_usd,
    };
  }),
);

await server.connect(new StdioServerTransport());
