'use strict';

import jwt from 'jsonwebtoken';

import {hashPassword, verifyPassword} from './utils.js';

import * as filesModel from '../models/files.js';
import * as usersModel from '../models/users.js';
import type {UserRow} from '../models/users.js';

import {config} from '../configs/config.js';
import {getStatus} from '../configs/status.js';
import type {Envelope} from '../configs/status.js';

type TokenClaims = {sub: string; ver: number};

const DUMMY_HASH = 'scrypt$AAAAAAAAAAAAAAAAAAAAAA$' + 'A'.repeat(86);

export async function login(params: {email?: string; password?: string}): Promise<{result: Envelope; token: string}> {
  if (!params.email || !params.password) {
    throw new Error('input_missing');
  }

  let user = await usersModel.getUser({email: params.email.trim(), active: true});
  let valid = await verifyPassword(params.password, user ? user.password_hash : DUMMY_HASH);

  if (!user || !valid) {
    throw new Error('authn_fail');
  }

  let token = issueToken(user);

  let result = getStatus('success');
  result.data = {auth: {user: toPublicUser(user), token, expires_in: config.AUTH.JWT_TTL_SECONDS}};

  return {result, token};
}

export async function verifyToken(token?: string): Promise<{id: number; email: string} | null> {
  if (!token) {
    return null;
  }

  let claims: TokenClaims;

  try {
    claims = jwt.verify(token, config.AUTH.JWT_SECRET, {algorithms: ['HS256']}) as unknown as TokenClaims;
  } catch {
    return null;
  }

  let user = await usersModel.getUser({id: parseInt(claims.sub), active: true});

  if (!user || user.token_version !== claims.ver) {
    return null;
  }

  return {id: user.id, email: user.email};
}

export async function getAuth(params: {userId: number}): Promise<Envelope> {
  let user = await usersModel.getUser({id: params.userId, active: true});

  if (!user) {
    throw new Error('session_missing');
  }

  let result = getStatus('success');
  result.data = {auth: {user: toPublicUser(user)}};

  return result;
}

export async function ensureAdmin(): Promise<void> {
  if ((await usersModel.getUsersCount()) > 0) {
    return;
  }

  if (!config.AUTH.ADMIN_EMAIL || !config.AUTH.ADMIN_PASSWORD) {
    console.warn('No users yet. Set ADMIN_EMAIL and ADMIN_PASSWORD to create the first account.');
    return;
  }

  let id = await usersModel.createUser({email: config.AUTH.ADMIN_EMAIL.trim().toLowerCase(), passwordHash: await hashPassword(config.AUTH.ADMIN_PASSWORD)});
  let claimed = await filesModel.assignOrphanFiles({userId: id});

  console.log(`Created first account ${config.AUTH.ADMIN_EMAIL} and gave it ${claimed} existing files`);
}

export function issueToken(user: UserRow): string {
  return jwt.sign({ver: user.token_version}, config.AUTH.JWT_SECRET, {algorithm: 'HS256', subject: String(user.id), expiresIn: config.AUTH.JWT_TTL_SECONDS});
}

export function toPublicUser(user: UserRow) {
  return {id: user.id, email: user.email, created_at: user.created_at, updated_at: user.updated_at};
}
