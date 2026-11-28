'use strict';

import type {Request, Response} from 'express';

import * as analyticsService from '../services/analytics.js';
import * as filesService from '../services/files.js';
import {wrap} from '../services/wrapper.js';

async function createFile(req: Request, res: Response) {
  if (!req.body?.name || !req.body?.size_bytes) {
    throw new Error('input_missing');
  }

  let fileParams = {
    userId: req._user!.id,
    name: String(req.body.name),
    mimeType: req.body.mime_type ? String(req.body.mime_type) : undefined,
    sizeBytes: Number(req.body.size_bytes),
  };

  let result = await filesService.createFile(fileParams);

  return res.json(result);
}

async function getFiles(req: Request, res: Response) {
  let fileParams: Parameters<typeof filesService.getFiles>[0] = {userId: req._user!.id};

  req.query.status === 'pending' || req.query.status === 'ready' ? (fileParams.status = req.query.status) : null;
  req.query.visibility === 'private' || req.query.visibility === 'public' ? (fileParams.visibility = req.query.visibility) : null;

  let result = await filesService.getFiles(fileParams);

  return res.json(result);
}

async function getFile(req: Request, res: Response) {
  let fileParams = {userId: req._user!.id, id: parseInt(req.params.file_id)};

  let result = await filesService.getFile(fileParams);

  return res.json(result);
}

async function updateFile(req: Request, res: Response) {
  let body = req.body || {};
  let fileParams: Parameters<typeof filesService.updateFile>[0] = {userId: req._user!.id, id: parseInt(req.params.file_id)};

  body.name !== undefined ? (fileParams.name = String(body.name)) : null;
  body.visibility !== undefined ? (fileParams.visibility = String(body.visibility)) : null;
  body.status !== undefined ? (fileParams.status = String(body.status)) : null;
  body.rotate_share_id ? (fileParams.rotateShareId = true) : null;
  Object.prototype.hasOwnProperty.call(body, 'active') ? (fileParams.active = Boolean(body.active)) : null;
  Array.isArray(body.parts) ? (fileParams.parts = Array.from(body.parts as {part_number: number; etag: string}[]).map((part) => ({partNumber: parseInt(String(part.part_number)), etag: String(part.etag)}))) : null;

  let result = await filesService.updateFile(fileParams);

  return res.json(result);
}

async function getFileAnalytics(req: Request, res: Response) {
  let analyticsParams = {userId: req._user!.id, fileId: parseInt(req.params.file_id), days: req.query.days ? parseInt(String(req.query.days)) : undefined};

  let result = await analyticsService.getFileAnalytics(analyticsParams);

  return res.json(result);
}

export default {
  createFile: wrap(createFile),
  getFiles: wrap(getFiles),
  getFile: wrap(getFile),
  updateFile: wrap(updateFile),
  getFileAnalytics: wrap(getFileAnalytics),
};
