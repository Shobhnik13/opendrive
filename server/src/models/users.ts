'use strict';

import {sanitizeSqlResult} from '../services/utils.js';

import {db} from '../configs/db.js';

export type UserRow = {
  id: number;
  email: string;
  password_hash: string;
  token_version: number;
  active: boolean;
  created_at: string;
  updated_at: string | null;
};

export async function createUser(params: {email: string; passwordHash: string}): Promise<number> {
  if (!params.email || !params.passwordHash) {
    throw new Error('input_missing');
  }

  let _insert = {email: params.email, password_hash: params.passwordHash};

  let result = await db.insert(_insert).into('users').returning('id');

  return result[0].id;
}

export async function getUsersCount(): Promise<number> {
  let result = await db('users').count<{count: string}[]>('id as count');

  return Number(result[0].count);
}

export async function getUser(params: {id?: number; email?: string; active?: boolean}): Promise<UserRow | null> {
  if (params.id === undefined && !params.email) {
    throw new Error('input_missing');
  }

  let query = db.select('u.*').from('users as u').limit(1);

  params.id !== undefined ? query.where('u.id', params.id) : null;
  params.email !== undefined ? query.whereRaw('LOWER(u.email) = LOWER(?)', [params.email]) : null;
  params.active !== undefined ? query.where('u.active', params.active) : null;

  let result = await query;

  return sanitizeSqlResult(result)[0] || null;
}

export async function updateUser(params: {id: number; email?: string; passwordHash?: string; tokenVersion?: number}): Promise<void> {
  if (!params.id) {
    throw new Error('input_missing');
  }

  let _update: Record<string, unknown> = {updated_at: new Date().toISOString()};

  params.email !== undefined ? (_update.email = params.email) : null;
  params.passwordHash !== undefined ? (_update.password_hash = params.passwordHash) : null;
  params.tokenVersion !== undefined ? (_update.token_version = params.tokenVersion) : null;

  await db('users').update(_update).where('id', params.id);
}
