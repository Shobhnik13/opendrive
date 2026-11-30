import { config } from '../../config.js';

/** R2 usage straight from Cloudflare's GraphQL analytics API. Needs CF_API_TOKEN. */

export type CloudflareUsage = {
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
  };
};

// Cloudflare bills these as Class A. Everything else that is not free is Class B.
const CLASS_A_ACTIONS = new Set([
  'ListBuckets',
  'PutBucket',
  'ListObjects',
  'ListObjectsV2',
  'PutObject',
  'CopyObject',
  'CompleteMultipartUpload',
  'CreateMultipartUpload',
  'LifecycleStorageTierTransition',
  'ListMultipartUploads',
  'UploadPart',
  'UploadPartCopy',
  'ListParts',
  'PutBucketEncryption',
  'PutBucketCors',
  'PutBucketLifecycleConfiguration',
]);

const FREE_ACTIONS = new Set([
  'DeleteObject',
  'DeleteObjects',
  'DeleteBucket',
  'AbortMultipartUpload',
]);

const QUERY = `
query R2Usage($accountTag: string!, $start: Time, $end: Time) {
  viewer {
    accounts(filter: {accountTag: $accountTag}) {
      r2OperationsAdaptiveGroups(limit: 10000, filter: {datetime_geq: $start, datetime_leq: $end}) {
        sum { requests }
        dimensions { actionType }
      }
      r2StorageAdaptiveGroups(limit: 10000, filter: {datetime_geq: $start, datetime_leq: $end}, orderBy: [datetime_DESC]) {
        max { objectCount payloadSize metadataSize }
        dimensions { datetime bucketName }
      }
    }
  }
}`;

type GraphqlResponse = {
  data?: {
    viewer: {
      accounts: {
        r2OperationsAdaptiveGroups: {
          sum: { requests: number };
          dimensions: { actionType: string };
        }[];
        r2StorageAdaptiveGroups: {
          max: { objectCount: number; payloadSize: number; metadataSize: number };
          dimensions: { datetime: string; bucketName: string };
        }[];
      }[];
    };
  };
  errors?: { message: string }[] | null;
};

export async function fetchCloudflareUsage(period: {
  start: Date;
  end: Date;
}): Promise<CloudflareUsage> {
  const response = await fetch(config.cloudflare.graphqlUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.cloudflare.apiToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      query: QUERY,
      variables: {
        accountTag: config.cloudflare.accountId,
        start: period.start.toISOString(),
        end: period.end.toISOString(),
      },
    }),
  });

  const json = (await response.json()) as GraphqlResponse;

  if (json.errors?.length) {
    throw new Error(json.errors.map((error) => error.message).join('; '));
  }

  const account = json.data?.viewer.accounts[0];

  if (!account) {
    throw new Error('Cloudflare account not found for this token');
  }

  // Rows are newest first, so the first row per bucket is its current size.
  const latestByBucket = new Map<string, { name: string; bytes: number; objects: number }>();

  for (const row of account.r2StorageAdaptiveGroups) {
    const name = row.dimensions.bucketName;

    if (!latestByBucket.has(name)) {
      latestByBucket.set(name, {
        name,
        bytes: row.max.payloadSize + row.max.metadataSize,
        objects: row.max.objectCount,
      });
    }
  }

  const buckets = [...latestByBucket.values()];
  const operations: CloudflareUsage['operations'] = {
    class_a: 0,
    class_b: 0,
    free: 0,
    by_action: [],
  };

  for (const row of account.r2OperationsAdaptiveGroups) {
    const action = row.dimensions.actionType;
    const requests = row.sum.requests;

    if (FREE_ACTIONS.has(action)) {
      operations.free += requests;
    } else if (CLASS_A_ACTIONS.has(action)) {
      operations.class_a += requests;
    } else {
      operations.class_b += requests;
    }

    operations.by_action.push({ action, requests });
  }

  operations.by_action.sort((a, b) => b.requests - a.requests);

  return {
    storage: {
      bytes: buckets.reduce((sum, bucket) => sum + bucket.bytes, 0),
      objects: buckets.reduce((sum, bucket) => sum + bucket.objects, 0),
      buckets,
    },
    operations,
  };
}
