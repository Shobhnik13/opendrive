'use strict';

import type {Request, Response} from 'express';

import * as apiKeysService from '../services/apiKeys.js';
import {wrap} from '../services/wrapper.js';

async function createApiKey(req: Request, res: Response) {
  if (!req.body?.name) {
    throw new Error('input_missing');
  }

  let keyParams = {userId: req._user!.id, name: String(req.body.name), scope: req.body.scope ? String(req.body.scope) : undefined};

  let result = await apiKeysService.createApiKey(keyParams);

  return res.json(result);
}

async function getApiKeys(req: Request, res: Response) {
  let keyParams = {userId: req._user!.id};

  let result = await apiKeysService.getApiKeys(keyParams);

  return res.json(result);
}

async function updateApiKey(req: Request, res: Response) {
  let body = req.body || {};
  let keyParams: Parameters<typeof apiKeysService.updateApiKey>[0] = {userId: req._user!.id, id: parseInt(req.params.api_key_id)};

  body.name !== undefined ? (keyParams.name = String(body.name)) : null;
  Object.prototype.hasOwnProperty.call(body, 'active') ? (keyParams.active = Boolean(body.active)) : null;

  let result = await apiKeysService.updateApiKey(keyParams);

  return res.json(result);
}

export default {
  createApiKey: wrap(createApiKey),
  getApiKeys: wrap(getApiKeys),
  updateApiKey: wrap(updateApiKey),
};
