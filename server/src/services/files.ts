'use strict';

import * as analyticsService from './analytics.js';
import type {VisitMeta} from './analytics.js';
import * as storageService from './storage.js';
import {generateShareId} from './utils.js';

import * as filesModel from '../models/files.js';
import type {FileRow, UploadStatus, Visibility} from '../models/files.js';

import {config} from '../configs/config.js';
import {getStatus} from '../configs/status.js';
import type {Envelope} from '../configs/status.js';

const VISIBILITIES: Visibility[] = ['private', 'public'];

type Upload = {type: 'single'; url: string} | {type: 'multipart'; part_size: number; parts: {part_number: number; url: string}[]};

export async function createFile(params: {userId: number; name?: string; mimeType?: string; sizeBytes?: number}): Promise<Envelope> {
  if (!params.userId || !params.name || !params.sizeBytes) {
    throw new Error('input_missing');
  }

  let name = params.name.trim();
  let mimeType = (params.mimeType || 'application/octet-stream').toLowerCase();
  let sizeBytes = params.sizeBytes;

  if (!name || name.length > 255 || !Number.isInteger(sizeBytes) || sizeBytes <= 0 || sizeBytes > config.R2.MAX_OBJECT_BYTES || !/^[\w.+-]+\/[\w.+-]+$/.test(mimeType)) {
    throw new Error('input_invalid');
  }

  let shareId = await _newShareId();
  let objectKey = `files/${shareId}/${_safeKeyName(name)}`;
  let isMultipart = sizeBytes > config.R2.MULTIPART_THRESHOLD;
  let uploadId = isMultipart ? await storageService.createMultipartUpload(objectKey, mimeType) : null;

  let id = await filesModel.createFile({userId: params.userId, shareId, objectKey, uploadId, name, mimeType, sizeBytes});

  let upload: Upload;

  if (uploadId) {
    let partSize = Math.max(config.R2.MIN_PART_SIZE, Math.ceil(sizeBytes / config.R2.MAX_PARTS));
    let partCount = Math.ceil(sizeBytes / partSize);

    upload = {type: 'multipart', part_size: partSize, parts: await storageService.getPartUploadUrls(objectKey, uploadId, partCount)};
  } else {
    upload = {type: 'single', url: await storageService.getUploadUrl(objectKey, mimeType)};
  }

  let file = await filesModel.getFile({id});

  if (!file) {
    throw new Error('generic_fail');
  }

  let result = getStatus('success');
  result.data = {file: {..._toOwnerView(file), upload}};

  return result;
}

export async function getFiles(params: {userId: number; status?: UploadStatus; visibility?: Visibility}): Promise<Envelope> {
  let files = await filesModel.getFiles({...params, active: true});

  let result = getStatus('success');
  result.data = {files: files.map(_toOwnerView)};

  return result;
}

export async function getFile(params: {userId: number; id?: number}): Promise<Envelope> {
  if (!params.userId || !params.id) {
    throw new Error('input_missing');
  }

  let file = await filesModel.getFile({id: params.id, userId: params.userId, active: true});

  if (!file) {
    throw new Error('file_missing');
  }

  let result = getStatus('success');
  result.data = {file: {..._toOwnerView(file), ...(await _getUrls(file))}};

  return result;
}

export async function updateFile(params: {userId: number; id?: number; name?: string; visibility?: string; status?: string; parts?: {partNumber: number; etag: string}[]; rotateShareId?: boolean; active?: boolean}): Promise<Envelope> {
  if (!params.userId || !params.id) {
    throw new Error('input_missing');
  }

  if ((params.name !== undefined && (!params.name.trim() || params.name.length > 255)) || (params.visibility !== undefined && !VISIBILITIES.includes(params.visibility as Visibility))) {
    throw new Error('input_invalid');
  }

  if (params.status !== undefined && params.status !== 'ready') {
    throw new Error('input_invalid');
  }

  let file = await filesModel.getFile({id: params.id, userId: params.userId, active: true});

  if (!file) {
    throw new Error('file_missing');
  }

  if (params.active === false) {
    await _removeObject(file);
    await filesModel.updateFile({id: file.id, active: false, uploadId: null});

    let result = getStatus('success');
    result.data = {file: {..._toOwnerView(file), active: false}};

    return result;
  }

  let updateParams: Parameters<typeof filesModel.updateFile>[0] = {id: file.id};

  if (params.status === 'ready' && file.status === 'pending') {
    if (file.upload_id) {
      if (!params.parts || !params.parts.length) {
        throw new Error('input_missing');
      }

      await storageService.completeMultipartUpload(file.object_key, file.upload_id, params.parts);
    }

    let sizeBytes = await storageService.getObjectSize(file.object_key);

    if (sizeBytes === null) {
      throw new Error('upload_incomplete');
    }

    updateParams = {...updateParams, status: 'ready', uploadId: null, sizeBytes};
  }

  if (params.visibility === 'public' && file.status !== 'ready' && updateParams.status !== 'ready') {
    throw new Error('file_edit_fail');
  }

  params.name !== undefined ? (updateParams.name = params.name.trim()) : null;
  params.visibility !== undefined ? (updateParams.visibility = params.visibility as Visibility) : null;
  params.rotateShareId ? (updateParams.shareId = await _newShareId()) : null;

  await filesModel.updateFile(updateParams);

  let updated = await filesModel.getFile({id: file.id});

  if (!updated) {
    throw new Error('generic_fail');
  }

  let result = getStatus('success');
  result.data = {file: _toOwnerView(updated)};

  return result;
}

export async function getPublicFile(params: {shareId?: string; meta: VisitMeta}): Promise<Envelope> {
  let file = await _getPublicFile(params);

  await analyticsService.recordEvent({file, event: 'view', meta: params.meta}).catch((err) => console.error('Analytics failed:', err.message));

  let result = getStatus('success');
  result.data = {file: {..._toPublicView(file), ...(await _getUrls(file))}};

  return result;
}

export async function getPublicFileUrl(params: {shareId?: string; download?: boolean; meta: VisitMeta}): Promise<string> {
  let file = await _getPublicFile(params);
  let urls = await _getUrls(file);

  await analyticsService.recordEvent({file, event: params.download ? 'download' : 'view', meta: params.meta}).catch((err) => console.error('Analytics failed:', err.message));

  return params.download ? urls.download_url : urls.view_url;
}

async function _getPublicFile(params: {shareId?: string}): Promise<FileRow> {
  if (!params.shareId) {
    throw new Error('input_missing');
  }

  let file = await filesModel.getFile({shareId: params.shareId, active: true, status: 'ready', visibility: 'public'});

  if (!file) {
    throw new Error('file_missing');
  }

  return file;
}

async function _getUrls(file: FileRow): Promise<{view_url: string; download_url: string}> {
  return {
    view_url: await storageService.getViewUrl(file.object_key, file.name, file.mime_type, 'inline'),
    download_url: await storageService.getViewUrl(file.object_key, file.name, file.mime_type, 'attachment'),
  };
}

async function _removeObject(file: FileRow): Promise<void> {
  if (file.upload_id) {
    await storageService.abortMultipartUpload(file.object_key, file.upload_id).catch(() => null);
  }

  await storageService.deleteObject(file.object_key);
}

async function _newShareId(): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    let shareId = generateShareId();

    if (!(await filesModel.getFile({shareId}))) {
      return shareId;
    }
  }

  throw new Error('generic_fail');
}

function _safeKeyName(name: string): string {
  return name.replace(/[^\w.-]+/g, '_').slice(-120) || 'file';
}

function _toOwnerView(file: FileRow) {
  let {object_key: _key, upload_id: uploadId, ...rest} = file;

  return {...rest, multipart: Boolean(uploadId)};
}

function _toPublicView(file: FileRow) {
  return {share_id: file.share_id, name: file.name, mime_type: file.mime_type, size_bytes: file.size_bytes, created_at: file.created_at};
}
