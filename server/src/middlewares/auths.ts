'use strict';

import type {NextFunction, Request, Response} from 'express';

import * as apiKeysService from '../services/apiKeys.js';
import * as authsService from '../services/auths.js';
import {wrap} from '../services/wrapper.js';

import {config} from '../configs/config.js';

const SESSION_ONLY = /^\/api\/(users|api-keys)(\/|$)/;

const READ_METHODS = ['GET', 'HEAD'];

const URL_WHITELIST = [
  {methods: ['GET'], uri: /^\/api\/healthchecks$/},
  {methods: ['POST'], uri: /^\/api\/auths\/login$/},
  {methods: ['POST'], uri: /^\/api\/auths\/logout$/},
  {methods: ['GET', 'HEAD'], uri: /^\/api\/public\/[A-Za-z0-9]+(\/raw)?$/},
];

async function authenticate(req: Request, _res: Response, next: NextFunction) {
  let path = req.originalUrl.split('?')[0];

  let header = req.headers.authorization || '';
  let token = header.startsWith('Bearer ') ? header.slice(7) : _getCookie(req, config.AUTH.COOKIE_NAME);

  if (URL_WHITELIST.some((entry) => entry.methods.includes(req.method) && entry.uri.test(path))) {
    req._user = path.startsWith('/api/public/') && token ? ((await authsService.verifyToken(token)) ?? undefined) : undefined;

    return next();
  }

  if (token?.startsWith(apiKeysService.KEY_PREFIX)) {
    let agent = await apiKeysService.verifyApiKey(token);

    if (!agent) {
      throw new Error('session_missing');
    }

    if (SESSION_ONLY.test(path)) {
      throw new Error('key_not_allowed');
    }

    if (agent.scope === 'read' && !READ_METHODS.includes(req.method)) {
      throw new Error('key_read_only');
    }

    req._user = agent;

    return next();
  }

  let user = await authsService.verifyToken(token);

  if (!user) {
    throw new Error('session_missing');
  }

  req._user = user;

  return next();
}

function _getCookie(req: Request, name: string): string | undefined {
  let header = req.headers.cookie || '';

  for (let part of header.split(';')) {
    let [key, ...value] = part.trim().split('=');

    if (key === name) {
      return decodeURIComponent(value.join('='));
    }
  }

  return undefined;
}

export default wrap(authenticate);
