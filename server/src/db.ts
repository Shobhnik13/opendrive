import knex from 'knex';
import pg from 'pg';

import { config } from './config.js';

// File sizes are BIGINT. They fit in a JS number, so return numbers instead of strings.
pg.types.setTypeParser(pg.types.builtins.INT8, (value) => Number(value));

export const db = knex({
  client: 'pg',
  connection: config.databaseUrl,
  pool: { min: 0, max: 10 },
});

/** Drops keys whose value is undefined, so the object can be passed to a knex `where`. */
export function definedOnly<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(value).filter(([, entry]) => entry !== undefined),
  ) as Partial<T>;
}
