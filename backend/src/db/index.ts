import { neon } from '@neondatabase/serverless';
import { drizzle, NeonHttpDatabase } from 'drizzle-orm/neon-http';
import * as schema from './schema';

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super(
      'DATABASE_URL is not configured. Add your Neon PostgreSQL connection string to .env and restart the server.'
    );
    this.name = 'DatabaseNotConfiguredError';
  }
}

let cachedDb: NeonHttpDatabase<typeof schema> | null = null;

export function isDatabaseConfigured(): boolean {
  const url = process.env.DATABASE_URL?.trim();
  return Boolean(url && (url.startsWith('postgres://') || url.startsWith('postgresql://')));
}

export function getDb(): NeonHttpDatabase<typeof schema> {
  if (!isDatabaseConfigured()) {
    throw new DatabaseNotConfiguredError();
  }
  if (!cachedDb) {
    const sql = neon(process.env.DATABASE_URL!.trim());
    cachedDb = drizzle(sql, { schema });
  }
  return cachedDb;
}

export { schema };
