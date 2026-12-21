import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { env } from '../config/env.js';
import { createPool, withTransaction } from './pool.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

export const INITIAL_BRANCHES = [
  { name: 'Bhimadolu', baseCode: 1000 },
  { name: 'Dwaraka Tirumala', baseCode: 2000 },
  { name: 'Pulla', baseCode: 3000 },
  { name: 'Narayanapuram', baseCode: 4000 },
  { name: 'Gundugolanu', baseCode: 5000 },
];

export async function runMigrations(pool) {
  const migrationFiles = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const typeStatements = [];
  const schemaStatements = [];

  for (const file of migrationFiles) {
    const rawSql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
    const cleanedSql = rawSql
      .split(/\r?\n/)
      .filter((line) => !line.trimStart().startsWith('--'))
      .join('\n');
    const statements = cleanedSql
      .split(/;\s*(?:\r?\n|$)/)
      .map((s) => s.trim())
      .filter(Boolean);

    for (const stmt of statements) {
      if (/^CREATE TYPE\b/i.test(stmt)) {
        typeStatements.push(stmt);
      } else {
        schemaStatements.push(stmt);
      }
    }
  }

  for (const stmt of typeStatements) {
    try {
      await pool.query(stmt);
    } catch (err) {
      if (err?.code !== '42710' && !/already exists/i.test(err?.message || '')) {
        throw err;
      }
    }
  }

  await withTransaction(pool, async (client) => {
    for (const stmt of schemaStatements) {
      await client.query(stmt);
    }

    const colCheck = await client.query(
      `SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'last_login_at'`
    );
    if (colCheck.rowCount === 0) {
      await client.query(`ALTER TABLE users ADD COLUMN last_login_at TIMESTAMPTZ`);
    }

    const missingNameRes = await client.query(
      `SELECT sp.user_id, u.full_name
       FROM student_profiles sp
       JOIN users u ON u.id = sp.user_id
       WHERE sp.student_name IS NULL`
    );
    for (const r of missingNameRes.rows) {
      await client.query(
        `UPDATE student_profiles SET student_name = $1 WHERE user_id = $2`,
        [r.full_name, r.user_id]
      );
    }

    for (const b of INITIAL_BRANCHES) {
      await client.query(
        `INSERT INTO branches (name, base_code, is_active)
         VALUES ($1, $2, TRUE)
         ON CONFLICT (base_code) DO UPDATE SET name = EXCLUDED.name`,
        [b.name, b.baseCode]
      );
    }
  });
}

export async function ensureDatabaseExists(databaseUrl = env.databaseUrl) {
  if (!databaseUrl) return false;
  let parsed;
  try {
    parsed = new URL(databaseUrl);
  } catch {
    return false;
  }
  const dbName = decodeURIComponent(parsed.pathname.replace(/^\//, '')).trim();
  if (!dbName || dbName === 'postgres' || !/^[A-Za-z0-9_]+$/.test(dbName)) {
    return false;
  }

  parsed.pathname = '/postgres';
  const adminPool = createPool({ databaseUrl: parsed.toString() });
  try {
    const exists = await adminPool.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
    if (exists.rowCount === 0) {
      await adminPool.query(`CREATE DATABASE "${dbName}"`);
      console.log(`Created PostgreSQL database "${dbName}".`);
    }
    return true;
  } finally {
    await adminPool.end().catch(() => {});
  }
}

export async function runMigrationsWithCreate(pool, databaseUrl = env.databaseUrl) {
  try {
    await runMigrations(pool);
  } catch (err) {
    if (err?.code === '3D000') {
      const created = await ensureDatabaseExists(databaseUrl);
      if (created) {
        await runMigrations(pool);
        return;
      }
    }
    throw err;
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const pool = createPool();
  runMigrationsWithCreate(pool)
    .then(() => {
      console.log('Migrations and 5 branch seeds completed.');
      return pool.end();
    })
    .catch(async (err) => {
      console.error('Migration failed:', err);
      await pool.end().catch(() => {});
      process.exit(1);
    });
}
