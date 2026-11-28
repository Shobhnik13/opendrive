'use strict';

import type {NextFunction, Request, Response} from 'express';

import {getHttpStatus, getStatus} from '../configs/status.js';

type Handler = (req: Request, res: Response, next: NextFunction) => Promise<unknown> | unknown;

export function wrap(fn: Handler) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      await fn(req, res, next);
    } catch (err) {
      let envelope = getStatus(err instanceof Error ? err.message : 'generic_fail');

      if (envelope.code === 'generic_fail') {
        console.error(err);
      }

      if (!res.headersSent) {
        res.status(getHttpStatus(envelope.code)).json(envelope);
      }
    }
  };
}
