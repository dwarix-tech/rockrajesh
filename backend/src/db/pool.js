import pg from 'pg';
import { env } from '../config/env.js';

const { Pool } = pg;

export function createPool(options = {}) {
  const connectionString = options.databaseUrl ?? env.databaseUrl;
  if (!connectionString) {
    throw new Error('DATABASE_URL environment variable is required');
  }
  const useSsl = options.ssl ?? (env.databaseSsl || /sslmode=require/i.test(connectionString));
  return new Pool({
    connectionString,
    ssl: useSsl ? { rejectUnauthorized: false } : false,
  });
}

export async function withTransaction(pool, work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Ignore rollback errors after failed connection/query
    }
    throw err;
  } finally {
    client.release();
  }
}
