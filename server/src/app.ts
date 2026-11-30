import fs from 'node:fs';
import path from 'node:path';

import express, { type RequestHandler } from 'express';

import { config } from './config.js';
import { apiNotFound, errorHandler } from './middleware/errors.js';
import { apiKeysRouter } from './modules/api-keys/api-keys.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { filesRouter } from './modules/files/files.routes.js';
import { publicRouter } from './modules/files/public.routes.js';
import { usageRouter } from './modules/usage/usage.routes.js';

const logApiRequests: RequestHandler = (req, res, next) => {
  const startedAt = Date.now();

  res.on('finish', () => {
    const route = req.originalUrl.split('?')[0];
    console.log(`${req.method} ${route} ${res.statusCode} ${Date.now() - startedAt}ms`);
  });

  next();
};

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  const api = express.Router();

  api.use(logApiRequests);
  api.use(express.json({ limit: '1mb' }));
  api.use('/api-keys', apiKeysRouter);
  api.use('/auth', authRouter);
  api.use('/files', filesRouter);
  api.use('/public', publicRouter);
  api.use('/usage', usageRouter);
  api.use(apiNotFound);

  app.use('/api', api);

  // The built React app. Every other path gets index.html and the client router takes over.
  app.use(express.static(config.webDist, { index: false, maxAge: '1h' }));

  app.get('/{*path}', (_req, res) => {
    const indexFile = path.join(config.webDist, 'index.html');

    if (fs.existsSync(indexFile)) {
      res.sendFile(indexFile);
    } else {
      res
        .status(404)
        .send(
          'Web app not built. Run `npm run build -w web`, or use the Vite dev server on :5173.',
        );
    }
  });

  app.use(errorHandler);

  return app;
}
