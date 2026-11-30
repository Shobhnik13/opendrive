import { db } from '../../db.js';

export type KeyScope = 'read' | 'full';

export type ApiKeyRow = {
  id: number;
  user_id: number;
  name: string;
  key_prefix: string;
  key_hash: string;
  scope: KeyScope;
  last_used_at: Date | null;
  active: boolean;
  created_at: Date;
  updated_at: Date | null;
  deleted_at: Date | null;
};

const apiKeys = () => db<ApiKeyRow>('api_keys');

export function listActiveKeys(userId: number): Promise<ApiKeyRow[]> {
  return apiKeys().where({ user_id: userId, active: true }).orderBy('id', 'desc');
}

export function findActiveKeyByHash(keyHash: string): Promise<ApiKeyRow | undefined> {
  return apiKeys().where({ key_hash: keyHash, active: true }).first();
}

export async function createKey(
  key: Pick<ApiKeyRow, 'user_id' | 'name' | 'key_prefix' | 'key_hash' | 'scope'>,
): Promise<ApiKeyRow> {
  const [row] = await apiKeys().insert(key).returning('*');

  return row as ApiKeyRow;
}

/** Revokes a key. Returns false when the user has no such active key. */
export async function revokeKey(userId: number, id: number): Promise<boolean> {
  const now = new Date();
  const updated = await apiKeys()
    .where({ id, user_id: userId, active: true })
    .update({ active: false, deleted_at: now, updated_at: now });

  return updated > 0;
}

export async function touchKey(id: number): Promise<void> {
  await apiKeys().where({ id }).update({ last_used_at: new Date() });
}
