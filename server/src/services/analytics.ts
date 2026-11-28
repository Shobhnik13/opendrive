'use strict';

import crypto from 'node:crypto';

import * as fileEventsModel from '../models/fileEvents.js';
import * as filesModel from '../models/files.js';
import type {FileRow} from '../models/files.js';

import {config} from '../configs/config.js';
import {getStatus} from '../configs/status.js';
import type {Envelope} from '../configs/status.js';

export type VisitMeta = {userAgent: string; referrer: string; sourceTag: string; ip: string; country: string; viewerUserId: number | null};

const BOT_PATTERN = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|discord|slack|embedly|curl|wget|python-requests|headless/i;

const SOURCES: [RegExp, string][] = [
  [/(^|\.)(whatsapp\.com|wa\.me)$/, 'WhatsApp'],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, 'LinkedIn'],
  [/(^|\.)(twitter\.com|x\.com|t\.co)$/, 'X / Twitter'],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, 'Facebook'],
  [/(^|\.)instagram\.com$/, 'Instagram'],
  [/(^|\.)(t\.me|telegram\.org)$/, 'Telegram'],
  [/(^|\.)(slack\.com|slack-redir\.net)$/, 'Slack'],
  [/(^|\.)(discord\.com|discordapp\.com)$/, 'Discord'],
  [/(^|\.)reddit\.com$/, 'Reddit'],
  [/(^|\.)github\.com$/, 'GitHub'],
  [/^(mail\.google\.com|outlook\.live\.com|outlook\.office\.com|mail\.yahoo\.com)$/, 'Email'],
  [/(^|\.)google\.[a-z.]+$/, 'Google'],
  [/(^|\.)bing\.com$/, 'Bing'],
];

const SOURCE_TAGS: Record<string, string> = {
  whatsapp: 'WhatsApp',
  wa: 'WhatsApp',
  linkedin: 'LinkedIn',
  li: 'LinkedIn',
  twitter: 'X / Twitter',
  x: 'X / Twitter',
  facebook: 'Facebook',
  fb: 'Facebook',
  instagram: 'Instagram',
  ig: 'Instagram',
  telegram: 'Telegram',
  slack: 'Slack',
  discord: 'Discord',
  email: 'Email',
  mail: 'Email',
  resume: 'Resume',
  qr: 'QR code',
};

const RANGES = [7, 30, 90];

export async function recordEvent(params: {file: FileRow; event: 'view' | 'download'; meta: VisitMeta}): Promise<boolean> {
  let {file, event, meta} = params;

  if (BOT_PATTERN.test(meta.userAgent) || (meta.viewerUserId !== null && meta.viewerUserId === file.user_id)) {
    return false;
  }

  let referrerHost = _host(meta.referrer);
  let agent = _parseUserAgent(meta.userAgent);

  await fileEventsModel.createFileEvent({
    fileId: file.id,
    event,
    visitorHash: crypto.createHmac('sha256', config.AUTH.JWT_SECRET).update(`${meta.ip}|${meta.userAgent}`).digest('base64url').slice(0, 24),
    source: _source(meta.sourceTag, referrerHost),
    referrerHost,
    device: agent.device,
    browser: agent.browser,
    os: agent.os,
    country: /^[A-Z]{2}$/.test(meta.country) && meta.country !== 'XX' ? meta.country : null,
  });

  event === 'view' ? await filesModel.incrementViews({id: file.id}) : null;

  return true;
}

export async function getFileAnalytics(params: {userId: number; fileId?: number; days?: number}): Promise<Envelope> {
  if (!params.userId || !params.fileId) {
    throw new Error('input_missing');
  }

  let days = RANGES.includes(params.days || 0) ? (params.days as number) : 30;

  let file = await filesModel.getFile({id: params.fileId, userId: params.userId, active: true});

  if (!file) {
    throw new Error('file_missing');
  }

  let end = new Date();
  let startDate = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate() - (days - 1)));
  let start = startDate.toISOString();
  let endDay = end.toISOString().slice(0, 10);

  let [totals, daily, sources, devices, browsers, systems, countries, recent] = await Promise.all([
    fileEventsModel.getFileEventTotals({fileId: file.id, start}),
    fileEventsModel.getFileEventsDaily({fileId: file.id, start: start.slice(0, 10), end: endDay}),
    fileEventsModel.getFileEventBreakdown({fileId: file.id, start, column: 'source'}),
    fileEventsModel.getFileEventBreakdown({fileId: file.id, start, column: 'device'}),
    fileEventsModel.getFileEventBreakdown({fileId: file.id, start, column: 'browser'}),
    fileEventsModel.getFileEventBreakdown({fileId: file.id, start, column: 'os'}),
    fileEventsModel.getFileEventBreakdown({fileId: file.id, start, column: 'country'}),
    fileEventsModel.getFileEvents({fileId: file.id, limit: 20}),
  ]);

  let result = getStatus('success');
  result.data = {
    analytics: {
      file: {id: file.id, name: file.name, mime_type: file.mime_type, size_bytes: file.size_bytes, visibility: file.visibility, share_id: file.share_id, view_count: file.view_count, created_at: file.created_at},
      period: {days, start, end: end.toISOString()},
      totals,
      daily,
      sources,
      devices,
      browsers,
      systems,
      countries: countries.filter((row) => row.value),
      recent,
    },
  };

  return result;
}

function _host(referrer: string): string | null {
  try {
    return referrer ? new URL(referrer).hostname.replace(/^www\./, '').toLowerCase() : null;
  } catch {
    return null;
  }
}

function _source(tag: string, host: string | null): string {
  let cleanTag = tag.trim().toLowerCase();

  if (cleanTag) {
    return SOURCE_TAGS[cleanTag] || cleanTag.slice(0, 32);
  }

  if (!host) {
    return 'Direct';
  }

  let match = SOURCES.find(([pattern]) => pattern.test(host));

  return match ? match[1] : host;
}

function _parseUserAgent(ua: string): {device: string; browser: string; os: string} {
  let device = /iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(ua) ? 'Tablet' : /Mobi|iPhone|iPod|Android/i.test(ua) ? 'Mobile' : 'Desktop';

  let browser = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\/|Opera/.test(ua)
      ? 'Opera'
      : /SamsungBrowser/.test(ua)
        ? 'Samsung Internet'
        : /Firefox\/|FxiOS/.test(ua)
          ? 'Firefox'
          : /Chrome\/|CriOS/.test(ua)
            ? 'Chrome'
            : /Safari\//.test(ua)
              ? 'Safari'
              : 'Other';

  let os = /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? 'macOS' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : 'Other';

  return {device, browser, os};
}
