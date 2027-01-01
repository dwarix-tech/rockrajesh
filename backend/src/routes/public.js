import { Router } from 'express';

export function createHealthRouter(pool) {
  const router = Router();
  router.get('/ping', (_req, res) => {
    res.json({
      ok: true,
      service: 'rock-rajesh-academy-api',
      ts: Date.now(),
    });
  });

  router.get('/health', async (_req, res, next) => {
    try {
      const result = await pool.query('SELECT COUNT(*)::int AS count FROM branches WHERE is_active = TRUE');
      res.json({
        ok: true,
        service: 'rock-rajesh-academy-api',
        db: 'postgresql',
        branches: result.rows[0]?.count ?? 0,
      });
    } catch (err) {
      next(err);
    }
  });
  return router;
}

export function createPublicRouter(pool) {
  const router = Router();
  router.get('/branches', async (_req, res, next) => {
    try {
      const result = await pool.query(
        `SELECT id, name, base_code, is_active, created_at
         FROM branches
         WHERE is_active = TRUE
         ORDER BY base_code ASC`
      );
      res.json({ branches: result.rows });
    } catch (err) {
      next(err);
    }
  });
  return router;
}
