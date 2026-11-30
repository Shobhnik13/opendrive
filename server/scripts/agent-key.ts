import { parseArgs } from 'node:util';

import { config } from '../src/config.js';
import { db } from '../src/db.js';
import { createApiKey } from '../src/modules/api-keys/api-keys.service.js';
import { findActiveUserByEmail } from '../src/modules/auth/users.repository.js';

const { values } = parseArgs({
  options: {
    name: { type: 'string', default: 'Coding agent' },
    scope: { type: 'string', default: 'full' },
    email: { type: 'string', default: config.auth.adminEmail },
    url: { type: 'string', default: `http://localhost:${config.port}` },
  },
});

const { name, scope, email, url } = values;

try {
  if (scope !== 'full' && scope !== 'read') {
    throw new Error('--scope must be "full" or "read"');
  }

  const user = email ? await findActiveUserByEmail(email) : undefined;

  if (!user) {
    console.error(
      `No account found${email ? ` for ${email}` : ''}. Start the server once so it creates the first account, or pass --email.`,
    );
    process.exitCode = 1;
  } else {
    const { key } = await createApiKey(user.id, name, scope);

    console.log(
      `Agent key "${name}" (${scope}) created for ${user.email}. It is shown only once.\n`,
    );
    console.log(`OPEN_DRIVE_URL=${url}`);
    console.log(`OPEN_DRIVE_KEY=${key}`);
  }
} catch (error) {
  console.error('Could not create the key:', (error as Error).message);
  process.exitCode = 1;
} finally {
  await db.destroy();
}
