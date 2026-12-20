import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';

const VALID_STATUSES = ['new', 'contacted', 'resolved'];

export function createEnquiriesRouter(pool) {
  const router = Router();

  router.post('/', async (req, res, next) => {
    try {
      const body = req.body || {};
      const name = String(body.name || '').trim();
      const phone = String(body.phone || '').trim();
      const branch = String(body.branch || '').trim() || null;
      const message = String(body.message || '').trim();

      if (!name || !phone || !message) {
        return res.status(400).json({ error: 'Name, phone number and message are required' });
      }

      const result = await pool.query(
        `INSERT INTO enquiries (name, phone, branch, message, status)
         VALUES ($1, $2, $3, $4, 'new')
         RETURNING id, name, phone, branch, message, status, created_at`,
        [name, phone, branch, message]
      );

      const row = result.rows[0];
      return res.status(201).json({
        enquiry: {
          id: row.id,
          name: row.name,
          phone: row.phone,
          branch: row.branch,
          message: row.message,
          status: row.status,
          createdAt: row.created_at,
        },
      });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/', requireAuth, requireRole('super_admin', 'branch_admin'), async (req, res, next) => {
    try {
      if (req.user.role === 'branch_admin' && req.user.branchId) {
        const bRes = await pool.query('SELECT name FROM branches WHERE id = $1', [req.user.branchId]);
        const branchName = bRes.rows[0]?.name || '';
        const rowsRes = await pool.query(
          `SELECT * FROM enquiries
           WHERE branch IS NULL OR branch = '' OR LOWER(branch) = LOWER($1)
           ORDER BY id DESC
           LIMIT 100`,
          [branchName]
        );
        return res.json({ enquiries: rowsRes.rows });
      }

      const rowsRes = await pool.query('SELECT * FROM enquiries ORDER BY id DESC LIMIT 100');
      return res.json({ enquiries: rowsRes.rows });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/:id/status', requireAuth, requireRole('super_admin', 'branch_admin'), async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const status = String(req.body?.status || '').trim();
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid enquiry id' });
      }
      if (!VALID_STATUSES.includes(status)) {
        return res.status(400).json({ error: 'Invalid enquiry status' });
      }

      const upd = await pool.query('UPDATE enquiries SET status = $1 WHERE id = $2 RETURNING id', [status, id]);
      if (upd.rowCount === 0) {
        return res.status(404).json({ error: 'Enquiry not found' });
      }

      return res.json({ ok: true, id, status });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
