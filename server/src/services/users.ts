'use strict';

import {toPublicUser} from './auths.js';

import * as usersModel from '../models/users.js';

import {getStatus} from '../configs/status.js';
import type {Envelope} from '../configs/status.js';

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
