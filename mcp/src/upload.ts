import { open, stat } from 'node:fs/promises';
import path from 'node:path';

import type { DriveClient, DriveFile, UploadedPart } from './client.js';
import { DriveError } from './client.js';

const MIME_TYPES: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.heic': 'image/heic',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.csv': 'text/csv',
  '.json': 'application/json',
  '.zip': 'application/zip',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

const PART_CONCURRENCY = 4;

export function mimeTypeOf(fileName: string): string {
  return MIME_TYPES[path.extname(fileName).toLowerCase()] || 'application/octet-stream';
}

export async function uploadLocalFile(
  client: DriveClient,
  filePath: string,
  name?: string,
): Promise<DriveFile> {
  const resolved = path.resolve(filePath.replace(/^~(?=$|\/)/, process.env.HOME || '~'));
  const info = await stat(resolved).catch(() => null);

  if (!info || !info.isFile()) {
    throw new DriveError(`No file at ${resolved}`);
  }

  const fileName = name || path.basename(resolved);
  const handle = await open(resolved, 'r');

  try {
    return await upload(client, fileName, mimeTypeOf(fileName), info.size, async (start, end) => {
      const buffer = Buffer.alloc(end - start);
      await handle.read(buffer, 0, buffer.length, start);

      return buffer;
    });
  } finally {
    await handle.close();
  }
}

export async function uploadFromUrl(
  client: DriveClient,
  url: string,
  name?: string,
): Promise<DriveFile> {
  const response = await fetch(url).catch((err) => {
    throw new DriveError(`Could not download ${url}: ${err.message}`);
  });

  if (!response.ok) {
    throw new DriveError(`Downloading ${url} failed with ${response.status}`);
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  const fileName = name || decodeURIComponent(path.basename(new URL(url).pathname)) || 'download';
  const mimeType = response.headers.get('content-type')?.split(';')[0] || mimeTypeOf(fileName);

  return upload(client, fileName, mimeType, buffer.length, async (start, end) =>
    buffer.subarray(start, end),
  );
}

/** Presigned upload: one PUT, or parallel part PUTs for big files, then tells the server it is done. */
async function upload(
  client: DriveClient,
  name: string,
  mimeType: string,
  size: number,
  read: (start: number, end: number) => Promise<Buffer>,
): Promise<DriveFile> {
  if (size === 0) {
    throw new DriveError('The file is empty');
  }

  const { file, upload: target } = await client.startUpload({
    name,
    mime_type: mimeType,
    size_bytes: size,
  });

  try {
    if (target.type === 'single') {
      await putBytes(target.url, await read(0, size), mimeType);

      return await client.completeUpload(file.id);
    }

    const queue = [...target.parts];
    const uploaded: UploadedPart[] = [];

    const worker = async () => {
      for (let part = queue.shift(); part; part = queue.shift()) {
        const start = (part.part_number - 1) * target.part_size;
        const bytes = await read(start, Math.min(start + target.part_size, size));

        uploaded.push({
          part_number: part.part_number,
          etag: await putBytes(part.url, bytes, null),
        });
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(PART_CONCURRENCY, target.parts.length) }, worker),
    );

    return await client.completeUpload(file.id, uploaded);
  } catch (error) {
    // Remove the half-made file so it does not linger as "upload incomplete".
    await client.deleteFile(file.id).catch(() => undefined);

    throw error;
  }
}

async function putBytes(url: string, body: Buffer, contentType: string | null): Promise<string> {
  const response = await fetch(url, {
    method: 'PUT',
    body: new Uint8Array(body),
    headers: contentType ? { 'Content-Type': contentType } : {},
  });

  if (!response.ok) {
    throw new DriveError(`Upload to storage failed with ${response.status}`);
  }

  return (response.headers.get('etag') ?? '').replaceAll('"', '');
}
