import { db } from '../../db.js';

export type FileEventType = 'view' | 'download';

export type NewFileEvent = {
  file_id: number;
  event: FileEventType;
  visitor_hash: string;
  source: string;
  referrer_host: string | null;
  device: string;
  browser: string;
  os: string;
  country: string | null;
};

export type BreakdownColumn = 'source' | 'device' | 'browser' | 'os' | 'country';

export type Totals = {
  views: number;
  downloads: number;
  unique_visitors: number;
  last_event_at: Date | null;
};

export type DailyRow = { date: string; views: number; downloads: number; unique_visitors: number };

export type BreakdownRow = { value: string | null; count: number };

export type RecentEvent = {
  id: number;
  event: FileEventType;
  source: string;
  device: string;
  browser: string;
  os: string;
  country: string | null;
  created_at: Date;
};

const events = () => db('file_events as e');

export async function insertEvent(event: NewFileEvent): Promise<void> {
  await db('file_events').insert(event);
}

export async function getTotals(fileId: number, since: Date): Promise<Totals> {
  const row = await events()
    .select(
      db.raw("COUNT(*) FILTER (WHERE e.event = 'view')::int AS views"),
      db.raw("COUNT(*) FILTER (WHERE e.event = 'download')::int AS downloads"),
      db.raw('COUNT(DISTINCT e.visitor_hash)::int AS unique_visitors'),
      db.raw('MAX(e.created_at) AS last_event_at'),
    )
    .where({ 'e.file_id': fileId, 'e.active': true })
    .andWhere('e.created_at', '>=', since)
    .first();

  return row as Totals;
}

/** One row per UTC day from `startDay` to `endDay` (YYYY-MM-DD), days without events included. */
export async function getDaily(
  fileId: number,
  startDay: string,
  endDay: string,
): Promise<DailyRow[]> {
  const result = await db.raw<{ rows: DailyRow[] }>(
    `SELECT TO_CHAR(d, 'YYYY-MM-DD') AS date,
       COUNT(e.id) FILTER (WHERE e.event = 'view')::int AS views,
       COUNT(e.id) FILTER (WHERE e.event = 'download')::int AS downloads,
       COUNT(DISTINCT e.visitor_hash)::int AS unique_visitors
     FROM GENERATE_SERIES(?::date, ?::date, INTERVAL '1 day') AS d
     LEFT JOIN file_events AS e
       ON e.file_id = ? AND e.active AND e.created_at >= d AND e.created_at < d + INTERVAL '1 day'
     GROUP BY d
     ORDER BY d`,
    [startDay, endDay, fileId],
  );

  return result.rows;
}

export async function getBreakdown(
  fileId: number,
  since: Date,
  column: BreakdownColumn,
  limit = 8,
): Promise<BreakdownRow[]> {
  const rows = await events()
    .select(`e.${column} as value`, db.raw('COUNT(*)::int AS count'))
    .where({ 'e.file_id': fileId, 'e.active': true })
    .andWhere('e.created_at', '>=', since)
    .groupBy(`e.${column}`)
    .orderBy('count', 'desc')
    .limit(limit);

  return rows as BreakdownRow[];
}

export async function getRecentEvents(fileId: number, limit = 20): Promise<RecentEvent[]> {
  const rows = await events()
    .select(
      'e.id',
      'e.event',
      'e.source',
      'e.device',
      'e.browser',
      'e.os',
      'e.country',
      'e.created_at',
    )
    .where({ 'e.file_id': fileId, 'e.active': true })
    .orderBy('e.id', 'desc')
    .limit(limit);

  return rows as RecentEvent[];
}
