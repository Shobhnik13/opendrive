'use strict';

import {sanitizeSqlResult} from '../services/utils.js';

import {db} from '../configs/db.js';

export type FileEventInput = {
  fileId: number;
  event: 'view' | 'download';
  visitorHash: string;
  source: string;
  referrerHost: string | null;
  device: string;
  browser: string;
  os: string;
  country: string | null;
};

const BREAKDOWN_COLUMNS = new Set(['source', 'device', 'browser', 'os', 'country']);

export async function createFileEvent(params: FileEventInput): Promise<number> {
  if (!params.fileId || !params.event || !params.visitorHash) {
    throw new Error('input_missing');
  }

  let _insert = {
    file_id: params.fileId,
    event: params.event,
    visitor_hash: params.visitorHash,
    source: params.source,
    referrer_host: params.referrerHost,
    device: params.device,
    browser: params.browser,
    os: params.os,
    country: params.country,
  };

  let result = await db.insert(_insert).into('file_events').returning('id');

  return result[0].id;
}

export async function getFileEventTotals(params: {fileId: number; start: string}): Promise<{views: number; downloads: number; unique_visitors: number; last_event_at: string | null}> {
  if (!params.fileId || !params.start) {
    throw new Error('input_missing');
  }

  let result = await db('file_events as e')
    .select(
      db.raw("COUNT(*) FILTER (WHERE e.event = 'view')::int AS views"),
      db.raw("COUNT(*) FILTER (WHERE e.event = 'download')::int AS downloads"),
      db.raw('COUNT(DISTINCT e.visitor_hash)::int AS unique_visitors'),
      db.raw('MAX(e.created_at) AS last_event_at'),
    )
    .where({'e.file_id': params.fileId, 'e.active': true})
    .andWhere('e.created_at', '>=', params.start);

  return sanitizeSqlResult(result)[0];
}

export async function getFileEventsDaily(params: {fileId: number; start: string; end: string}): Promise<{date: string; views: number; downloads: number; unique_visitors: number}[]> {
  if (!params.fileId || !params.start || !params.end) {
    throw new Error('input_missing');
  }

  let result = await db.raw(
    `SELECT TO_CHAR(d, 'YYYY-MM-DD') AS date,
       COUNT(e.id) FILTER (WHERE e.event = 'view')::int AS views,
       COUNT(e.id) FILTER (WHERE e.event = 'download')::int AS downloads,
       COUNT(DISTINCT e.visitor_hash)::int AS unique_visitors
     FROM GENERATE_SERIES(?::date, ?::date, INTERVAL '1 day') AS d
     LEFT JOIN file_events AS e ON e.file_id = ? AND e.active AND e.created_at >= d AND e.created_at < d + INTERVAL '1 day'
     GROUP BY d
     ORDER BY d`,
    [params.start, params.end, params.fileId],
  );

  return sanitizeSqlResult(result.rows);
}

export async function getFileEventBreakdown(params: {fileId: number; start: string; column: string; limit?: number}): Promise<{value: string | null; count: number}[]> {
  if (!params.fileId || !params.start || !BREAKDOWN_COLUMNS.has(params.column)) {
    throw new Error('input_missing');
  }

  let result = await db('file_events as e')
    .select(`e.${params.column} as value`, db.raw('COUNT(*)::int AS count'))
    .where({'e.file_id': params.fileId, 'e.active': true})
    .andWhere('e.created_at', '>=', params.start)
    .groupBy(`e.${params.column}`)
    .orderBy('count', 'desc')
    .limit(params.limit || 8);

  return sanitizeSqlResult(result);
}

export async function getFileEvents(params: {fileId: number; limit?: number}): Promise<{id: number; event: string; source: string; device: string; browser: string; os: string; country: string | null; created_at: string}[]> {
  if (!params.fileId) {
    throw new Error('input_missing');
  }

  let result = await db('file_events as e')
    .select('e.id', 'e.event', 'e.source', 'e.device', 'e.browser', 'e.os', 'e.country', 'e.created_at')
    .where({'e.file_id': params.fileId, 'e.active': true})
    .orderBy('e.id', 'desc')
    .limit(params.limit || 20);

  return sanitizeSqlResult(result);
}
