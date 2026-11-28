import {api} from './api';
import type {FileItem, Upload} from './api';

const PART_CONCURRENCY = 4;

export type Progress = {loaded: number; total: number};

export async function uploadFile(file: File, onProgress: (progress: Progress) => void, signal: AbortSignal): Promise<FileItem> {
  let mimeType = file.type || 'application/octet-stream';
  let created = await api<{file: FileItem & {upload: Upload}}>('POST', '/files', {name: file.name, mime_type: mimeType, size_bytes: file.size});
  let {upload, ...entity} = created.file;

  try {
    if (upload.type === 'single') {
      await _put(upload.url, file, mimeType, (loaded) => onProgress({loaded, total: file.size}), signal);

      return (await api<{file: FileItem}>('PUT', `/files/${entity.id}`, {status: 'ready'})).file;
    }

    let loadedByPart = new Map<number, number>();
    let report = () => onProgress({loaded: [...loadedByPart.values()].reduce((a, b) => a + b, 0), total: file.size});
    let queue = [...upload.parts];
    let done: {part_number: number; etag: string}[] = [];

    let worker = async () => {
      while (queue.length) {
        let part = queue.shift()!;
        let start = (part.part_number - 1) * upload.part_size;
        let blob = file.slice(start, Math.min(start + upload.part_size, file.size));

        let etag = await _put(
          part.url,
          blob,
          null,
          (loaded) => {
            loadedByPart.set(part.part_number, loaded);
            report();
          },
          signal,
        );

        done.push({part_number: part.part_number, etag});
      }
    };

    await Promise.all(Array.from({length: Math.min(PART_CONCURRENCY, upload.parts.length)}, worker));

    return (await api<{file: FileItem}>('PUT', `/files/${entity.id}`, {status: 'ready', parts: done})).file;
  } catch (err) {
    await api('PUT', `/files/${entity.id}`, {active: 0}).catch(() => null);

    throw err;
  }
}

function _put(url: string, body: Blob, contentType: string | null, onProgress: (loaded: number) => void, signal: AbortSignal): Promise<string> {
  return new Promise((resolve, reject) => {
    let xhr = new XMLHttpRequest();

    xhr.open('PUT', url);
    contentType ? xhr.setRequestHeader('Content-Type', contentType) : null;

    xhr.upload.onprogress = (event) => onProgress(event.loaded);
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(body.size);
        resolve((xhr.getResponseHeader('ETag') || '').replaceAll('"', ''));
      } else {
        reject(new Error(`Upload failed (${xhr.status})`));
      }
    };
    xhr.onerror = () => reject(new Error('Upload failed. Check your connection and try again.'));
    xhr.onabort = () => reject(new Error('Upload cancelled'));

    signal.addEventListener('abort', () => xhr.abort(), {once: true});
    xhr.send(body);
  });
}
