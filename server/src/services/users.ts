'use strict';

import {issueToken, toPublicUser} from './auths.js';
import {hashPassword, verifyPassword} from './utils.js';

import * as usersModel from '../models/users.js';

import {config} from '../configs/config.js';
import {getStatus} from '../configs/status.js';
import type {Envelope} from '../configs/status.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function getUser(params: {id?: number; requesterId: number}): Promise<Envelope> {
  if (!params.id) {
    throw new Error('input_missing');
  }

  if (params.id !== params.requesterId) {
    throw new Error('authr_fail');
  }

  let user = await usersModel.getUser({id: params.id, active: true});

  if (!user) {
    throw new Error('authr_fail');
  }

  let result = getStatus('success');
  result.data = {user: toPublicUser(user)};

  return result;
}

export async function updateUser(params: {id?: number; requesterId: number; currentPassword?: string; newPassword?: string; email?: string}): Promise<{result: Envelope; token: string}> {
  if (!params.id || !params.currentPassword || (!params.newPassword && !params.email)) {
    throw new Error('input_missing');
  }

  if (params.id !== params.requesterId) {
    throw new Error('authr_fail');
  }

  if (params.newPassword !== undefined && params.newPassword.length < config.AUTH.MIN_PASSWORD_LENGTH) {
    throw new Error('password_weak');
  }

  let email = params.email?.trim().toLowerCase();

  if (email !== undefined && !EMAIL_PATTERN.test(email)) {
    throw new Error('email_invalid');
  }

  let user = await usersModel.getUser({id: params.id, active: true});

  if (!user) {
    throw new Error('authr_fail');
  }

  if (!(await verifyPassword(params.currentPassword, user.password_hash))) {
    throw new Error('password_mismatch');
  }

  if (email && email !== user.email) {
    let existing = await usersModel.getUser({email});

    if (existing && existing.id !== user.id) {
      throw new Error('email_duplicate');
    }
  }

  let updateParams: Parameters<typeof usersModel.updateUser>[0] = {id: user.id};

  email && email !== user.email ? (updateParams.email = email) : null;

  if (params.newPassword) {
    updateParams.passwordHash = await hashPassword(params.newPassword);
    updateParams.tokenVersion = user.token_version + 1;
  }

  await usersModel.updateUser(updateParams);

  let updated = await usersModel.getUser({id: user.id});

  if (!updated) {
    throw new Error('generic_fail');
  }

  let result = getStatus('success');
  result.data = {user: toPublicUser(updated)};

  return {result, token: issueToken(updated)};
}
