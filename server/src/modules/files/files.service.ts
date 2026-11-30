import { config } from '../../config.js';
import { randomBase62 } from '../../lib/crypto.js';
import { fileNotFound, HttpError } from '../../lib/http-error.js';
import * as storage from '../../lib/storage.js';
import { recordVisit, type Visit } from '../analytics/analytics.service.js';
import {
  createFile,
  findPublicFile,
  findUserFile,
  listUserFiles,
  shareIdExists,
  softDeleteFile,
  updateFile,
  type FileRow,
  type UploadStatus,
  type Visibility,
} from './files.repository.js';

export type UploadTarget =
  | { type: 'single'; url: string }
  | { type: 'multipart'; part_size: number; parts: { part_number: number; url: string }[] };

/** What the owner sees. Storage internals stay on the server. */
export function toOwnerFile(file: FileRow) {
  return {
    id: file.id,
    share_id: file.share_id,
    name: file.name,
    mime_type: file.mime_type,
    size_bytes: file.size_bytes,
    visibility: file.visibility,
    status: file.status,
    view_count: file.view_count,
    multipart: file.upload_id !== null,
    created_at: file.created_at,
    updated_at: file.updated_at,
  };
}

/** What anyone with the share link sees. */
function toPublicFile(file: FileRow) {
  return {
    share_id: file.share_id,
    name: file.name,
    mime_type: file.mime_type,
    size_bytes: file.size_bytes,
    created_at: file.created_at,
  };
}

export function listFiles(
  userId: number,
  filter: { status?: UploadStatus; visibility?: Visibility },
) {
  return listUserFiles(userId, filter).then((files) => files.map(toOwnerFile));
}

/**
 * Creates a pending file and returns presigned URLs to upload it to.
 * Files over the multipart threshold get one URL per part.
 */
export async function startUpload(
  userId: number,
  input: { name: string; mimeType: string; sizeBytes: number },
) {
  const shareId = await newShareId();
  const objectKey = `files/${shareId}/${safeKeyName(input.name)}`;
  const isMultipart = input.sizeBytes > config.r2.multipartThreshold;
  const uploadId = isMultipart
    ? await storage.createMultipartUpload(objectKey, input.mimeType)
    : null;

  const file = await createFile({
    user_id: userId,
    share_id: shareId,
    object_key: objectKey,
    upload_id: uploadId,
    name: input.name,
    mime_type: input.mimeType,
    size_bytes: input.sizeBytes,
  });

  let upload: UploadTarget;

  if (uploadId) {
    const partSize = Math.max(
      config.r2.minPartSize,
      Math.ceil(input.sizeBytes / config.r2.maxParts),
    );
    const partCount = Math.ceil(input.sizeBytes / partSize);

    upload = {
      type: 'multipart',
      part_size: partSize,
      parts: await storage.getPartUploadUrls(objectKey, uploadId, partCount),
    };
  } else {
    upload = { type: 'single', url: await storage.getUploadUrl(objectKey, input.mimeType) };
  }

  return { file: toOwnerFile(file), upload };
}

/** Marks an upload as finished once the object is in storage. */
export async function completeUpload(userId: number, id: number, parts: storage.UploadPart[]) {
  const file = await getOwnedFile(userId, id);

  if (file.status === 'ready') {
    return toOwnerFile(file);
  }

  if (file.upload_id) {
    if (!parts.length) {
      throw new HttpError(400, 'invalid_input', 'parts: Required for a multipart upload');
    }

    await storage.completeMultipartUpload(file.object_key, file.upload_id, parts);
  }

  const sizeBytes = await storage.getObjectSize(file.object_key);

  if (sizeBytes === null) {
    throw new HttpError(409, 'upload_incomplete', 'Upload is not finished yet');
  }

  return toOwnerFile(
    await updateFile(file.id, { status: 'ready', upload_id: null, size_bytes: sizeBytes }),
  );
}

export async function getFileWithLinks(userId: number, id: number) {
  const file = await getOwnedFile(userId, id);

  return { ...toOwnerFile(file), ...(await downloadLinks(file)) };
}

export async function editFile(
  userId: number,
  id: number,
  changes: { name?: string; visibility?: Visibility },
) {
  const file = await getOwnedFile(userId, id);

  if (changes.visibility === 'public' && file.status !== 'ready') {
    throw new HttpError(409, 'upload_incomplete', 'Finish the upload before sharing the file');
  }

  return toOwnerFile(await updateFile(file.id, changes));
}

/** Gives the file a new share id. The old link stops working at once. */
export async function rotateShareLink(userId: number, id: number) {
  const file = await getOwnedFile(userId, id);

  return toOwnerFile(await updateFile(file.id, { share_id: await newShareId() }));
}

/** Removes the object from storage and soft-deletes the row. */
export async function deleteFile(userId: number, id: number): Promise<void> {
  const file = await getOwnedFile(userId, id);

  if (file.upload_id) {
    await storage.abortMultipartUpload(file.object_key, file.upload_id).catch(() => undefined);
  }

  await storage.deleteObject(file.object_key);
  await softDeleteFile(file.id);
}

export async function viewPublicFile(shareId: string, visit: Visit) {
  const file = await getSharedFile(shareId);

  await recordVisitSafely(file, 'view', visit);

  return { ...toPublicFile(file), ...(await downloadLinks(file)) };
}

/** URL to redirect a share link's /raw request to. */
export async function getPublicFileUrl(shareId: string, download: boolean, visit: Visit) {
  const file = await getSharedFile(shareId);

  await recordVisitSafely(file, download ? 'download' : 'view', visit);

  return storage.getDownloadUrl(
    file.object_key,
    file.name,
    file.mime_type,
    download ? 'attachment' : 'inline',
  );
}

async function getOwnedFile(userId: number, id: number): Promise<FileRow> {
  const file = await findUserFile(userId, id);

  if (!file) {
    throw fileNotFound();
  }

  return file;
}

async function getSharedFile(shareId: string): Promise<FileRow> {
  const file = await findPublicFile(shareId);

  if (!file) {
    throw fileNotFound();
  }

  return file;
}

async function recordVisitSafely(file: FileRow, event: 'view' | 'download', visit: Visit) {
  try {
    await recordVisit(file, event, visit);
  } catch (error) {
    // A failed analytics write must never block someone from opening a file.
    console.error('Analytics failed:', (error as Error).message);
  }
}

async function downloadLinks(file: FileRow) {
  const [viewUrl, downloadUrl] = await Promise.all([
    storage.getDownloadUrl(file.object_key, file.name, file.mime_type, 'inline'),
    storage.getDownloadUrl(file.object_key, file.name, file.mime_type, 'attachment'),
  ]);

  return { view_url: viewUrl, download_url: downloadUrl };
}

async function newShareId(): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const shareId = randomBase62(8);

    if (!(await shareIdExists(shareId))) {
      return shareId;
    }
  }

  throw new Error('Could not find a free share id');
}

function safeKeyName(name: string): string {
  return name.replace(/[^\w.-]+/g, '_').slice(-120) || 'file';
}
