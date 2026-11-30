import fs from 'node:fs';
import path from 'node:path';

import { z } from 'zod';

const MB = 1024 ** 2;
const GB = 1024 ** 3;

const envSchema = z.object({
  NODE_ENV: z.string().default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(1),
  ADMIN_EMAIL: z.string().optional(),
  ADMIN_PASSWORD: z.string().optional(),
  R2_ACCOUNT_ID: z.string().min(1),
  R2_ACCESS_KEY_ID: z.string().min(1),
  R2_SECRET_ACCESS_KEY: z.string().min(1),
  R2_BUCKET: z.string().min(1),
  CF_API_TOKEN: z.string().optional(),
  CF_ACCOUNT_ID: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const missing = parsed.error.issues.map((issue) => issue.path.join('.')).join(', ');
  console.error(`Missing or invalid environment variables: ${missing}. See .env.example.`);
  process.exit(1);
}

const env = parsed.data;

const mcpEntry = path.resolve(import.meta.dirname, '../../mcp/dist/index.js');

export const config = {
  isProduction: env.NODE_ENV === 'production',
  port: env.PORT,
  databaseUrl: env.DATABASE_URL,

  auth: {
    jwtSecret: env.JWT_SECRET,
    sessionTtlSeconds: 7 * 24 * 3600,
    cookieName: 'opendrive_session',
    adminEmail: env.ADMIN_EMAIL?.trim().toLowerCase() || '',
    adminPassword: env.ADMIN_PASSWORD || '',
  },

  r2: {
    accountId: env.R2_ACCOUNT_ID,
    accessKeyId: env.R2_ACCESS_KEY_ID,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY,
    bucket: env.R2_BUCKET,
    multipartThreshold: 100 * MB,
    minPartSize: 16 * MB,
    maxParts: 10_000,
    maxObjectBytes: 4995 * GB,
    uploadUrlTtlSeconds: 6 * 3600,
    viewUrlTtlSeconds: 6 * 3600,
  },

  cloudflare: {
    apiToken: env.CF_API_TOKEN || '',
    accountId: env.CF_ACCOUNT_ID || env.R2_ACCOUNT_ID,
    graphqlUrl: 'https://api.cloudflare.com/client/v4/graphql',
  },

  freeTier: {
    storageBytes: 10 * GB,
    classAOps: 1_000_000,
    classBOps: 10_000_000,
  },

  pricing: {
    storagePerGbMonth: 0.015,
    classAPerMillion: 4.5,
    classBPerMillion: 0.36,
  },

  usageCacheMs: 5 * 60 * 1000,

  /** Path to the built MCP server, shown in agent setup lines when it exists on this machine. */
  mcpEntry: fs.existsSync(mcpEntry) ? mcpEntry : null,

  webDist: path.resolve(import.meta.dirname, '../../web/dist'),
};
