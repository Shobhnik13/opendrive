'use strict';

import type {Request, Response} from 'express';

import {COOKIE_OPTIONS} from './auths.js';

import * as usersService from '../services/users.js';
import {wrap} from '../services/wrapper.js';

import {config} from '../configs/config.js';

async function getUser(req: Request, res: Response) {
  let userParams = {id: parseInt(req.params.user_id), requesterId: req._user!.id};

  let result = await usersService.getUser(userParams);

  return res.json(result);
}

async function updateUser(req: Request, res: Response) {
  if (!req.body?.current_password) {
    throw new Error('input_missing');
  }

  let userParams: Parameters<typeof usersService.updateUser>[0] = {id: parseInt(req.params.user_id), requesterId: req._user!.id, currentPassword: String(req.body.current_password)};

  req.body.new_password ? (userParams.newPassword = String(req.body.new_password)) : null;
  req.body.email ? (userParams.email = String(req.body.email)) : null;

  let {result, token} = await usersService.updateUser(userParams);

  res.cookie(config.AUTH.COOKIE_NAME, token, {...COOKIE_OPTIONS, maxAge: config.AUTH.JWT_TTL_SECONDS * 1000});

  return res.json(result);
}

export default {
  getUser: wrap(getUser),
  updateUser: wrap(updateUser),
};
