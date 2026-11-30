import { config } from '../../config.js';
import { getCategoryStats } from '../files/files.repository.js';
import { fetchCloudflareUsage, type CloudflareUsage } from './cloudflare.js';

export type Usage = Awaited<ReturnType<typeof buildUsage>>;

const cache = new Map<number, { expiresAt: number; usage: Usage }>();

/** This month's usage. Cached per user for a few minutes, since Cloudflare's API is slow. */
export async function getUsage(userId: number, refresh = false): Promise<Usage> {
  const cached = cache.get(userId);

  if (!refresh && cached && cached.expiresAt > Date.now()) {
    return cached.usage;
  }

  const usage = await buildUsage(userId);

  cache.set(userId, { expiresAt: Date.now() + config.usageCacheMs, usage });

  return usage;
}

async function buildUsage(userId: number) {
  const now = new Date();
  const period = {
    start: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)),
    end: now,
  };

  const stats = await getCategoryStats(userId);
  const dbBytes = stats.reduce((sum, row) => sum + row.bytes, 0);
  const dbCount = stats.reduce((sum, row) => sum + row.count, 0);

  let cloudflare: CloudflareUsage | null = null;
  let cloudflareError: string | null = null;

  if (config.cloudflare.apiToken) {
    try {
      cloudflare = await fetchCloudflareUsage(period);
    } catch (error) {
      cloudflareError =
        error instanceof Error ? error.message : 'Cloudflare analytics request failed';
    }
  }

  const storageBytes = cloudflare?.storage.bytes ?? dbBytes;

  return {
    period,
    source: cloudflare ? ('cloudflare' as const) : ('database' as const),
    cloudflare_configured: Boolean(config.cloudflare.apiToken),
    cloudflare_error: cloudflareError,
    limits: {
      storage_bytes: config.freeTier.storageBytes,
      class_a_ops: config.freeTier.classAOps,
      class_b_ops: config.freeTier.classBOps,
    },
    storage: {
      bytes: storageBytes,
      objects: cloudflare?.storage.objects ?? dbCount,
      buckets: cloudflare?.storage.buckets ?? [],
    },
    operations: cloudflare?.operations ?? null,
    files: { count: dbCount, bytes: dbBytes, by_type: stats },
    estimated_cost_usd: estimateCost(
      storageBytes,
      cloudflare?.operations.class_a ?? 0,
      cloudflare?.operations.class_b ?? 0,
    ),
    updated_at: now,
  };
}

/** What this month would cost beyond the free tier, in USD. */
function estimateCost(storageBytes: number, classA: number, classB: number): number {
  const { freeTier, pricing } = config;
  const extraGb = Math.max(0, storageBytes - freeTier.storageBytes) / 1024 ** 3;
  const extraClassA = Math.max(0, classA - freeTier.classAOps) / 1e6;
  const extraClassB = Math.max(0, classB - freeTier.classBOps) / 1e6;

  const cost =
    extraGb * pricing.storagePerGbMonth +
    extraClassA * pricing.classAPerMillion +
    extraClassB * pricing.classBPerMillion;

  return Number(cost.toFixed(2));
}
