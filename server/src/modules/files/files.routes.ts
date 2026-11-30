import { Router } from 'express';
import { z } from 'zod';

import { config } from '../../config.js';
import { idParams, parse } from '../../lib/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import { ANALYTICS_RANGES, getFileAnalytics } from '../analytics/analytics.service.js';
import {
  completeUpload,
  deleteFile,
  editFile,
  getFileWithLinks,
  listFiles,
  rotateShareLink,
  startUpload,
} from './files.service.js';

const fileName = z.string().trim().min(1).max(255);

const listQuery = z.object({
  status: z.enum(['pending', 'ready']).optional(),
  visibility: z.enum(['private', 'public']).optional(),
});

const createBody = z.object({
  name: fileName,
  mime_type: z
    .string()
    .toLowerCase()
    .regex(/^[\w.+-]+\/[\w.+-]+$/, 'Not a valid MIME type')
    .default('application/octet-stream'),
  size_bytes: z.number().int().positive().max(config.r2.maxObjectBytes),
});

const editBody = z
  .object({
    name: fileName.optional(),
    visibility: z.enum(['private', 'public']).optional(),
  })
  .refine((body) => body.name !== undefined || body.visibility !== undefined, {
    message: 'Nothing to change',
  });

const completeBody = z.object({
  parts: z
    .array(z.object({ part_number: z.number().int().positive(), etag: z.string().min(1) }))
    .default([]),
});

const analyticsQuery = z.object({
  days: z.coerce.number().pipe(z.literal(ANALYTICS_RANGES)).catch(30),
});

export const filesRouter = Router();

filesRouter.use(requireAuth);

filesRouter.get('/', async (req, res) => {
  res.json({ files: await listFiles(req.auth!.userId, parse(listQuery, req.query)) });
});

filesRouter.post('/', async (req, res) => {
  const body = parse(createBody, req.body);
  const result = await startUpload(req.auth!.userId, {
    name: body.name,
    mimeType: body.mime_type,
    sizeBytes: body.size_bytes,
  });

  res.status(201).json(result);
});

filesRouter.get('/:id', async (req, res) => {
  const { id } = parse(idParams, req.params);

  res.json({ file: await getFileWithLinks(req.auth!.userId, id) });
});

filesRouter.patch('/:id', async (req, res) => {
  const { id } = parse(idParams, req.params);

  res.json({ file: await editFile(req.auth!.userId, id, parse(editBody, req.body)) });
});

filesRouter.delete('/:id', async (req, res) => {
  const { id } = parse(idParams, req.params);

  await deleteFile(req.auth!.userId, id);
  res.status(204).end();
});

filesRouter.post('/:id/complete', async (req, res) => {
  const { id } = parse(idParams, req.params);
  const { parts } = parse(completeBody, req.body ?? {});
  const file = await completeUpload(
    req.auth!.userId,
    id,
    parts.map((part) => ({ partNumber: part.part_number, etag: part.etag })),
  );

  res.json({ file });
});

filesRouter.post('/:id/rotate-link', async (req, res) => {
  const { id } = parse(idParams, req.params);

  res.json({ file: await rotateShareLink(req.auth!.userId, id) });
});

filesRouter.get('/:id/analytics', async (req, res) => {
  const { id } = parse(idParams, req.params);
  const { days } = parse(analyticsQuery, req.query);

  res.json({ analytics: await getFileAnalytics(req.auth!.userId, id, days) });
});
