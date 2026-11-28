'use strict';

import crypto from 'node:crypto';

import * as apiKeysModel from '../models/apiKeys.js';
import type {ApiKeyRow, KeyScope} from '../models/apiKeys.js';
import * as usersModel from '../models/users.js';

import {config} from '../configs/config.js';
import {getStatus} from '../configs/status.js';
import type {Envelope} from '../configs/status.js';

export const KEY_PREFIX = 'od_live_';

const SCOPES: KeyScope[] = ['read', 'full'];

const TOUCH_INTERVAL_MS = 60 * 1000;

export async function createApiKey(params: {userId: number; name?: string; scope?: string}): Promise<Envelope> {
  if (!params.userId || !params.name) {
    throw new Error('input_missing');
  }

  let name = params.name.trim();
  let scope = (params.scope || 'full') as KeyScope;

  if (!name || name.length > 60 || !SCOPES.includes(scope)) {
    throw new Error('input_invalid');
  }

  let key = `${KEY_PREFIX}${crypto.randomBytes(24).toString('base64url')}`;

  let id = await apiKeysModel.createApiKey({userId: params.userId, name, keyPrefix: key.slice(0, KEY_PREFIX.length + 6), keyHash: _hash(key), scope});

  let created = await apiKeysModel.getApiKey({id});

  if (!created) {
    throw new Error('generic_fail');
  }

  let result = getStatus('success');
  result.data = {api_key: {..._toView(created), key}};

  return result;
}

export async function getApiKeys(params: {userId: number}): Promise<Envelope> {
  if (!params.userId) {
    throw new Error('input_missing');
  }

  let keys = await apiKeysModel.getApiKeys({userId: params.userId, active: true});

  let result = getStatus('success');
  result.data = {
    api_keys: keys.map(_toView),
    connect: {package: config.MCP.PACKAGE, local_entry: config.NODE_ENV !== 'production' && config.MCP.LOCAL_ENTRY_EXISTS ? config.MCP.LOCAL_ENTRY : null},
  };

  return result;
}

export async function updateApiKey(params: {userId: number; id?: number; name?: string; active?: boolean}): Promise<Envelope> {
  if (!params.userId || !params.id) {
    throw new Error('input_missing');
  }

  if (params.name !== undefined && (!params.name.trim() || params.name.length > 60)) {
    throw new Error('input_invalid');
  }

  let key = await apiKeysModel.getApiKey({id: params.id, userId: params.userId, active: true});

  if (!key) {
    throw new Error('authr_fail');
  }

  await apiKeysModel.updateApiKey({id: key.id, name: params.name?.trim(), active: params.active});

  let updated = await apiKeysModel.getApiKey({id: key.id});

  if (!updated) {
    throw new Error('generic_fail');
  }

  let result = getStatus('success');
  result.data = {api_key: _toView(updated)};

  return result;
}

export async function verifyApiKey(token: string): Promise<{id: number; email: string; scope: KeyScope; keyId: number} | null> {
  if (!token.startsWith(KEY_PREFIX)) {
    return null;
  }

  let key = await apiKeysModel.getApiKey({keyHash: _hash(token), active: true});

  if (!key) {
    return null;
  }

  let user = await usersModel.getUser({id: key.user_id, active: true});

  if (!user) {
    return null;
  }

  if (!key.last_used_at || Date.now() - new Date(key.last_used_at).getTime() > TOUCH_INTERVAL_MS) {
    await apiKeysModel.updateApiKey({id: key.id, lastUsedAt: new Date().toISOString()});
  }

  return {id: user.id, email: user.email, scope: key.scope, keyId: key.id};
}

function _hash(key: string): string {
  return crypto.createHash('sha256').update(key).digest('hex');
}

function _toView(key: ApiKeyRow) {
  return {id: key.id, name: key.name, key_prefix: key.key_prefix, scope: key.scope, last_used_at: key.last_used_at, created_at: key.created_at};
}
