import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';

const VALID_STATUSES = ['new', 'contacted', 'resolved'];

export function createEnquiriesRouter(db) {
  const router = Router();

  router.post('/', (req, res) => {
    const body = req.body || {};
    const name = String(body.name || '').trim();
    const phone = String(body.phone || '').trim();
    const branch = String(body.branch || '').trim() || null;
    const message = String(body.message || '').trim();

    if (!name || !phone || !message) {
      return res.status(400).json({ error: 'Name, phone number and message are required' });
    }

    const createdAt = new Date().toISOString();
    const result = db.prepare(`
      INSERT INTO enquiries (name, phone, branch, message, status, created_at)
      VALUES (?, ?, ?, ?, 'new', ?)
    `).run(name, phone, branch, message, createdAt);

    return res.status(201).json({
      enquiry: {
        id: Number(result.lastInsertRowid),
        name,
        phone,
        branch,
        message,
        status: 'new',
        createdAt,
      },
    });
  });

  router.get('/', requireAuth, requireRole('admin', 'branch'), (req, res) => {
    if (req.user.role === 'branch') {
      const branchRow = db.prepare('SELECT name FROM branches WHERE id = ?').get(req.user.branchId);
      const branchName = branchRow?.name || '';
      const rows = db.prepare(`
        SELECT * FROM enquiries
        WHERE branch IS NULL OR branch = '' OR LOWER(branch) = LOWER(?)
        ORDER BY id DESC
        LIMIT 100
      `).all(branchName);
      return res.json({ enquiries: rows });
    }

    const rows = db.prepare('SELECT * FROM enquiries ORDER BY id DESC LIMIT 100').all();
    return res.json({ enquiries: rows });
  });

  router.patch('/:id/status', requireAuth, requireRole('admin', 'branch'), (req, res) => {
    const id = Number(req.params.id);
    const status = String(req.body?.status || '').trim();
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid enquiry id' });
    }
    if (!VALID_STATUSES.includes(status)) {
      return res.status(400).json({ error: 'Invalid enquiry status' });
    }

    const existing = db.prepare('SELECT id FROM enquiries WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Enquiry not found' });
    }

    db.prepare('UPDATE enquiries SET status = ? WHERE id = ?').run(status, id);
    return res.json({ ok: true, id, status });
  });

  return router;
}
