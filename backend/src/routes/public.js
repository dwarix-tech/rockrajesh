import { Router } from 'express';

export function createHealthRouter(db) {
  const router = Router();
  router.get('/health', (_req, res) => {
    const row = db.prepare('SELECT COUNT(*) AS count FROM branches').get();
    res.json({
      ok: true,
      service: 'rock-rajesh-academy-api',
      db: 'sqlite',
      branches: row.count,
    });
  });
  return router;
}

export function createPublicRouter(db) {
  const router = Router();
  router.get('/branches', (_req, res) => {
    const rows = db.prepare('SELECT * FROM branches ORDER BY rowid ASC').all();
    res.json({ branches: rows });
  });
  return router;
}
