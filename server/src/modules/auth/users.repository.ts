import { db } from '../../db.js';

export type UserRow = {
  id: number;
  email: string;
  password_hash: string;
  token_version: number;
  active: boolean;
  created_at: Date;
  updated_at: Date | null;
  deleted_at: Date | null;
};

const users = () => db<UserRow>('users');

export function findActiveUserById(id: number): Promise<UserRow | undefined> {
  return users().where({ id, active: true }).first();
}

export function findActiveUserByEmail(email: string): Promise<UserRow | undefined> {
  return users()
    .where({ active: true })
    .whereRaw('LOWER(email) = LOWER(?)', [email.trim()])
    .first();
}

export async function countUsers(): Promise<number> {
  const [row] = await users().count<{ count: string }[]>('id as count');

  return Number(row.count);
}

export async function createUser(email: string, passwordHash: string): Promise<UserRow> {
  const [row] = await users().insert({ email, password_hash: passwordHash }).returning('*');

  return row as UserRow;
}
