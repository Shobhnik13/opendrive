export type Visibility = 'private' | 'public';

export type User = { id: number; email: string; created_at: string; updated_at: string | null };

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
};

export type FileWithLinks = FileItem & { view_url: string; download_url: string };

export type PublicFile = {
  share_id: string;
  name: string;
  mime_type: string;
  size_bytes: number;
  created_at: string;
  view_url: string;
  download_url: string;
};

export type UploadTarget =
  | { type: 'single'; url: string }
  | { type: 'multipart'; part_size: number; parts: { part_number: number; url: string }[] };

export type UploadedPart = { part_number: number; etag: string };

export type Usage = {
  period: { start: string; end: string };
  source: 'cloudflare' | 'database';
  cloudflare_configured: boolean;
  cloudflare_error: string | null;
  limits: { storage_bytes: number; class_a_ops: number; class_b_ops: number };
  storage: {
    bytes: number;
    objects: number;
    buckets: { name: string; bytes: number; objects: number }[];
  };
  operations: {
    class_a: number;
    class_b: number;
    free: number;
    by_action: { action: string; requests: number }[];
  } | null;
  files: {
    count: number;
    bytes: number;
    by_type: { category: string; count: number; bytes: number }[];
  };
  estimated_cost_usd: number;
  updated_at: string;
};

export type AnalyticsCount = { value: string | null; count: number };

export type Analytics = {
  file: Pick<
    FileItem,
    | 'id'
    | 'name'
    | 'mime_type'
    | 'size_bytes'
    | 'visibility'
    | 'share_id'
    | 'view_count'
    | 'created_at'
  >;
  period: { days: number; start: string; end: string };
  totals: {
    views: number;
    downloads: number;
    unique_visitors: number;
    last_event_at: string | null;
  };
  daily: { date: string; views: number; downloads: number; unique_visitors: number }[];
  sources: AnalyticsCount[];
  devices: AnalyticsCount[];
  browsers: AnalyticsCount[];
  systems: AnalyticsCount[];
  countries: AnalyticsCount[];
  recent: {
    id: number;
    event: 'view' | 'download';
    source: string;
    device: string;
    browser: string;
    os: string;
    country: string | null;
    created_at: string;
  }[];
};

export type KeyScope = 'read' | 'full';

export type ApiKey = {
  id: number;
  name: string;
  key_prefix: string;
  scope: KeyScope;
  last_used_at: string | null;
  created_at: string;
};

export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'same-origin',
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const json = await response.json().catch(() => null);

  if (!response.ok) {
    throw new ApiError(
      json?.error?.code ?? 'request_failed',
      json?.error?.message ?? `Request failed (${response.status})`,
    );
  }

  return json as T;
}

export const api = {
  auth: {
    me: () => request<{ user: User }>('GET', '/auth/me').then((data) => data.user),
    login: (email: string, password: string) =>
      request<{ user: User }>('POST', '/auth/login', { email, password }).then((data) => data.user),
    logout: () => request<void>('POST', '/auth/logout'),
  },

  files: {
    list: () => request<{ files: FileItem[] }>('GET', '/files').then((data) => data.files),
    get: (id: number) =>
      request<{ file: FileWithLinks }>('GET', `/files/${id}`).then((data) => data.file),
    startUpload: (file: { name: string; mime_type: string; size_bytes: number }) =>
      request<{ file: FileItem; upload: UploadTarget }>('POST', '/files', file),
    completeUpload: (id: number, parts: UploadedPart[] = []) =>
      request<{ file: FileItem }>('POST', `/files/${id}/complete`, { parts }).then(
        (data) => data.file,
      ),
    update: (id: number, changes: { name?: string; visibility?: Visibility }) =>
      request<{ file: FileItem }>('PATCH', `/files/${id}`, changes).then((data) => data.file),
    rotateLink: (id: number) =>
      request<{ file: FileItem }>('POST', `/files/${id}/rotate-link`).then((data) => data.file),
    remove: (id: number) => request<void>('DELETE', `/files/${id}`),
    analytics: (id: number, days: number) =>
      request<{ analytics: Analytics }>('GET', `/files/${id}/analytics?days=${days}`).then(
        (data) => data.analytics,
      ),
  },

  publicFiles: {
    get: (shareId: string, visit: { referrer: string; source: string }) => {
      const query = new URLSearchParams({ ref: visit.referrer, s: visit.source });

      return request<{ file: PublicFile }>(
        'GET',
        `/public/${encodeURIComponent(shareId)}?${query}`,
      ).then((data) => data.file);
    },
  },

  usage: {
    get: (refresh = false) =>
      request<{ usage: Usage }>('GET', `/usage${refresh ? '?refresh=1' : ''}`).then(
        (data) => data.usage,
      ),
  },

  apiKeys: {
    list: () => request<{ api_keys: ApiKey[]; mcp_entry: string | null }>('GET', '/api-keys'),
    create: (name: string, scope: KeyScope) =>
      request<{ api_key: ApiKey & { key: string } }>('POST', '/api-keys', { name, scope }).then(
        (data) => data.api_key,
      ),
    revoke: (id: number) => request<void>('DELETE', `/api-keys/${id}`),
  },
};

export function shareUrl(shareId: string): string {
  return `${window.location.origin}/${shareId}`;
}
