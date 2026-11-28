export type Visibility = 'private' | 'public';

export type FileItem = {
  id: number;
  share_id: string;
  name: string;
  mime_type: string;
  size_bytes: number;
  visibility: Visibility;
  status: 'pending' | 'ready';
  view_count: number;
  multipart: boolean;
  created_at: string;
  updated_at: string | null;
  view_url?: string;
  download_url?: string;
};

export type PublicFile = {
  share_id: string;
  name: string;
  mime_type: string;
  size_bytes: number;
  created_at: string;
  view_url: string;
  download_url: string;
};

export type Upload = {type: 'single'; url: string} | {type: 'multipart'; part_size: number; parts: {part_number: number; url: string}[]};

export type Usage = {
  period: {start: string; end: string};
  source: 'cloudflare' | 'database';
  cloudflare_configured: boolean;
  cloudflare_error: string | null;
  limits: {storage_bytes: number; class_a_ops: number; class_b_ops: number};
  storage: {bytes: number; objects: number; buckets: {name: string; bytes: number; objects: number}[]};
  operations: {class_a: number; class_b: number; free: number; by_action: {action: string; requests: number}[]} | null;
  files: {count: number; bytes: number; by_type: {category: string; count: number; bytes: number}[]};
  estimated_cost_usd: number;
  updated_at: string;
};

export type User = {id: number; email: string; created_at: string; updated_at: string | null};

export class ApiError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export async function api<T = unknown>(method: 'GET' | 'POST' | 'PUT', path: string, body?: unknown): Promise<T> {
  let response = await fetch(`/api${path}`, {
    method,
    headers: body ? {'Content-Type': 'application/json'} : undefined,
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });

  let json = (await response.json().catch(() => null)) as {code: string; error: boolean; message: string; data?: T} | null;

  if (!json || json.error) {
    throw new ApiError(json?.code || 'generic_fail', json?.message || `Request failed (${response.status})`);
  }

  return json.data as T;
}

export function shareUrl(shareId: string): string {
  return `${window.location.origin}/${shareId}`;
}
