'use strict';

import {sanitizeSqlResult} from '../services/utils.js';

import {db} from '../configs/db.js';

export type KeyScope = 'read' | 'full';

export type ApiKeyRow = {
  id: number;
  user_id: number;
  name: string;
  key_prefix: string;
  key_hash: string;
  scope: KeyScope;
  last_used_at: string | null;
  active: boolean;
  created_at: string;
  updated_at: string | null;
};

export async function createApiKey(params: {userId: number; name: string; keyPrefix: string; keyHash: string; scope: KeyScope}): Promise<number> {
  if (!params.userId || !params.name || !params.keyPrefix || !params.keyHash || !params.scope) {
    throw new Error('input_missing');
  }

  let _insert = {user_id: params.userId, name: params.name, key_prefix: params.keyPrefix, key_hash: params.keyHash, scope: params.scope};

  let result = await db.insert(_insert).into('api_keys').returning('id');

  return result[0].id;
}

export async function getApiKeys(params: {userId: number; active?: boolean}): Promise<ApiKeyRow[]> {
  if (!params.userId) {
    throw new Error('input_missing');
  }

  let query = db.select('k.*').from('api_keys as k').where('k.user_id', params.userId).orderBy('k.id', 'desc');

  params.active !== undefined ? query.where('k.active', params.active) : null;

  let result = await query;

  return sanitizeSqlResult(result);
}

export async function getApiKey(params: {id?: number; userId?: number; keyHash?: string; active?: boolean}): Promise<ApiKeyRow | null> {
  if (params.id === undefined && !params.keyHash) {
    throw new Error('input_missing');
  }

  let query = db.select('k.*').from('api_keys as k').limit(1);

  params.id !== undefined ? query.where('k.id', params.id) : null;
  params.userId !== undefined ? query.where('k.user_id', params.userId) : null;
  params.keyHash !== undefined ? query.where('k.key_hash', params.keyHash) : null;
  params.active !== undefined ? query.where('k.active', params.active) : null;

  let result = await query;

  return sanitizeSqlResult(result)[0] || null;
}

export async function updateApiKey(params: {id: number; name?: string; active?: boolean; lastUsedAt?: string}): Promise<void> {
  if (!params.id) {
    throw new Error('input_missing');
  }

  let now = new Date().toISOString();
  let _update: Record<string, unknown> = {};

  params.lastUsedAt !== undefined ? (_update.last_used_at = params.lastUsedAt) : (_update.updated_at = now);
  params.name !== undefined ? (_update.name = params.name) : null;
  params.active !== undefined ? (_update.active = params.active) : null;
  params.active === false ? (_update.deleted_at = now) : null;

  await db('api_keys').update(_update).where('id', params.id);
}
