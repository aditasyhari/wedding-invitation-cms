import { createClient, type Client } from '@libsql/client/web';
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql';
import { resolveEnv, type RuntimeEnvSource } from '../lib/env';
import * as schema from './schema';

export type Database = LibSQLDatabase<typeof schema>;

type CachedConnection = {
  client: Client;
  db: Database;
};

const connections = new Map<string, CachedConnection>();

/**
 * Returns a Drizzle client backed by the libSQL HTTP (web) driver.
 * The web driver is the only driver safe for the Cloudflare Workers runtime:
 * no native bindings and no filesystem access.
 */
export function getDb(envSource?: RuntimeEnvSource): Database {
  const env = resolveEnv(envSource);
  const url = env.TURSO_DATABASE_URL;

  if (!url) {
    throw new Error(
      'TURSO_DATABASE_URL is not configured. Add it to .env (local) or to the Cloudflare Pages environment variables.',
    );
  }

  const cacheKey = `${url}::${env.TURSO_AUTH_TOKEN ?? 'anonymous'}`;
  const cached = connections.get(cacheKey);
  if (cached) return cached.db;

  const client = createClient({
    url,
    authToken: env.TURSO_AUTH_TOKEN,
  });

  const db = drizzle(client, { schema });
  connections.set(cacheKey, { client, db });
  return db;
}
