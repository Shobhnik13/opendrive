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
  view_url?: string;
  download_url?: string;
};

export type Upload = {type: 'single'; url: string} | {type: 'multipart'; part_size: number; parts: {part_number: number; url: string}[]};

export class DriveError extends Error {}

export class DriveClient {
  constructor(
    readonly baseUrl: string,
    private readonly key: string,
  ) {}

  shareLink(shareId: string): string {
    return `${this.baseUrl}/${shareId}`;
  }

  async request<T>(method: 'GET' | 'POST' | 'PUT', path: string, body?: unknown): Promise<T> {
    let response: Response;

    try {
      response = await fetch(`${this.baseUrl}/api${path}`, {
        method,
        headers: {Authorization: `Bearer ${this.key}`, ...(body ? {'Content-Type': 'application/json'} : {})},
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (err) {
      throw new DriveError(`Could not reach Open Drive at ${this.baseUrl}: ${(err as Error).message}`);
    }

    let json = (await response.json().catch(() => null)) as {code: string; error: boolean; message: string; data?: T} | null;

    if (!json) {
      throw new DriveError(`Open Drive answered ${response.status} without a JSON body. Is OPEN_DRIVE_URL right?`);
    }

    if (json.error) {
      throw new DriveError(`${json.message} (${json.code})`);
    }

    return json.data as T;
  }
}
