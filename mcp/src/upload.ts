import {open, stat} from 'node:fs/promises';
import path from 'node:path';

import type {DriveClient, DriveFile, Upload} from './client.js';
import {DriveError} from './client.js';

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

export async function uploadLocalFile(client: DriveClient, filePath: string, name?: string): Promise<DriveFile> {
  let resolved = path.resolve(filePath.replace(/^~(?=$|\/)/, process.env.HOME || '~'));
  let info = await stat(resolved).catch(() => null);

  if (!info || !info.isFile()) {
    throw new DriveError(`No file at ${resolved}`);
  }

  let fileName = name || path.basename(resolved);
  let handle = await open(resolved, 'r');

  try {
    return await _upload(client, fileName, mimeTypeOf(fileName), info.size, async (start, end) => {
      let buffer = Buffer.alloc(end - start);
      await handle.read(buffer, 0, buffer.length, start);

      return buffer;
    });
  } finally {
    await handle.close();
  }
}

export async function uploadFromUrl(client: DriveClient, url: string, name?: string): Promise<DriveFile> {
  let response = await fetch(url).catch((err) => {
    throw new DriveError(`Could not download ${url}: ${err.message}`);
  });

  if (!response.ok) {
    throw new DriveError(`Downloading ${url} failed with ${response.status}`);
  }

  let buffer = Buffer.from(await response.arrayBuffer());
  let fileName = name || decodeURIComponent(path.basename(new URL(url).pathname)) || 'download';
  let mimeType = response.headers.get('content-type')?.split(';')[0] || mimeTypeOf(fileName);

  return _upload(client, fileName, mimeType, buffer.length, async (start, end) => buffer.subarray(start, end));
}

async function _upload(client: DriveClient, name: string, mimeType: string, size: number, read: (start: number, end: number) => Promise<Buffer>): Promise<DriveFile> {
  if (size === 0) {
    throw new DriveError('The file is empty');
  }

  let created = await client.request<{file: DriveFile & {upload: Upload}}>('POST', '/files', {name, mime_type: mimeType, size_bytes: size});
  let {upload, ...file} = created.file;

  try {
    if (upload.type === 'single') {
      await _put(upload.url, await read(0, size), mimeType);

      return (await client.request<{file: DriveFile}>('PUT', `/files/${file.id}`, {status: 'ready'})).file;
    }

    let queue = [...upload.parts];
    let done: {part_number: number; etag: string}[] = [];

    let worker = async () => {
      while (queue.length) {
        let part = queue.shift()!;
        let start = (part.part_number - 1) * upload.part_size;
        let etag = await _put(part.url, await read(start, Math.min(start + upload.part_size, size)), null);

        done.push({part_number: part.part_number, etag});
      }
    };

    await Promise.all(Array.from({length: Math.min(PART_CONCURRENCY, upload.parts.length)}, worker));

    return (await client.request<{file: DriveFile}>('PUT', `/files/${file.id}`, {status: 'ready', parts: done})).file;
  } catch (err) {
    await client.request('PUT', `/files/${file.id}`, {active: 0}).catch(() => null);

    throw err;
  }
}

async function _put(url: string, body: Buffer, contentType: string | null): Promise<string> {
  let response = await fetch(url, {method: 'PUT', body: new Uint8Array(body), headers: contentType ? {'Content-Type': contentType} : {}});

  if (!response.ok) {
    throw new DriveError(`Upload to storage failed with ${response.status}`);
  }

  return (response.headers.get('etag') || '').replaceAll('"', '');
}
