'use strict';

import type {Knex} from 'knex';

import {sanitizeSqlResult} from '../services/utils.js';

import {db} from '../configs/db.js';

export type Visibility = 'private' | 'public';

export type UploadStatus = 'pending' | 'ready';

export type FileRow = {
  id: number;
  user_id: number | null;
  share_id: string;
  object_key: string;
  upload_id: string | null;
  name: string;
  mime_type: string;
  size_bytes: number;
  visibility: Visibility;
  status: UploadStatus;
  view_count: number;
  active: boolean;
  created_at: string;
  updated_at: string | null;
  deleted_at: string | null;
};

export type FileFilters = {
  id?: number;
  userId?: number;
  shareId?: string;
  active?: boolean;
  status?: UploadStatus;
  visibility?: Visibility;
};

export type FileStats = {category: string; count: number; bytes: number}[];

export async function createFile(params: {userId: number; shareId: string; objectKey: string; uploadId: string | null; name: string; mimeType: string; sizeBytes: number}): Promise<number> {
  if (!params.userId || !params.shareId || !params.objectKey || !params.name || !params.mimeType || !params.sizeBytes) {
    throw new Error('input_missing');
  }

  let _insert = {
    user_id: params.userId,
    share_id: params.shareId,
    object_key: params.objectKey,
    upload_id: params.uploadId,
    name: params.name,
    mime_type: params.mimeType,
    size_bytes: params.sizeBytes,
  };

  let result = await db.insert(_insert).into('files').returning('id');

  return result[0].id;
}

export async function getFiles(params: FileFilters = {}): Promise<FileRow[]> {
  let query = db.select('f.*').from('files as f').orderBy('f.id', 'desc');

  _filter(query, params);

  let result = await query;

  return _collate(sanitizeSqlResult(result));
}

export async function getFile(params: FileFilters): Promise<FileRow | null> {
  if (params.id === undefined && !params.shareId) {
    throw new Error('input_missing');
  }

  let query = db.select('f.*').from('files as f').limit(1);

  _filter(query, params);

  let result = await query;

  return _collate(sanitizeSqlResult(result))[0] || null;
}

export async function updateFile(params: {id: number; shareId?: string; uploadId?: string | null; name?: string; sizeBytes?: number; visibility?: Visibility; status?: UploadStatus; active?: boolean}): Promise<void> {
  if (!params.id) {
    throw new Error('input_missing');
  }

  let now = new Date().toISOString();
  let _update: Record<string, unknown> = {updated_at: now};

  params.shareId !== undefined ? (_update.share_id = params.shareId) : null;
  params.uploadId !== undefined ? (_update.upload_id = params.uploadId) : null;
  params.name !== undefined ? (_update.name = params.name) : null;
  params.sizeBytes !== undefined ? (_update.size_bytes = params.sizeBytes) : null;
  params.visibility !== undefined ? (_update.visibility = params.visibility) : null;
  params.status !== undefined ? (_update.status = params.status) : null;
  params.active !== undefined ? (_update.active = params.active) : null;
  params.active === false ? (_update.deleted_at = now) : null;

  await db('files').update(_update).where('id', params.id);
}

export async function incrementViews(params: {id: number}): Promise<void> {
  if (!params.id) {
    throw new Error('input_missing');
  }

  await db('files').where('id', params.id).increment('view_count', 1);
}

export async function getFileStats(params: {userId?: number} = {}): Promise<FileStats> {
  let result = await db
    .select(
      db.raw(`CASE
        WHEN mime_type = 'application/pdf' THEN 'pdf'
        WHEN mime_type LIKE 'video/%' THEN 'video'
        WHEN mime_type LIKE 'image/%' THEN 'image'
        WHEN mime_type LIKE 'audio/%' THEN 'audio'
        ELSE 'other' END AS category`),
      db.raw('COUNT(*)::int AS count'),
      db.raw('COALESCE(SUM(size_bytes), 0)::bigint AS bytes'),
    )
    .from('files')
    .where({active: true, status: 'ready'})
    .modify((query) => (params.userId !== undefined ? query.where('user_id', params.userId) : null))
    .groupBy('category')
    .orderBy('bytes', 'desc');

  let rows = sanitizeSqlResult(result) as unknown as {category: string; count: number; bytes: string}[];

  return rows.map((row) => ({category: row.category, count: row.count, bytes: Number(row.bytes)}));
}

export async function assignOrphanFiles(params: {userId: number}): Promise<number> {
  if (!params.userId) {
    throw new Error('input_missing');
  }

  return db('files').update({user_id: params.userId}).whereNull('user_id');
}

function _filter(query: Knex.QueryBuilder, params: FileFilters): void {
  params.id !== undefined ? query.where('f.id', params.id) : null;
  params.userId !== undefined ? query.where('f.user_id', params.userId) : null;
  params.shareId !== undefined ? query.where('f.share_id', params.shareId) : null;
  params.active !== undefined ? query.where('f.active', params.active) : null;
  params.status !== undefined ? query.where('f.status', params.status) : null;
  params.visibility !== undefined ? query.where('f.visibility', params.visibility) : null;
}

function _collate(rows: (Omit<FileRow, 'size_bytes'> & {size_bytes: string | number})[]): FileRow[] {
  return rows.map((row) => ({...row, size_bytes: Number(row.size_bytes)}));
}
