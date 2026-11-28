'use strict';

import type {Request, Response} from 'express';

import * as authsService from '../services/auths.js';
import {wrap} from '../services/wrapper.js';

import {config} from '../configs/config.js';
import {getStatus} from '../configs/status.js';

export const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: config.NODE_ENV === 'production',
  path: '/',
};

async function login(req: Request, res: Response) {
  if (!req.body?.email || !req.body?.password) {
    throw new Error('input_missing');
  }

  let authParams = {email: String(req.body.email), password: String(req.body.password)};

  let {result, token} = await authsService.login(authParams);

  res.cookie(config.AUTH.COOKIE_NAME, token, {...COOKIE_OPTIONS, maxAge: config.AUTH.JWT_TTL_SECONDS * 1000});

  return res.json(result);
}

async function getAuth(req: Request, res: Response) {
  let authParams = {userId: req._user!.id};

  let result = await authsService.getAuth(authParams);

  return res.json(result);
}

async function logout(_req: Request, res: Response) {
  res.clearCookie(config.AUTH.COOKIE_NAME, COOKIE_OPTIONS);

  return res.json(getStatus('success'));
}

export default {
  login: wrap(login),
  getAuth: wrap(getAuth),
  logout: wrap(logout),
};
