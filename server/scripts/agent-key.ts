import {createApiKey} from '../src/services/apiKeys.js';

import * as usersModel from '../src/models/users.js';

import {db} from '../src/configs/db.js';

let args = process.argv.slice(2);
let option = (name: string, fallback = '') => {
  let index = args.indexOf(`--${name}`);

  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};

let name = option('name', 'Coding agent');
let scope = option('scope', 'full');
let email = option('email', process.env.ADMIN_EMAIL || '');
let url = option('url', `http://localhost:${process.env.PORT || 3000}`);

try {
  let user = email ? await usersModel.getUser({email, active: true}) : null;

  if (!user) {
    console.error(`No account found${email ? ` for ${email}` : ''}. Start the server once so it creates the first account, or pass --email.`);
    process.exitCode = 1;
  } else {
    let result = await createApiKey({userId: user.id, name, scope});
    let key = (result.data as {api_key: {key: string}}).api_key.key;

    console.log(`Agent key "${name}" (${scope}) created for ${user.email}. It is shown only once.\n`);
    console.log(`OPEN_DRIVE_URL=${url}`);
    console.log(`OPEN_DRIVE_KEY=${key}`);
  }
} catch (err) {
  console.error('Could not create the key:', (err as Error).message);
  process.exitCode = 1;
} finally {
  await db.destroy();
}
