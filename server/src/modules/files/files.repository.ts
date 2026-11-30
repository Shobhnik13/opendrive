import { db, definedOnly } from '../../db.js';

export type Visibility = 'private' | 'public';

export type UploadStatus = 'pending' | 'ready';

export type FileRow = {
  id: number;
  user_id: number | null;
  share_id: string;
  object_key: string;
  /** Set while a multipart upload is open. */
  upload_id: string | null;
  name: string;
  mime_type: string;
  size_bytes: number;
  visibility: Visibility;
  status: UploadStatus;
  view_count: number;
  active: boolean;
  created_at: Date;
  updated_at: Date | null;
  deleted_at: Date | null;
};

export type FileChanges = Partial<
  Pick<FileRow, 'share_id' | 'upload_id' | 'name' | 'size_bytes' | 'visibility' | 'status'>
>;

export type FileCategoryStats = { category: string; count: number; bytes: number };

const files = () => db<FileRow>('files');

export function listUserFiles(
  userId: number,
  filter: { status?: UploadStatus; visibility?: Visibility } = {},
): Promise<FileRow[]> {
  return files()
    .where({ user_id: userId, active: true, ...definedOnly(filter) })
    .orderBy('id', 'desc');
}

export function findUserFile(userId: number, id: number): Promise<FileRow | undefined> {
  return files().where({ id, user_id: userId, active: true }).first();
}

export function findPublicFile(shareId: string): Promise<FileRow | undefined> {
  return files()
    .where({ share_id: shareId, active: true, status: 'ready', visibility: 'public' })
    .first();
}

/** Checks every row, deleted ones included, because share ids are unique across the table. */
export async function shareIdExists(shareId: string): Promise<boolean> {
  return Boolean(await files().where({ share_id: shareId }).first('id'));
}

export async function createFile(
  file: Pick<
    FileRow,
    'user_id' | 'share_id' | 'object_key' | 'upload_id' | 'name' | 'mime_type' | 'size_bytes'
  >,
): Promise<FileRow> {
  const [row] = await files().insert(file).returning('*');

  return row as FileRow;
}

export async function updateFile(id: number, changes: FileChanges): Promise<FileRow> {
  const [row] = await files()
    .where({ id })
    .update({ ...changes, updated_at: new Date() })
    .returning('*');

  return row as FileRow;
}

export async function softDeleteFile(id: number): Promise<void> {
  const now = new Date();

  await files()
    .where({ id })
    .update({ active: false, upload_id: null, deleted_at: now, updated_at: now });
}

export async function incrementViewCount(id: number): Promise<void> {
  await files().where({ id }).increment('view_count', 1);
}

export async function getCategoryStats(userId: number): Promise<FileCategoryStats[]> {
  const rows = await db('files')
    .select(
      db.raw(`CASE
        WHEN mime_type = 'application/pdf' THEN 'pdf'
        WHEN mime_type LIKE 'video/%' THEN 'video'
        WHEN mime_type LIKE 'image/%' THEN 'image'
        WHEN mime_type LIKE 'audio/%' THEN 'audio'
        ELSE 'other' END AS category`),
      db.raw('COUNT(*)::int AS count'),
      db.raw('COALESCE(SUM(size_bytes), 0)::bigint AS bytes'),
    )
    .where({ user_id: userId, active: true, status: 'ready' })
    .groupBy('category')
    .orderBy('bytes', 'desc');

  return rows as FileCategoryStats[];
}

/** Gives files from before accounts existed to the first account. */
export function claimOrphanFiles(userId: number): Promise<number> {
  return files().whereNull('user_id').update({ user_id: userId });
}
