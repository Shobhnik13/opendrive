import { createApp } from './app.js';
import { config } from './config.js';
import { db } from './db.js';
import { ensureFirstAccount } from './modules/auth/auth.service.js';

try {
  await db.raw('SELECT 1');
  console.log('Database connected');
  await ensureFirstAccount();
} catch (error) {
  console.error('Database check failed:', (error as Error).message);
}

createApp().listen(config.port, () => {
  console.log(`Server listening on http://localhost:${config.port}`);
});
