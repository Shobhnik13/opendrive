import fs from 'node:fs';
import path from 'node:path';

import { db } from '../src/db.js';

const sql = fs.readFileSync(path.resolve(import.meta.dirname, '../db/schema.sql'), 'utf8');

try {
  await db.raw(sql);
  console.log('Schema applied');
} catch (error) {
  console.error('Schema failed:', (error as Error).message);
  process.exitCode = 1;
} finally {
  await db.destroy();
}
