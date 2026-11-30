import crypto from 'node:crypto';

import { config } from '../../config.js';
import { fileNotFound } from '../../lib/http-error.js';
import { findUserFile, incrementViewCount, type FileRow } from '../files/files.repository.js';
import {
  getBreakdown,
  getDaily,
  getRecentEvents,
  getTotals,
  insertEvent,
  type FileEventType,
} from './analytics.repository.js';
import { isBot, parseUserAgent, referrerHost, visitSource } from './visitor.js';

export type Visit = {
  userAgent: string;
  referrer: string;
  /** The `?s=` tag on a share link, e.g. "linkedin". */
  sourceTag: string;
  ip: string;
  country: string;
  /** Set when the visitor is signed in, so owners do not count their own views. */
  viewerUserId: number | null;
};

export const ANALYTICS_RANGES = [7, 30, 90] as const;

export type AnalyticsRange = (typeof ANALYTICS_RANGES)[number];

/** Stores one view or download. Bots and the file's owner are skipped. */
export async function recordVisit(
  file: FileRow,
  event: FileEventType,
  visit: Visit,
): Promise<void> {
  const isOwner = visit.viewerUserId !== null && visit.viewerUserId === file.user_id;

  if (isBot(visit.userAgent) || isOwner) {
    return;
  }

  const host = referrerHost(visit.referrer);

  await insertEvent({
    file_id: file.id,
    event,
    visitor_hash: visitorHash(visit),
    source: visitSource(visit.sourceTag, host),
    referrer_host: host,
    ...parseUserAgent(visit.userAgent),
    country: /^[A-Z]{2}$/.test(visit.country) && visit.country !== 'XX' ? visit.country : null,
  });

  if (event === 'view') {
    await incrementViewCount(file.id);
  }
}

export async function getFileAnalytics(userId: number, fileId: number, days: AnalyticsRange) {
  const file = await findUserFile(userId, fileId);

  if (!file) {
    throw fileNotFound();
  }

  const end = new Date();
  const start = new Date(
    Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate() - (days - 1)),
  );

  const [totals, daily, sources, devices, browsers, systems, countries, recent] = await Promise.all(
    [
      getTotals(file.id, start),
      getDaily(file.id, isoDay(start), isoDay(end)),
      getBreakdown(file.id, start, 'source'),
      getBreakdown(file.id, start, 'device'),
      getBreakdown(file.id, start, 'browser'),
      getBreakdown(file.id, start, 'os'),
      getBreakdown(file.id, start, 'country'),
      getRecentEvents(file.id),
    ],
  );

  return {
    file: {
      id: file.id,
      name: file.name,
      mime_type: file.mime_type,
      size_bytes: file.size_bytes,
      visibility: file.visibility,
      share_id: file.share_id,
      view_count: file.view_count,
      created_at: file.created_at,
    },
    period: { days, start, end },
    totals,
    daily,
    sources,
    devices,
    browsers,
    systems,
    countries: countries.filter((row) => row.value),
    recent,
  };
}

/** A stable, anonymous id per visitor: the raw IP is never stored. */
function visitorHash(visit: Visit): string {
  return crypto
    .createHmac('sha256', config.auth.jwtSecret)
    .update(`${visit.ip}|${visit.userAgent}`)
    .digest('base64url')
    .slice(0, 24);
}

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}
