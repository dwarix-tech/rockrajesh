import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { removeUploadedFile } from '../middleware/upload.js';
import { nextAdmissionRef } from '../utils/refId.js';

const VALID_STATUSES = ['pending', 'approved', 'enrolled', 'rejected'];
const MOBILE_RE = /^[6-9]\d{9}$/;

export function createAdmissionsRouter(db, upload, uploadDir) {
  const router = Router();

  router.post('/', upload.single('photo'), (req, res) => {
    const body = req.body || {};
    const fullName = String(body.fullName || '').trim();
    const dob = String(body.dob || '').trim();
    const gender = String(body.gender || '').trim() || null;
    const parentName = String(body.parentName || '').trim();
    const relation = String(body.relation || '').trim() || null;
    const mobile = String(body.mobile || '').trim();
    const altMobile = String(body.altMobile || '').trim() || null;
    const email = String(body.email || '').trim() || null;
    const address = String(body.address || '').trim();
    const branchId = String(body.branch || '').trim();
    const course = String(body.course || '').trim();
    const notes = String(body.notes || '').trim() || null;
    const photoUrl = req.file ? `/uploads/${req.file.filename}` : null;

    const errors = {};
    if (!fullName) errors.fullName = 'Please enter the student’s full name';
    if (!dob) errors.dob = 'Date of birth is required';
    if (!parentName) errors.parentName = 'Parent / guardian name is required';
    if (!MOBILE_RE.test(mobile)) errors.mobile = 'Enter a valid 10-digit mobile number';
    if (!address) errors.address = 'Address is required';
    if (!branchId) errors.branch = 'Please select a branch';
    if (!course) errors.course = 'Please select a course';

    const branchRow = branchId
      ? db.prepare('SELECT id, name FROM branches WHERE id = ?').get(branchId)
      : null;
    if (branchId && !branchRow) {
      errors.branch = 'Selected branch was not found';
    }

    if (Object.keys(errors).length) {
      removeUploadedFile(uploadDir, photoUrl);
      return res.status(400).json({ error: 'Validation failed', fields: errors });
    }

    const refNo = nextAdmissionRef(db);
    const createdAt = new Date().toISOString();

    const result = db.prepare(`
      INSERT INTO admissions (
        ref_no, full_name, dob, gender, parent_name, relation,
        mobile, alt_mobile, email, address, branch_id, course,
        notes, photo_url, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
    `).run(
      refNo, fullName, dob, gender, parentName, relation,
      mobile, altMobile, email, address, branchRow.id, course,
      notes, photoUrl, createdAt
    );

    return res.status(201).json({
      admission: {
        id: Number(result.lastInsertRowid),
        refNo,
        fullName,
        branchId: branchRow.id,
        branchName: branchRow.name,
        course,
        photoUrl,
        status: 'pending',
        createdAt,
      },
    });
  });

  router.get('/', requireAuth, requireRole('admin', 'branch'), (req, res) => {
    const isBranchAdmin = req.user.role === 'branch';
    const sql = `
      SELECT a.*, b.name AS branch_name
      FROM admissions a
      JOIN branches b ON b.id = a.branch_id
      ${isBranchAdmin ? 'WHERE a.branch_id = ?' : ''}
      ORDER BY a.id DESC
      LIMIT 100
    `;
    const rows = isBranchAdmin
      ? db.prepare(sql).all(req.user.branchId)
      : db.prepare(sql).all();
    res.json({ admissions: rows });
  });

  router.patch('/:id/status', requireAuth, requireRole('admin', 'branch'), (req, res) => {
    const id = Number(req.params.id);
    const status = String(req.body?.status || '').trim();
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid admission id' });
    }
    if (!VALID_STATUSES.includes(status)) {
      return res.status(400).json({ error: 'Invalid admission status' });
    }

    const existing = db.prepare('SELECT id, branch_id FROM admissions WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Admission record not found' });
    }
    if (req.user.role === 'branch' && existing.branch_id !== req.user.branchId) {
      return res.status(403).json({ error: 'Cannot modify admissions for another branch' });
    }

    db.prepare('UPDATE admissions SET status = ? WHERE id = ?').run(status, id);
    return res.json({ ok: true, id, status });
  });

  return router;
}
