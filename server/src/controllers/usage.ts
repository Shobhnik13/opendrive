'use strict';

import type {Request, Response} from 'express';

import * as usageService from '../services/usage.js';
import {wrap} from '../services/wrapper.js';

async function getUsage(req: Request, res: Response) {
  let usageParams = {userId: req._user!.id, refresh: req.query.refresh === '1'};

  let result = await usageService.getUsage(usageParams);

  return res.json(result);
}

export default {
  getUsage: wrap(getUsage),
};
