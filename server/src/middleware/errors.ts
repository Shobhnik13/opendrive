import type { ErrorRequestHandler, RequestHandler } from 'express';

import { HttpError } from '../lib/http-error.js';

export const apiNotFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: { code: 'not_found', message: 'URL not found' } });
};

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  if (error instanceof HttpError) {
    res.status(error.status).json({ error: { code: error.code, message: error.message } });
    return;
  }

  // Thrown by express.json() for a malformed body.
  if (error?.type === 'entity.parse.failed') {
    res
      .status(400)
      .json({ error: { code: 'invalid_json', message: 'Request body is not valid JSON' } });
    return;
  }

  console.error(error);
  res.status(500).json({
    error: { code: 'internal_error', message: 'Something went wrong, please try again' },
  });
};
