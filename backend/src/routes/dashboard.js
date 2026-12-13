import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';

export function createDashboardRouter(db) {
  const router = Router();

  router.get('/summary', requireAuth, (req, res) => {
    const { role, branchId, sub } = req.user;

    if (role === 'admin' || role === 'branch') {
      const isBranch = role === 'branch';
      const admissionsCount = isBranch
        ? db.prepare('SELECT COUNT(*) AS count FROM admissions WHERE branch_id = ?').get(branchId).count
        : db.prepare('SELECT COUNT(*) AS count FROM admissions').get().count;

      const pendingCount = isBranch
        ? db.prepare("SELECT COUNT(*) AS count FROM admissions WHERE branch_id = ? AND status = 'pending'").get(branchId).count
        : db.prepare("SELECT COUNT(*) AS count FROM admissions WHERE status = 'pending'").get().count;

      const enrolledCount = isBranch
        ? db.prepare("SELECT COUNT(*) AS count FROM admissions WHERE branch_id = ? AND status = 'enrolled'").get(branchId).count
        : db.prepare("SELECT COUNT(*) AS count FROM admissions WHERE status = 'enrolled'").get().count;

      let enquiriesCount = 0;
      if (isBranch) {
        const branchRow = db.prepare('SELECT name FROM branches WHERE id = ?').get(branchId);
        enquiriesCount = db.prepare(`
          SELECT COUNT(*) AS count FROM enquiries
          WHERE branch IS NULL OR branch = '' OR LOWER(branch) = LOWER(?)
        `).get(branchRow?.name || '').count;
      } else {
        enquiriesCount = db.prepare('SELECT COUNT(*) AS count FROM enquiries').get().count;
      }

      const branchCount = isBranch ? 1 : db.prepare('SELECT COUNT(*) AS count FROM branches').get().count;

      return res.json({
        role,
        metrics: [
          { label: 'Total Admissions', value: admissionsCount },
          { label: 'Pending Review', value: pendingCount },
          { label: 'Enrolled Students', value: enrolledCount },
          { label: 'Contact Enquiries', value: enquiriesCount },
          { label: 'Active Branches', value: branchCount },
        ],
      });
    }

    if (role === 'master') {
      const branchStudents = db
        .prepare('SELECT COUNT(*) AS count FROM admissions WHERE branch_id = ?')
        .get(branchId).count;

      return res.json({
        role,
        metrics: [
          { label: 'Assigned Branch', value: req.user.branchName || branchId },
          { label: 'Specialty', value: req.user.course || 'Performing Arts' },
          { label: 'Branch Admissions', value: branchStudents },
        ],
      });
    }

    // Student or Parent
    const user = db.prepare(`
      SELECT u.*, b.name AS branch_name, b.timings AS branch_timings, b.phone AS branch_phone
      FROM users u
      LEFT JOIN branches b ON b.id = u.branch_id
      WHERE u.id = ?
    `).get(sub);

    return res.json({
      role,
      metrics: [
        { label: 'Branch', value: user?.branch_name || 'Bhimadolu' },
        { label: 'Programme', value: user?.course || 'Kuchipudi' },
        { label: 'Current Level', value: 'Intermediate' },
        { label: 'Timings', value: user?.branch_timings || 'Mon – Sun · 10 AM – 8 PM' },
      ],
    });
  });

  return router;
}
