import crypto from 'node:crypto';

import { sha256 } from '../../lib/crypto.js';
import { HttpError } from '../../lib/http-error.js';
import type { AuthContext } from '../../middleware/auth.js';
import { findActiveUserById } from '../auth/users.repository.js';
import {
  createKey,
  findActiveKeyByHash,
  listActiveKeys,
  revokeKey,
  touchKey,
  type ApiKeyRow,
  type KeyScope,
} from './api-keys.repository.js';

const KEY_PREFIX = 'od_live_';

// last_used_at is written at most this often, so a busy agent does not write on every call.
const TOUCH_INTERVAL_MS = 60 * 1000;

export function isAgentKey(token: string): boolean {
  return token.startsWith(KEY_PREFIX);
}

function toApiKey(key: ApiKeyRow) {
  return {
    id: key.id,
    name: key.name,
    key_prefix: key.key_prefix,
    scope: key.scope,
    last_used_at: key.last_used_at,
    created_at: key.created_at,
  };
}

export async function listApiKeys(userId: number) {
  return (await listActiveKeys(userId)).map(toApiKey);
}

/** Creates a key. The full key is only returned here, never stored. */
export async function createApiKey(userId: number, name: string, scope: KeyScope) {
  const key = `${KEY_PREFIX}${crypto.randomBytes(24).toString('base64url')}`;

  const row = await createKey({
    user_id: userId,
    name,
    scope,
    key_prefix: key.slice(0, KEY_PREFIX.length + 6),
    key_hash: sha256(key),
  });

  return { ...toApiKey(row), key };
}

export async function revokeApiKey(userId: number, id: number): Promise<void> {
  if (!(await revokeKey(userId, id))) {
    throw new HttpError(404, 'key_not_found', 'Agent key not found');
  }
}

export async function verifyAgentKey(token: string): Promise<AuthContext | null> {
  const key = await findActiveKeyByHash(sha256(token));

  if (!key) {
    return null;
  }

  const user = await findActiveUserById(key.user_id);

  if (!user) {
    return null;
  }

  if (!key.last_used_at || Date.now() - key.last_used_at.getTime() > TOUCH_INTERVAL_MS) {
    await touchKey(key.id);
  }

  return { userId: user.id, email: user.email, via: 'agent_key', scope: key.scope };
}
