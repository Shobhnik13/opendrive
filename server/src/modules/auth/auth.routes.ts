import { Router, type CookieOptions } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';

import { config } from '../../config.js';
import { parse } from '../../lib/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import { getCurrentUser, login } from './auth.service.js';

const cookieOptions: CookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: config.isProduction,
  path: '/',
};

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'rate_limited', message: 'Too many attempts, try again later' } },
});

const loginBody = z.object({
  email: z.string().trim().min(1),
  password: z.string().min(1),
});

export const authRouter = Router();

authRouter.post('/login', loginLimiter, async (req, res) => {
  const { email, password } = parse(loginBody, req.body);
  const session = await login(email, password);

  res.cookie(config.auth.cookieName, session.token, {
    ...cookieOptions,
    maxAge: config.auth.sessionTtlSeconds * 1000,
  });
  res.json(session);
});

authRouter.post('/logout', (_req, res) => {
  res.clearCookie(config.auth.cookieName, cookieOptions);
  res.status(204).end();
});

authRouter.get('/me', requireAuth, async (req, res) => {
  res.json({ user: await getCurrentUser(req.auth!.userId) });
});
