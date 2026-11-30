export type DriveFile = {
  id: number;
  share_id: string;
  name: string;
  mime_type: string;
  size_bytes: number;
  visibility: 'private' | 'public';
  status: 'pending' | 'ready';
  view_count: number;
  created_at: string;
};

export type DriveFileWithLinks = DriveFile & { view_url: string; download_url: string };

export type UploadTarget =
  | { type: 'single'; url: string }
  | { type: 'multipart'; part_size: number; parts: { part_number: number; url: string }[] };

export type UploadedPart = { part_number: number; etag: string };

type Count = { value: string | null; count: number };

export type FileAnalytics = {
  file: DriveFile;
  period: { days: number };
  totals: {
    views: number;
    downloads: number;
    unique_visitors: number;
    last_event_at: string | null;
  };
  daily: { date: string; views: number; downloads: number; unique_visitors: number }[];
  sources: Count[];
  devices: Count[];
  browsers: Count[];
  systems: Count[];
  countries: Count[];
  recent: {
    event: string;
    source: string;
    device: string;
    browser: string;
    country: string | null;
    created_at: string;
  }[];
};

export type Usage = {
  storage: { bytes: number };
  limits: { storage_bytes: number; class_a_ops: number; class_b_ops: number };
  operations: { class_a: number; class_b: number } | null;
  files: { count: number; by_type: { category: string; count: number; bytes: number }[] };
  estimated_cost_usd: number;
};

export class DriveError extends Error {}

/** Talks to an Open Drive server's REST API with an agent key. */
export class DriveClient {
  constructor(
    readonly baseUrl: string,
    private readonly key: string,
  ) {}

  shareLink(shareId: string): string {
    return `${this.baseUrl}/${shareId}`;
  }

  async listFiles(visibility?: 'private' | 'public'): Promise<DriveFile[]> {
    const query = visibility ? `?visibility=${visibility}` : '';

    return (await this.request<{ files: DriveFile[] }>('GET', `/files${query}`)).files;
  }

  async getFile(id: number): Promise<DriveFileWithLinks> {
    return (await this.request<{ file: DriveFileWithLinks }>('GET', `/files/${id}`)).file;
  }

  startUpload(file: { name: string; mime_type: string; size_bytes: number }) {
    return this.request<{ file: DriveFile; upload: UploadTarget }>('POST', '/files', file);
  }

  async completeUpload(id: number, parts: UploadedPart[] = []): Promise<DriveFile> {
    return (await this.request<{ file: DriveFile }>('POST', `/files/${id}/complete`, { parts }))
      .file;
  }

  async updateFile(
    id: number,
    changes: { name?: string; visibility?: 'private' | 'public' },
  ): Promise<DriveFile> {
    return (await this.request<{ file: DriveFile }>('PATCH', `/files/${id}`, changes)).file;
  }

  async rotateShareLink(id: number): Promise<DriveFile> {
    return (await this.request<{ file: DriveFile }>('POST', `/files/${id}/rotate-link`)).file;
  }

  async deleteFile(id: number): Promise<void> {
    await this.request<void>('DELETE', `/files/${id}`);
  }

  async getFileAnalytics(id: number, days: number): Promise<FileAnalytics> {
    const path = `/files/${id}/analytics?days=${days}`;

    return (await this.request<{ analytics: FileAnalytics }>('GET', path)).analytics;
  }

  async getUsage(): Promise<Usage> {
    return (await this.request<{ usage: Usage }>('GET', '/usage?refresh=1')).usage;
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    let response: Response;

    try {
      response = await fetch(`${this.baseUrl}/api${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${this.key}`,
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch (error) {
      throw new DriveError(
        `Could not reach Open Drive at ${this.baseUrl}: ${(error as Error).message}`,
      );
    }

    if (response.status === 204) {
      return undefined as T;
    }

    const json = await response.json().catch(() => null);

    if (!json) {
      throw new DriveError(
        `Open Drive answered ${response.status} without a JSON body. Is OPEN_DRIVE_URL right?`,
      );
    }

    if (!response.ok) {
      throw new DriveError(
        `${json.error?.message ?? 'Request failed'} (${json.error?.code ?? response.status})`,
      );
    }

    return json as T;
  }
}
