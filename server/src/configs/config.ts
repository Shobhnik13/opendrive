'use strict';

import fs from 'node:fs';
import path from 'node:path';

function required(name: string): string {
  let value = process.env[name];

  if (!value) {
    throw new Error(`Missing environment variable ${name}`);
  }

  return value;
}

const MB = 1024 * 1024;

const GB = 1024 * MB;

export const config = {
  NODE_ENV: `${process.env.NODE_ENV || 'development'}`,
  PORT: parseInt(process.env.PORT || '3000'),
  DATABASE_URL: required('DATABASE_URL'),
  AUTH: {
    JWT_SECRET: required('JWT_SECRET'),
    JWT_TTL_SECONDS: 7 * 24 * 3600,
    COOKIE_NAME: 'opendrive_session',
    MIN_PASSWORD_LENGTH: 8,
    ADMIN_EMAIL: process.env.ADMIN_EMAIL || '',
    ADMIN_PASSWORD: process.env.ADMIN_PASSWORD || '',
  },
  R2: {
    ACCOUNT_ID: required('R2_ACCOUNT_ID'),
    ACCESS_KEY_ID: required('R2_ACCESS_KEY_ID'),
    SECRET_ACCESS_KEY: required('R2_SECRET_ACCESS_KEY'),
    BUCKET: required('R2_BUCKET'),
    MULTIPART_THRESHOLD: 100 * MB,
    MIN_PART_SIZE: 16 * MB,
    MAX_PARTS: 10000,
    MAX_OBJECT_BYTES: 4995 * GB,
    UPLOAD_URL_TTL: 6 * 3600,
    VIEW_URL_TTL: 6 * 3600,
  },
  CLOUDFLARE: {
    API_TOKEN: process.env.CF_API_TOKEN || '',
    ACCOUNT_ID: process.env.CF_ACCOUNT_ID || process.env.R2_ACCOUNT_ID || '',
    GRAPHQL_URL: 'https://api.cloudflare.com/client/v4/graphql',
  },
  FREE_TIER: {
    STORAGE_BYTES: 10 * GB,
    CLASS_A_OPS: 1_000_000,
    CLASS_B_OPS: 10_000_000,
  },
  PRICING: {
    STORAGE_PER_GB_MONTH: 0.015,
    CLASS_A_PER_MILLION: 4.5,
    CLASS_B_PER_MILLION: 0.36,
  },
  MCP: {
    PACKAGE: 'open-drive-mcp',
    LOCAL_ENTRY: path.resolve(import.meta.dirname, '../../../mcp/dist/index.js'),
    LOCAL_ENTRY_EXISTS: fs.existsSync(path.resolve(import.meta.dirname, '../../../mcp/dist/index.js')),
  },
  CACHE: {
    TIMEOUTS: {
      USAGE: 5 * 60 * 1000,
    },
  },
};
