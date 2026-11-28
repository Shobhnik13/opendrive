'use strict';

import express from 'express';
import type {NextFunction, Request, Response} from 'express';
import fs from 'node:fs';
import path from 'node:path';

import authMiddleware from './middlewares/auths.js';

import apiKeysRouter from './routes/apiKeys.js';
import authsRouter from './routes/auths.js';
import filesRouter from './routes/files.js';
import publicRouter from './routes/public.js';
import usageRouter from './routes/usage.js';
import usersRouter from './routes/users.js';

import {ensureAdmin} from './services/auths.js';

import {config} from './configs/config.js';
import {db} from './configs/db.js';
import {getHttpStatus, getStatus} from './configs/status.js';

const app = express();

const WEB_DIST = path.resolve(import.meta.dirname, '../../web/dist');

app.disable('x-powered-by');
app.set('trust proxy', 1);

app.get('/api/healthchecks', (_req, res) => {
  res.json(getStatus('success'));
});

app.use((req, res, next) => {
  let startedAt = Date.now();

  res.on('finish', () => {
    req.originalUrl.startsWith('/api') ? console.log(`${req.method} ${req.originalUrl.split('?')[0]} ${res.statusCode} ${Date.now() - startedAt}ms`) : null;
  });

  next();
});

app.use(express.json({limit: '1mb'}));
app.use('/api', authMiddleware);

// Routes
app.use('/api/api-keys', apiKeysRouter);
app.use('/api/auths', authsRouter);
app.use('/api/files', filesRouter);
app.use('/api/public', publicRouter);
app.use('/api/usage', usageRouter);
app.use('/api/users', usersRouter);

app.use('/api', (_req, res) => {
  res.status(404).json(getStatus('url_missing'));
});

app.use(express.static(WEB_DIST, {index: false, maxAge: '1h'}));

app.get('*', (_req, res) => {
  let indexFile = path.join(WEB_DIST, 'index.html');

  fs.existsSync(indexFile) ? res.sendFile(indexFile) : res.status(404).send('Web app not built. Run `npm run build -w web`, or use the Vite dev server on :5173.');
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  let envelope = err && typeof err === 'object' && 'error' in err ? (err as ReturnType<typeof getStatus>) : getStatus('generic_fail');

  envelope.code === 'generic_fail' ? console.error(err) : null;

  res.status(getHttpStatus(envelope.code)).json(envelope);
});

db.raw('SELECT 1')
  .then(() => console.log('Database connected'))
  .then(() => ensureAdmin())
  .catch((err) => console.error('Database check failed:', err.message));

app.listen(config.PORT, () => {
  console.log(`Server listening on http://localhost:${config.PORT}`);
});
