import { pathToFileURL } from 'node:url';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { createPool, withTransaction } from './pool.js';
import { runMigrationsWithCreate } from './migrate.js';

export async function seedSuperAdmin(pool, seed = env.seedAdmin) {
  const mobile = String(seed?.mobile || '').trim();
  const email = String(seed?.email || '').trim().toLowerCase() || null;
  const password = String(seed?.password || '');
  const fullName = String(seed?.name || 'Rock Rajesh Dance Master').trim();

  if (!mobile || !password) {
    throw new Error('SEED_ADMIN_MOBILE and SEED_ADMIN_PASSWORD are required to seed super_admin');
  }

  return withTransaction(pool, async (client) => {
    const existing = await client.query(
      `SELECT id, academy_id, role, mobile_number, email
       FROM users
       WHERE mobile_number = $1 OR ($2::text IS NOT NULL AND LOWER(email) = LOWER($2))
       LIMIT 1`,
      [mobile, email]
    );
    if (existing.rowCount > 0) {
      const existingUser = existing.rows[0];
      if (existingUser.role === 'super_admin') {
        const passwordHash = await bcrypt.hash(password, 12);
        const updatedRes = await client.query(
          `UPDATE users
           SET full_name = $1, password_hash = $2, status = 'active', updated_at = NOW()
           WHERE id = $3
           RETURNING id, academy_id, role, full_name, mobile_number, email, status`,
          [fullName, passwordHash, existingUser.id]
        );
        return { created: false, updated: true, user: updatedRes.rows[0] };
      }
      return { created: false, updated: false, user: existingUser };
    }

    const year = new Date().getFullYear();
    const countRes = await client.query(`SELECT COUNT(*)::int AS cnt FROM users WHERE role = 'super_admin'`);
    const nextNum = Number(countRes.rows[0]?.cnt || 0) + 1;
    const academyId = `RRA${year}SA${String(nextNum).padStart(2, '0')}`;
    const passwordHash = await bcrypt.hash(password, 12);

    const insertRes = await client.query(
      `INSERT INTO users (
         academy_id, role, branch_id, full_name, mobile_number, email, password_hash, status
       ) VALUES ($1, 'super_admin', NULL, $2, $3, $4, $5, 'active')
       RETURNING id, academy_id, role, full_name, mobile_number, email, status`,
      [academyId, fullName, mobile, email, passwordHash]
    );
    return { created: true, user: insertRes.rows[0] };
  });
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const pool = createPool();
  runMigrationsWithCreate(pool)
    .then(() => seedSuperAdmin(pool))
    .then(({ created, updated, user }) => {
      console.log(
        created
          ? `Seeded super_admin (${user.academy_id} / ${user.email || user.mobile_number}).`
          : updated
            ? `Updated existing super_admin (${user.academy_id} / ${user.email || user.mobile_number}).`
            : `Super admin already exists (${user.academy_id}).`
      );
      return pool.end();
    })
    .catch(async (err) => {
      console.error('Seed failed:', err);
      await pool.end().catch(() => {});
      process.exit(1);
    });
}
