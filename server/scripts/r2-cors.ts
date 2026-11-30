import { PutBucketCorsCommand } from '@aws-sdk/client-s3';

import { config } from '../src/config.js';
import { s3 } from '../src/lib/storage.js';

const origins = (process.env.CORS_ORIGINS ?? '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

if (!origins.length) {
  console.error(
    'Set CORS_ORIGINS, e.g. CORS_ORIGINS=https://files.example.com,http://localhost:5173',
  );
  process.exit(1);
}

await s3.send(
  new PutBucketCorsCommand({
    Bucket: config.r2.bucket,
    CORSConfiguration: {
      CORSRules: [
        {
          AllowedOrigins: origins,
          AllowedMethods: ['GET', 'PUT', 'HEAD'],
          AllowedHeaders: ['*'],
          ExposeHeaders: ['ETag'],
          MaxAgeSeconds: 3600,
        },
      ],
    },
  }),
);

console.log(`CORS set on bucket ${config.r2.bucket} for: ${origins.join(', ')}`);
