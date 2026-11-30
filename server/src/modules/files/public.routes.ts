import { Router, type Request } from 'express';
import { z } from 'zod';

import { parse } from '../../lib/validate.js';
import { optionalAuth } from '../../middleware/auth.js';
import type { Visit } from '../analytics/analytics.service.js';
import { getPublicFileUrl, viewPublicFile } from './files.service.js';

const shareParams = z.object({ shareId: z.string().regex(/^[A-Za-z0-9]+$/) });

/** Share links. No sign-in needed; a signed-in owner's own visits are not counted. */
export const publicRouter = Router();

publicRouter.use(optionalAuth);

publicRouter.get('/:shareId', async (req, res) => {
  const { shareId } = parse(shareParams, req.params);
  const visit = visitFrom(req, queryString(req, 'ref'));

  res.json({ file: await viewPublicFile(shareId, visit) });
});

publicRouter.get('/:shareId/raw', async (req, res) => {
  const { shareId } = parse(shareParams, req.params);
  const visit = visitFrom(req, queryString(req, 'ref') || req.headers.referer || '');
  const url = await getPublicFileUrl(shareId, queryString(req, 'download') === '1', visit);

  res.set('Cache-Control', 'no-store');
  res.redirect(302, url);
});

function visitFrom(req: Request, referrer: string): Visit {
  return {
    userAgent: (req.headers['user-agent'] ?? '').slice(0, 512),
    referrer: referrer.slice(0, 1024),
    sourceTag: queryString(req, 's').slice(0, 32),
    ip: String(req.headers['cf-connecting-ip'] ?? req.ip ?? ''),
    country: String(req.headers['cf-ipcountry'] ?? '').toUpperCase(),
    viewerUserId: req.auth?.userId ?? null,
  };
}

function queryString(req: Request, name: string): string {
  const value = req.query[name];

  return typeof value === 'string' ? value : '';
}
