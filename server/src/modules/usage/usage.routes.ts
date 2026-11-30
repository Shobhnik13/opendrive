import { Router } from 'express';

import { requireAuth } from '../../middleware/auth.js';
import { getUsage } from './usage.service.js';

export const usageRouter = Router();

usageRouter.get('/', requireAuth, async (req, res) => {
  res.json({ usage: await getUsage(req.auth!.userId, req.query.refresh === '1') });
});
