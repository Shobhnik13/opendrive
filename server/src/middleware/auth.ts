import type { Request, RequestHandler } from 'express';

import { config } from '../config.js';
import { HttpError, unauthorized } from '../lib/http-error.js';
import { isAgentKey, verifyAgentKey } from '../modules/api-keys/api-keys.service.js';
import { verifySession } from '../modules/auth/auth.service.js';

export type AuthContext = {
  userId: number;
  email: string;
  /** A browser session (cookie or bearer JWT) or an agent key. */
  via: 'session' | 'agent_key';
  scope: 'read' | 'full';
};

const READ_METHODS = new Set(['GET', 'HEAD']);

/** Rejects the request unless it carries a valid session or agent key. */
export const requireAuth: RequestHandler = async (req, _res, next) => {
  const auth = await resolveAuth(req);

  if (!auth) {
    throw unauthorized();
  }

  if (auth.scope === 'read' && !READ_METHODS.has(req.method)) {
    throw new HttpError(403, 'read_only_key', 'This agent key can only read');
  }

  req.auth = auth;
  next();
};

/** Sets req.auth when the request is signed in, and lets it through either way. */
export const optionalAuth: RequestHandler = async (req, _res, next) => {
  req.auth = (await resolveAuth(req)) ?? undefined;
  next();
};

/** Only browser sessions may pass. Agent keys cannot manage other agent keys. */
export const requireSession: RequestHandler = (req, _res, next) => {
  if (req.auth?.via !== 'session') {
    throw new HttpError(
      403,
      'session_required',
      'Agent keys cannot do this. Sign in to the app instead',
    );
  }

  next();
};

async function resolveAuth(req: Request): Promise<AuthContext | null> {
  const token = readToken(req);

  if (!token) {
    return null;
  }

  return isAgentKey(token) ? verifyAgentKey(token) : verifySession(token);
}

function readToken(req: Request): string | undefined {
  const header = req.headers.authorization;

  if (header?.startsWith('Bearer ')) {
    return header.slice('Bearer '.length);
  }

  return readCookie(req.headers.cookie, config.auth.cookieName);
}

function readCookie(header: string | undefined, name: string): string | undefined {
  for (const part of (header ?? '').split(';')) {
    const [key, ...value] = part.trim().split('=');

    if (key === name) {
      return decodeURIComponent(value.join('='));
    }
  }

  return undefined;
}
