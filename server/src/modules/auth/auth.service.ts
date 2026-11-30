import jwt from 'jsonwebtoken';

import { config } from '../../config.js';
import { hashPassword, verifyPassword } from '../../lib/crypto.js';
import { HttpError } from '../../lib/http-error.js';
import type { AuthContext } from '../../middleware/auth.js';
import { claimOrphanFiles } from '../files/files.repository.js';
import {
  countUsers,
  createUser,
  findActiveUserByEmail,
  findActiveUserById,
  type UserRow,
} from './users.repository.js';

type SessionClaims = { sub: string; ver: number };

// Compared against when the email is unknown, so a wrong email takes as long as a wrong password.
const DUMMY_HASH = `scrypt$AAAAAAAAAAAAAAAAAAAAAA$${'A'.repeat(86)}`;

export type PublicUser = ReturnType<typeof toPublicUser>;

export function toPublicUser(user: UserRow) {
  return {
    id: user.id,
    email: user.email,
    created_at: user.created_at,
    updated_at: user.updated_at,
  };
}

export async function login(email: string, password: string) {
  const user = await findActiveUserByEmail(email);
  const valid = await verifyPassword(password, user?.password_hash ?? DUMMY_HASH);

  if (!user || !valid) {
    throw new HttpError(401, 'invalid_credentials', 'Wrong email or password');
  }

  const token = jwt.sign({ ver: user.token_version }, config.auth.jwtSecret, {
    algorithm: 'HS256',
    subject: String(user.id),
    expiresIn: config.auth.sessionTtlSeconds,
  });

  return { user: toPublicUser(user), token, expires_in: config.auth.sessionTtlSeconds };
}

export async function verifySession(token: string): Promise<AuthContext | null> {
  let claims: SessionClaims;

  try {
    claims = jwt.verify(token, config.auth.jwtSecret, {
      algorithms: ['HS256'],
    }) as unknown as SessionClaims;
  } catch {
    return null;
  }

  const user = await findActiveUserById(Number(claims.sub));

  if (!user || user.token_version !== claims.ver) {
    return null;
  }

  return { userId: user.id, email: user.email, via: 'session', scope: 'full' };
}

export async function getCurrentUser(userId: number): Promise<PublicUser> {
  const user = await findActiveUserById(userId);

  if (!user) {
    throw new HttpError(401, 'unauthorized', 'Please log in');
  }

  return toPublicUser(user);
}

/** Creates the first account from ADMIN_EMAIL and ADMIN_PASSWORD when there is none yet. */
export async function ensureFirstAccount(): Promise<void> {
  if ((await countUsers()) > 0) {
    return;
  }

  const { adminEmail, adminPassword } = config.auth;

  if (!adminEmail || !adminPassword) {
    console.warn('No users yet. Set ADMIN_EMAIL and ADMIN_PASSWORD to create the first account.');
    return;
  }

  const user = await createUser(adminEmail, await hashPassword(adminPassword));
  const claimed = await claimOrphanFiles(user.id);

  console.log(`Created first account ${adminEmail} and gave it ${claimed} existing files`);
}
