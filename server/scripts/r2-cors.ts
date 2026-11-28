import {PutBucketCorsCommand} from '@aws-sdk/client-s3';

import {client} from '../src/services/storage.js';

import {config} from '../src/configs/config.js';

let origins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

if (!origins.length) {
  console.error('Set CORS_ORIGINS, e.g. CORS_ORIGINS=https://files.example.com,http://localhost:5173');
  process.exit(1);
}

await client.send(
  new PutBucketCorsCommand({
    Bucket: config.R2.BUCKET,
    CORSConfiguration: {
      CORSRules: [{AllowedOrigins: origins, AllowedMethods: ['GET', 'PUT', 'HEAD'], AllowedHeaders: ['*'], ExposeHeaders: ['ETag'], MaxAgeSeconds: 3600}],
    },
  }),
);

console.log(`CORS set on bucket ${config.R2.BUCKET} for: ${origins.join(', ')}`);
