import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  UploadPartCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

import { config } from '../config.js';

export const s3 = new S3Client({
  region: 'auto',
  endpoint: `https://${config.r2.accountId}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: config.r2.accessKeyId,
    secretAccessKey: config.r2.secretAccessKey,
  },
  // R2 rejects the default CRC32 checksums on presigned uploads.
  requestChecksumCalculation: 'WHEN_REQUIRED',
  responseChecksumValidation: 'WHEN_REQUIRED',
});

const Bucket = config.r2.bucket;

export type UploadPart = { partNumber: number; etag: string };

export function getUploadUrl(key: string, mimeType: string): Promise<string> {
  return getSignedUrl(s3, new PutObjectCommand({ Bucket, Key: key, ContentType: mimeType }), {
    expiresIn: config.r2.uploadUrlTtlSeconds,
  });
}

export async function createMultipartUpload(key: string, mimeType: string): Promise<string> {
  const result = await s3.send(
    new CreateMultipartUploadCommand({ Bucket, Key: key, ContentType: mimeType }),
  );

  if (!result.UploadId) {
    throw new Error('R2 did not return an upload id');
  }

  return result.UploadId;
}

export function getPartUploadUrls(
  key: string,
  uploadId: string,
  partCount: number,
): Promise<{ part_number: number; url: string }[]> {
  return Promise.all(
    Array.from({ length: partCount }, async (_, index) => {
      const partNumber = index + 1;
      const command = new UploadPartCommand({
        Bucket,
        Key: key,
        UploadId: uploadId,
        PartNumber: partNumber,
      });

      return {
        part_number: partNumber,
        url: await getSignedUrl(s3, command, { expiresIn: config.r2.uploadUrlTtlSeconds }),
      };
    }),
  );
}

export async function completeMultipartUpload(
  key: string,
  uploadId: string,
  parts: UploadPart[],
): Promise<void> {
  const sorted = [...parts].sort((a, b) => a.partNumber - b.partNumber);

  await s3.send(
    new CompleteMultipartUploadCommand({
      Bucket,
      Key: key,
      UploadId: uploadId,
      MultipartUpload: {
        Parts: sorted.map((part) => ({ PartNumber: part.partNumber, ETag: part.etag })),
      },
    }),
  );
}

export async function abortMultipartUpload(key: string, uploadId: string): Promise<void> {
  await s3.send(new AbortMultipartUploadCommand({ Bucket, Key: key, UploadId: uploadId }));
}

/** Size of a stored object, or null when it does not exist yet. */
export async function getObjectSize(key: string): Promise<number | null> {
  try {
    const result = await s3.send(new HeadObjectCommand({ Bucket, Key: key }));

    return result.ContentLength ?? null;
  } catch (error) {
    if ((error as { name?: string }).name === 'NotFound') {
      return null;
    }

    throw error;
  }
}

export async function deleteObject(key: string): Promise<void> {
  await s3.send(new DeleteObjectCommand({ Bucket, Key: key }));
}

export function getDownloadUrl(
  key: string,
  fileName: string,
  mimeType: string,
  disposition: 'inline' | 'attachment',
): Promise<string> {
  const command = new GetObjectCommand({
    Bucket,
    Key: key,
    ResponseContentType: mimeType,
    ResponseContentDisposition: contentDisposition(disposition, fileName),
  });

  return getSignedUrl(s3, command, { expiresIn: config.r2.viewUrlTtlSeconds });
}

function contentDisposition(disposition: string, fileName: string): string {
  const ascii = fileName.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');

  return `${disposition}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}
