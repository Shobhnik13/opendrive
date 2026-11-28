'use strict';

import crypto from 'node:crypto';
import {promisify} from 'node:util';

const scrypt = promisify(crypto.scrypt) as (password: string, salt: Buffer, keylen: number) => Promise<Buffer>;

const BASE62 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

export function sanitizeSqlResult<T>(result: T): T {
  return JSON.parse(JSON.stringify(result));
}

export function generateShareId(length = 8): string {
  let bytes = crypto.randomBytes(length * 2);
  let id = '';

  for (let byte of bytes) {
    if (byte < 248) {
      id += BASE62[byte % 62];
    }

    if (id.length === length) {
      break;
    }
  }

  return id.length === length ? id : generateShareId(length);
}

export async function hashPassword(password: string): Promise<string> {
  let salt = crypto.randomBytes(16);
  let hash = await scrypt(password, salt, 64);

  return `scrypt$${salt.toString('base64url')}$${hash.toString('base64url')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  let [scheme, salt, hash] = stored.split('$');

  if (scheme !== 'scrypt' || !salt || !hash) {
    return false;
  }

  let expected = Buffer.from(hash, 'base64url');
  let actual = await scrypt(password, Buffer.from(salt, 'base64url'), expected.length);

  return crypto.timingSafeEqual(actual, expected);
}

export function getMonthRange(now = new Date()): {start: string; end: string} {
  let start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

  return {start: start.toISOString(), end: now.toISOString()};
}
