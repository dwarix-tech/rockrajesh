import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { cleanOptionalText } from '../utils/users.js';

export function createMasterRouter(pool) {
  const router = Router();

  router.use(requireAuth, requireRole('master', 'super_admin'));

  // Master Portal Overview
  router.get('/dashboard', async (req, res, next) => {
    try {
      const masterId = Number(req.user.sub);

      const userRes = await pool.query(
        `SELECT u.id, u.academy_id, u.role, u.branch_id, u.full_name, u.mobile_number,
                u.email, u.photo_url, u.status, u.created_at,
                b.name AS branch_name, b.base_code AS branch_code,
                mp.specialization, mp.monthly_salary, mp.joining_date
         FROM users u
         LEFT JOIN branches b ON b.id = u.branch_id
         LEFT JOIN master_profiles mp ON mp.user_id = u.id
         WHERE u.id = $1
         LIMIT 1`,
        [masterId]
      );
      const master = userRes.rows[0];
      if (!master) {
        return res.status(404).json({ error: 'Master account not found' });
      }

      const branchId = master.branch_id ? Number(master.branch_id) : null;

      // Branch students under supervision
      const studentsRes = branchId
        ? await pool.query(
            `SELECT u.id, u.academy_id, u.full_name, u.mobile_number, u.photo_url, u.status, u.created_at,
                    sp.guardian_name, sp.guardian_rel
             FROM users u
             LEFT JOIN student_profiles sp ON sp.user_id = u.id
             WHERE u.role = 'student_parent' AND u.branch_id = $1
             ORDER BY u.id DESC`,
            [branchId]
          )
        : { rows: [] };

      // Master attendance logs (all recent + compute monthly days/hours in JS cleanly for Postgres & pg-mem)
      const logsRes = await pool.query(
        `SELECT id, work_date, punch_in_at, punch_out_at, notes, created_at
         FROM master_attendance_logs
         WHERE master_id = $1
         ORDER BY id DESC
         LIMIT 60`,
        [masterId]
      );

      const now = new Date();
      const monthPrefix = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
      const todayIso = now.toISOString().slice(0, 10);

      let monthlySeconds = 0;
      const monthlyDays = new Set();
      let openPunch = null;

      for (const row of logsRes.rows) {
        const workDateStr =
          row.work_date instanceof Date
            ? row.work_date.toISOString().slice(0, 10)
            : String(row.work_date || '').slice(0, 10);

        if (!row.punch_out_at && !openPunch) {
          openPunch = row;
        }
        if (workDateStr.startsWith(monthPrefix)) {
          monthlyDays.add(workDateStr);
          const start = new Date(row.punch_in_at).getTime();
          const end = row.punch_out_at ? new Date(row.punch_out_at).getTime() : Date.now();
          if (Number.isFinite(start) && Number.isFinite(end) && end > start) {
            monthlySeconds += Math.floor((end - start) / 1000);
          }
        }
      }

      const choreoRes = await pool.query(
        `SELECT id, title, category, progress_pct, students_count, created_at
         FROM master_choreographies
         WHERE master_id = $1
         ORDER BY id DESC`,
        [masterId]
      );

      const choreos = choreoRes.rows;
      const completedChoreos = choreos.filter((c) => Number(c.progress_pct) >= 100).length;
      const inProgressChoreos = choreos.filter((c) => Number(c.progress_pct) < 100).length;

      return res.json({
        master: {
          id: master.id,
          academyId: master.academy_id,
          role: master.role,
          branchId: master.branch_id,
          branchName: master.branch_name,
          branchCode: master.branch_code,
          fullName: master.full_name,
          mobileNumber: master.mobile_number,
          email: master.email,
          photoUrl: master.photo_url,
          status: master.status,
          specialization: master.specialization || 'Academy Instructor',
          monthlySalary: master.monthly_salary != null ? Number(master.monthly_salary) : null,
          joiningDate: master.joining_date ?? master.created_at,
        },
        summary: {
          monthlyDaysPresent: monthlyDays.size,
          monthlyHoursLogged: Math.round((monthlySeconds / 3600) * 10) / 10,
          totalStudents: studentsRes.rows.length,
          activeStudents: studentsRes.rows.filter((s) => s.status === 'active').length,
          totalChoreographies: choreos.length,
          completedChoreographies: completedChoreos,
          inProgressChoreographies: inProgressChoreos,
        },
        todayIso,
        openPunch: openPunch
          ? {
              id: openPunch.id,
              workDate: openPunch.work_date,
              punchInAt: openPunch.punch_in_at,
            }
          : null,
        attendanceLogs: logsRes.rows.map((l) => ({
          id: l.id,
          workDate: l.work_date,
          punchInAt: l.punch_in_at,
          punchOutAt: l.punch_out_at,
          notes: l.notes,
        })),
        students: studentsRes.rows.map((s) => ({
          id: s.id,
          academyId: s.academy_id,
          fullName: s.full_name,
          mobileNumber: s.mobile_number,
          photoUrl: s.photo_url,
          status: s.status,
          guardianName: s.guardian_name,
          createdAt: s.created_at,
        })),
        choreographies: choreos.map((c) => ({
          id: c.id,
          title: c.title,
          category: c.category,
          progressPct: Number(c.progress_pct),
          studentsCount: Number(c.students_count),
          createdAt: c.created_at,
        })),
      });
    } catch (err) {
      return next(err);
    }
  });

  // Daily Punch In (Start Duty)
  router.post('/attendance/punch-in', async (req, res, next) => {
    try {
      const masterId = Number(req.user.sub);
      const existing = await pool.query(
        `SELECT id, punch_in_at FROM master_attendance_logs
         WHERE master_id = $1 AND punch_out_at IS NULL
         ORDER BY id DESC LIMIT 1`,
        [masterId]
      );
      if (existing.rowCount > 0) {
        return res.status(409).json({ error: 'You are already punched in. Please punch out first.' });
      }

      const branchId = req.user.branchId ? Number(req.user.branchId) : null;
      const notes = cleanOptionalText(req.body?.notes);
      const insertRes = await pool.query(
        `INSERT INTO master_attendance_logs (master_id, branch_id, notes)
         VALUES ($1, $2, $3)
         RETURNING id, work_date, punch_in_at, punch_out_at, notes`,
        [masterId, branchId, notes]
      );
      return res.status(201).json({ log: insertRes.rows[0] });
    } catch (err) {
      return next(err);
    }
  });

  // Daily Punch Out (End Duty)
  router.post('/attendance/punch-out', async (req, res, next) => {
    try {
      const masterId = Number(req.user.sub);
      const openRes = await pool.query(
        `SELECT id FROM master_attendance_logs
         WHERE master_id = $1 AND punch_out_at IS NULL
         ORDER BY id DESC LIMIT 1`,
        [masterId]
      );
      if (openRes.rowCount === 0) {
        return res.status(400).json({ error: 'No active punch-in session found.' });
      }

      const updatedRes = await pool.query(
        `UPDATE master_attendance_logs
         SET punch_out_at = NOW()
         WHERE id = $1
         RETURNING id, work_date, punch_in_at, punch_out_at, notes`,
        [openRes.rows[0].id]
      );
      return res.json({ log: updatedRes.rows[0] });
    } catch (err) {
      return next(err);
    }
  });

  // Add New Choreography / Song Routine
  router.post('/choreographies', async (req, res, next) => {
    try {
      const masterId = Number(req.user.sub);
      const title = String(req.body?.title ?? '').trim();
      const category = String(req.body?.category ?? 'Classical / Stage').trim() || 'Classical / Stage';
      const progressRaw = Number(req.body?.progressPct ?? req.body?.progress_pct ?? 0);
      const studentsRaw = Number(req.body?.studentsCount ?? req.body?.students_count ?? 0);

      if (!title || title.length < 2) {
        return res.status(400).json({ error: 'Song or routine title is required' });
      }
      const progressPct = Number.isFinite(progressRaw) ? Math.min(100, Math.max(0, Math.round(progressRaw))) : 0;
      const studentsCount = Number.isFinite(studentsRaw) ? Math.max(0, Math.round(studentsRaw)) : 0;
      const branchId = req.user.branchId ? Number(req.user.branchId) : null;

      const insertRes = await pool.query(
        `INSERT INTO master_choreographies (master_id, branch_id, title, category, progress_pct, students_count)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, title, category, progress_pct, students_count, created_at`,
        [masterId, branchId, title, category, progressPct, studentsCount]
      );
      const row = insertRes.rows[0];
      return res.status(201).json({
        choreography: {
          id: row.id,
          title: row.title,
          category: row.category,
          progressPct: Number(row.progress_pct),
          studentsCount: Number(row.students_count),
          createdAt: row.created_at,
        },
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
