'use strict';

import type {Request, Response} from 'express';

import type {VisitMeta} from '../services/analytics.js';
import * as filesService from '../services/files.js';
import {wrap} from '../services/wrapper.js';

async function getFile(req: Request, res: Response) {
  let fileParams = {shareId: req.params.share_id, meta: _visitMeta(req, String(req.query.ref || ''))};

  let result = await filesService.getPublicFile(fileParams);

  return res.json(result);
}

async function getFileRaw(req: Request, res: Response) {
  let fileParams = {shareId: req.params.share_id, download: req.query.download === '1', meta: _visitMeta(req, String(req.query.ref || req.headers.referer || ''))};

  let url = await filesService.getPublicFileUrl(fileParams);

  res.set('Cache-Control', 'no-store');

  return res.redirect(302, url);
}

function _visitMeta(req: Request, referrer: string): VisitMeta {
  return {
    userAgent: String(req.headers['user-agent'] || '').slice(0, 512),
    referrer: referrer.slice(0, 1024),
    sourceTag: String(req.query.s || '').slice(0, 32),
    ip: String(req.headers['cf-connecting-ip'] || req.ip || ''),
    country: String(req.headers['cf-ipcountry'] || '').toUpperCase(),
    viewerUserId: req._user?.id ?? null,
  };
}

export default {
  getFile: wrap(getFile),
  getFileRaw: wrap(getFileRaw),
};
