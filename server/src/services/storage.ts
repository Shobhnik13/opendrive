'use strict';

import {AbortMultipartUploadCommand, CompleteMultipartUploadCommand, CreateMultipartUploadCommand, DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client, UploadPartCommand} from '@aws-sdk/client-s3';
import {getSignedUrl} from '@aws-sdk/s3-request-presigner';

import {config} from '../configs/config.js';

export const client = new S3Client({
  region: 'auto',
  endpoint: `https://${config.R2.ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {accessKeyId: config.R2.ACCESS_KEY_ID, secretAccessKey: config.R2.SECRET_ACCESS_KEY},
  requestChecksumCalculation: 'WHEN_REQUIRED',
  responseChecksumValidation: 'WHEN_REQUIRED',
});

const Bucket = config.R2.BUCKET;

export async function getUploadUrl(key: string, mimeType: string): Promise<string> {
  return getSignedUrl(client, new PutObjectCommand({Bucket, Key: key, ContentType: mimeType}), {expiresIn: config.R2.UPLOAD_URL_TTL});
}

export async function createMultipartUpload(key: string, mimeType: string): Promise<string> {
  let result = await client.send(new CreateMultipartUploadCommand({Bucket, Key: key, ContentType: mimeType}));

  if (!result.UploadId) {
    throw new Error('generic_fail');
  }

  return result.UploadId;
}

export async function getPartUploadUrls(key: string, uploadId: string, partCount: number): Promise<{part_number: number; url: string}[]> {
  let partNumbers = Array.from({length: partCount}, (_, i) => i + 1);

  return Promise.all(
    partNumbers.map(async (partNumber) => ({
      part_number: partNumber,
      url: await getSignedUrl(client, new UploadPartCommand({Bucket, Key: key, UploadId: uploadId, PartNumber: partNumber}), {expiresIn: config.R2.UPLOAD_URL_TTL}),
    })),
  );
}

export async function completeMultipartUpload(key: string, uploadId: string, parts: {partNumber: number; etag: string}[]): Promise<void> {
  let sorted = [...parts].sort((a, b) => a.partNumber - b.partNumber);

  await client.send(
    new CompleteMultipartUploadCommand({
      Bucket,
      Key: key,
      UploadId: uploadId,
      MultipartUpload: {Parts: sorted.map((part) => ({PartNumber: part.partNumber, ETag: part.etag}))},
    }),
  );
}

export async function abortMultipartUpload(key: string, uploadId: string): Promise<void> {
  await client.send(new AbortMultipartUploadCommand({Bucket, Key: key, UploadId: uploadId}));
}

export async function getObjectSize(key: string): Promise<number | null> {
  try {
    let result = await client.send(new HeadObjectCommand({Bucket, Key: key}));

    return result.ContentLength ?? null;
  } catch (err) {
    if ((err as {name?: string}).name === 'NotFound') {
      return null;
    }

    throw err;
  }
}

export async function deleteObject(key: string): Promise<void> {
  await client.send(new DeleteObjectCommand({Bucket, Key: key}));
}

export async function getViewUrl(key: string, name: string, mimeType: string, disposition: 'inline' | 'attachment'): Promise<string> {
  let command = new GetObjectCommand({
    Bucket,
    Key: key,
    ResponseContentType: mimeType,
    ResponseContentDisposition: _contentDisposition(disposition, name),
  });

  return getSignedUrl(client, command, {expiresIn: config.R2.VIEW_URL_TTL});
}

function _contentDisposition(disposition: string, name: string): string {
  let ascii = name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');

  return `${disposition}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}
