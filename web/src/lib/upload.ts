import { api, type FileItem, type UploadedPart } from './api';

const PART_CONCURRENCY = 4;

export type Progress = { loaded: number; total: number };

/**
 * Uploads straight from the browser to storage with presigned URLs.
 * The File is a handle to the disk: XHR streams it, and big files go up in parallel parts.
 */
export async function uploadFile(
  file: File,
  onProgress: (progress: Progress) => void,
  signal: AbortSignal,
): Promise<FileItem> {
  const mimeType = file.type || 'application/octet-stream';
  const { file: created, upload } = await api.files.startUpload({
    name: file.name,
    mime_type: mimeType,
    size_bytes: file.size,
  });

  try {
    if (upload.type === 'single') {
      await putBlob(
        upload.url,
        file,
        mimeType,
        (loaded) => onProgress({ loaded, total: file.size }),
        signal,
      );

      return await api.files.completeUpload(created.id);
    }

    const loadedByPart = new Map<number, number>();
    const reportProgress = () => {
      const loaded = [...loadedByPart.values()].reduce((sum, value) => sum + value, 0);
      onProgress({ loaded, total: file.size });
    };

    const queue = [...upload.parts];
    const uploaded: UploadedPart[] = [];

    const worker = async () => {
      for (let part = queue.shift(); part; part = queue.shift()) {
        const start = (part.part_number - 1) * upload.part_size;
        const blob = file.slice(start, Math.min(start + upload.part_size, file.size));
        const partNumber = part.part_number;

        const etag = await putBlob(
          part.url,
          blob,
          null,
          (loaded) => {
            loadedByPart.set(partNumber, loaded);
            reportProgress();
          },
          signal,
        );

        uploaded.push({ part_number: partNumber, etag });
      }
    };

    const workerCount = Math.min(PART_CONCURRENCY, upload.parts.length);
    await Promise.all(Array.from({ length: workerCount }, worker));

    return await api.files.completeUpload(created.id, uploaded);
  } catch (error) {
    // Clean up the half-made file so it does not linger as "upload incomplete".
    await api.files.remove(created.id).catch(() => undefined);

    throw error;
  }
}

/** PUTs a blob with XHR, since fetch cannot report upload progress. Resolves to the ETag. */
function putBlob(
  url: string,
  body: Blob,
  contentType: string | null,
  onProgress: (loaded: number) => void,
  signal: AbortSignal,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.open('PUT', url);

    if (contentType) {
      xhr.setRequestHeader('Content-Type', contentType);
    }

    xhr.upload.onprogress = (event) => onProgress(event.loaded);
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(body.size);
        resolve((xhr.getResponseHeader('ETag') ?? '').replaceAll('"', ''));
      } else {
        reject(new Error(`Upload failed (${xhr.status})`));
      }
    };
    xhr.onerror = () => reject(new Error('Upload failed. Check your connection and try again.'));
    xhr.onabort = () => reject(new Error('Upload cancelled'));

    signal.addEventListener('abort', () => xhr.abort(), { once: true });
    xhr.send(body);
  });
}
