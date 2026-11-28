'use strict';

import {getMonthRange} from './utils.js';

import * as filesModel from '../models/files.js';

import {config} from '../configs/config.js';
import {getStatus} from '../configs/status.js';
import type {Envelope} from '../configs/status.js';

const CLASS_A = new Set([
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

const FREE_OPS = new Set(['DeleteObject', 'DeleteObjects', 'DeleteBucket', 'AbortMultipartUpload']);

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

type CloudflareUsage = {
  storage: {bytes: number; objects: number; buckets: {name: string; bytes: number; objects: number}[]};
  operations: {class_a: number; class_b: number; free: number; by_action: {action: string; requests: number}[]};
};

let cache = new Map<number, {expiresAt: number; value: Envelope}>();

export async function getUsage(params: {userId: number; refresh?: boolean}): Promise<Envelope> {
  if (!params.userId) {
    throw new Error('input_missing');
  }

  let cached = cache.get(params.userId);

  if (!params.refresh && cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  let period = getMonthRange();
  let stats = await filesModel.getFileStats({userId: params.userId});
  let dbBytes = stats.reduce((sum, row) => sum + row.bytes, 0);
  let dbCount = stats.reduce((sum, row) => sum + row.count, 0);

  let cloudflare: CloudflareUsage | null = null;
  let cloudflareError: string | null = null;

  if (config.CLOUDFLARE.API_TOKEN) {
    try {
      cloudflare = await _getCloudflareUsage(period);
    } catch (err) {
      cloudflareError = err instanceof Error ? err.message : 'Cloudflare analytics request failed';
    }
  }

  let storageBytes = cloudflare ? cloudflare.storage.bytes : dbBytes;
  let classA = cloudflare ? cloudflare.operations.class_a : null;
  let classB = cloudflare ? cloudflare.operations.class_b : null;

  let result = getStatus('success');
  result.data = {
    usage: {
      period,
      source: cloudflare ? 'cloudflare' : 'database',
      cloudflare_configured: Boolean(config.CLOUDFLARE.API_TOKEN),
      cloudflare_error: cloudflareError,
      limits: {storage_bytes: config.FREE_TIER.STORAGE_BYTES, class_a_ops: config.FREE_TIER.CLASS_A_OPS, class_b_ops: config.FREE_TIER.CLASS_B_OPS},
      storage: {bytes: storageBytes, objects: cloudflare ? cloudflare.storage.objects : dbCount, buckets: cloudflare ? cloudflare.storage.buckets : []},
      operations: cloudflare ? cloudflare.operations : null,
      files: {count: dbCount, bytes: dbBytes, by_type: stats},
      estimated_cost_usd: _estimateCost(storageBytes, classA, classB),
      updated_at: new Date().toISOString(),
    },
  };

  cache.set(params.userId, {expiresAt: Date.now() + config.CACHE.TIMEOUTS.USAGE, value: result});

  return result;
}

async function _getCloudflareUsage(period: {start: string; end: string}): Promise<CloudflareUsage> {
  let response = await fetch(config.CLOUDFLARE.GRAPHQL_URL, {
    method: 'POST',
    headers: {Authorization: `Bearer ${config.CLOUDFLARE.API_TOKEN}`, 'Content-Type': 'application/json'},
    body: JSON.stringify({query: QUERY, variables: {accountTag: config.CLOUDFLARE.ACCOUNT_ID, start: period.start, end: period.end}}),
  });

  let json = (await response.json()) as {
    data?: {
      viewer: {
        accounts: {
          r2OperationsAdaptiveGroups: {sum: {requests: number}; dimensions: {actionType: string}}[];
          r2StorageAdaptiveGroups: {max: {objectCount: number; payloadSize: number; metadataSize: number}; dimensions: {datetime: string; bucketName: string}}[];
        }[];
      };
    };
    errors?: {message: string}[] | null;
  };

  if (json.errors && json.errors.length) {
    throw new Error(json.errors.map((e) => e.message).join('; '));
  }

  let account = json.data?.viewer.accounts[0];

  if (!account) {
    throw new Error('Cloudflare account not found for this token');
  }

  let latestByBucket = new Map<string, {name: string; bytes: number; objects: number}>();

  for (let row of account.r2StorageAdaptiveGroups) {
    if (!latestByBucket.has(row.dimensions.bucketName)) {
      latestByBucket.set(row.dimensions.bucketName, {name: row.dimensions.bucketName, bytes: row.max.payloadSize + row.max.metadataSize, objects: row.max.objectCount});
    }
  }

  let buckets = [...latestByBucket.values()];
  let operations = {class_a: 0, class_b: 0, free: 0, by_action: [] as {action: string; requests: number}[]};

  for (let row of account.r2OperationsAdaptiveGroups) {
    let action = row.dimensions.actionType;
    let requests = row.sum.requests;

    FREE_OPS.has(action) ? (operations.free += requests) : CLASS_A.has(action) ? (operations.class_a += requests) : (operations.class_b += requests);
    operations.by_action.push({action, requests});
  }

  operations.by_action.sort((a, b) => b.requests - a.requests);

  return {
    storage: {bytes: buckets.reduce((sum, b) => sum + b.bytes, 0), objects: buckets.reduce((sum, b) => sum + b.objects, 0), buckets},
    operations,
  };
}

function _estimateCost(storageBytes: number, classA: number | null, classB: number | null): number {
  let storageGb = Math.max(0, storageBytes - config.FREE_TIER.STORAGE_BYTES) / (1024 * 1024 * 1024);
  let overA = Math.max(0, (classA || 0) - config.FREE_TIER.CLASS_A_OPS) / 1e6;
  let overB = Math.max(0, (classB || 0) - config.FREE_TIER.CLASS_B_OPS) / 1e6;

  return Number((storageGb * config.PRICING.STORAGE_PER_GB_MONTH + overA * config.PRICING.CLASS_A_PER_MILLION + overB * config.PRICING.CLASS_B_PER_MILLION).toFixed(2));
}
