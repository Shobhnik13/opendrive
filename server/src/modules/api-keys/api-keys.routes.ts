import { Router } from 'express';
import { z } from 'zod';

import { config } from '../../config.js';
import { idParams, parse } from '../../lib/validate.js';
import { requireAuth, requireSession } from '../../middleware/auth.js';
import { createApiKey, listApiKeys, revokeApiKey } from './api-keys.service.js';

const createBody = z.object({
  name: z.string().trim().min(1).max(60),
  scope: z.enum(['read', 'full']).default('full'),
});

export const apiKeysRouter = Router();

apiKeysRouter.use(requireAuth, requireSession);

apiKeysRouter.get('/', async (req, res) => {
  res.json({
    api_keys: await listApiKeys(req.auth!.userId),
    mcp_entry: config.isProduction ? null : config.mcpEntry,
  });
});

apiKeysRouter.post('/', async (req, res) => {
  const { name, scope } = parse(createBody, req.body);

  res.status(201).json({ api_key: await createApiKey(req.auth!.userId, name, scope) });
});

apiKeysRouter.delete('/:id', async (req, res) => {
  const { id } = parse(idParams, req.params);

  await revokeApiKey(req.auth!.userId, id);
  res.status(204).end();
});
