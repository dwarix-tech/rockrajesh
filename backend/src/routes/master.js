import { Router } from 'express';
import { withTransaction } from '../db/pool.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  MOBILE_RE,
  EMAIL_RE,
  cleanOptionalDate,
  cleanOptionalText,
  cleanBloodGroup,
  checkDuplicates,
  serializeUser,
  mapUniqueError,
} from '../utils/users.js';
import { getScopedBatchRoster, syncBatchWithEnrolledStudents, courseMatchesBatchDiscipline } from '../utils/disciplines.js';

function toIstDateString(date = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function parseMasterSpecializations(specStr) {
  return String(specStr || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function studentMatchesMasterCourse(studentCourses = [], masterSpecs = []) {
  if (masterSpecs.length === 0) return false;
  return studentCourses.some((sc) =>
    masterSpecs.some(
      (ms) => courseMatchesBatchDiscipline(ms, sc) || courseMatchesBatchDiscipline(sc, ms)
    )
  );
}

export function createMasterRouter(pool, upload = null, photoService = null) {
  const router = Router();
  const optionalPhotoUpload = upload ? upload.single('photo') : (_req, _res, next) => next();

  router.use(requireAuth, requireRole('master', 'super_admin'));

  // Master Portal Overview
  router.get('/dashboard', async (req, res, next) => {
    try {
      const masterId = Number(req.user.sub);

      const userRes = await pool.query(
        `SELECT u.id, u.academy_id, u.role, u.branch_id, u.full_name, u.mobile_number,
                u.email, u.photo_url, u.blood_group, u.status, u.created_at,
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

      let batchSql = `SELECT bt.*, b.name AS branch_name FROM batches bt LEFT JOIN branches b ON b.id = bt.branch_id WHERE bt.is_active = TRUE`;
      const batchParams = [];
      if (req.user.role !== 'super_admin') {
        batchParams.push(masterId);
        batchSql += ` AND bt.master_user_id = $${batchParams.length}`;
        if (branchId) {
          batchParams.push(branchId);
          batchSql += ` AND bt.branch_id = $${batchParams.length}`;
        }
      }
      batchSql += ` ORDER BY bt.id ASC`;

      const [studentsRes, logsRes, choreoRes, batchesRes, evalsRes, awardsRes] = await Promise.all([
        branchId
          ? pool.query(
              `SELECT u.id, u.academy_id, u.full_name, u.mobile_number, u.photo_url, u.status, u.created_at,
                      sp.guardian_name, sp.guardian_rel
               FROM users u
               LEFT JOIN student_profiles sp ON sp.user_id = u.id
               WHERE u.role = 'student_parent' AND u.branch_id = $1
               ORDER BY u.id DESC`,
              [branchId]
            )
          : Promise.resolve({ rows: [] }),
        pool.query(
          `SELECT id, work_date, punch_in_at, punch_out_at, total_minutes, notes, created_at
           FROM master_attendance
           WHERE master_user_id = $1
           ORDER BY work_date DESC, id DESC
           LIMIT 60`,
          [masterId]
        ),
        pool.query(
          `SELECT id, title, category, progress_pct, students_count, created_at
           FROM master_choreographies
           WHERE master_id = $1
           ORDER BY id DESC`,
          [masterId]
        ),
        pool.query(batchSql, batchParams),
        pool.query(
          `SELECT se.*, u.academy_id, u.full_name AS student_name
           FROM student_evaluations se
           JOIN users u ON u.id = se.student_user_id
           WHERE se.evaluated_by = $1
           ORDER BY se.evaluated_at DESC
           LIMIT 25`,
          [masterId]
        ),
        pool.query(
          `SELECT * FROM master_awards WHERE master_user_id = $1 ORDER BY award_date DESC NULLS LAST, id DESC`,
          [masterId]
        ),
      ]);

      const todayIso = toIstDateString();
      const monthPrefix = todayIso.slice(0, 7);

      let monthlySeconds = 0;
      let todaySeconds = 0;
      let todaySessionsCount = 0;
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
        const sessionSecs =
          row.total_minutes && row.punch_out_at
            ? Number(row.total_minutes) * 60
            : (() => {
                const start = new Date(row.punch_in_at).getTime();
                const end = row.punch_out_at ? new Date(row.punch_out_at).getTime() : Date.now();
                return Number.isFinite(start) && Number.isFinite(end) && end > start
                  ? Math.floor((end - start) / 1000)
                  : 0;
              })();

        if (workDateStr === todayIso) {
          todaySessionsCount += 1;
          todaySeconds += sessionSecs;
        }
        if (workDateStr.startsWith(monthPrefix)) {
          monthlyDays.add(workDateStr);
          monthlySeconds += sessionSecs;
        }
      }

      const batches = await Promise.all(
        batchesRes.rows.map(async (bt) => {
          const [roster, todayAttRes] = await Promise.all([
            getScopedBatchRoster(pool, bt),
            pool.query(
              `SELECT student_user_id, status, COALESCE(marked_at, created_at) AS marked_at
               FROM student_attendance
               WHERE batch_id = $1 AND attendance_date = $2`,
              [bt.id, todayIso]
            ),
          ]);
          const todayMap = Object.fromEntries(todayAttRes.rows.map((r) => [r.student_user_id, r]));
          return {
            id: bt.id,
            branchId: bt.branch_id,
            name: bt.name,
            courseName: bt.course_name,
            branchName: bt.branch_name,
            scheduleDays: bt.schedule_days,
            startTime: bt.start_time,
            endTime: bt.end_time,
            students: roster.map((s) => ({
              id: s.id,
              academyId: s.academyId,
              fullName: s.fullName,
              photoUrl: s.photoUrl,
              enrolledCourse: s.enrolledCourse,
              todayStatus: todayMap[s.id]?.status || null,
              todayMarkedAt: todayMap[s.id]?.marked_at || null,
            })),
          };
        })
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
          bloodGroup: master.blood_group ?? null,
          status: master.status,
          specialization: master.specialization || 'Academy Instructor',
          monthlySalary: master.monthly_salary != null ? Number(master.monthly_salary) : null,
          joiningDate: master.joining_date ?? master.created_at,
        },
        summary: {
          monthlyDaysPresent: monthlyDays.size,
          monthlyHoursLogged: Math.round((monthlySeconds / 3600) * 10) / 10,
          todayMinutes: Math.round(todaySeconds / 60),
          todaySessionsCount,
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
          totalMinutes: Number(l.total_minutes || 0),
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
        batches,
        evaluations: evalsRes.rows.map((e) => ({
          id: e.id,
          studentUserId: e.student_user_id,
          academyId: e.academy_id,
          studentName: e.student_name,
          courseName: e.course_name || null,
          stagePresence: e.stage_presence,
          discipline: e.discipline,
          expressions: e.expressions,
          confidence: e.confidence,
          uniformCompliance: e.uniform_compliance,
          deductions: e.deductions,
          notes: e.notes,
          evaluatedAt: e.evaluated_at,
        })),
        awards: awardsRes.rows,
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

  // Daily Punch In (Start Duty) — allows multiple punch-in/out sessions per day
  router.post('/attendance/punch-in', async (req, res, next) => {
    try {
      const masterId = Number(req.user.sub);
      const workDate = cleanOptionalDate(req.body?.workDate) || toIstDateString();
      const openSession = await pool.query(
        `SELECT id FROM master_attendance
         WHERE master_user_id = $1 AND punch_out_at IS NULL
         LIMIT 1`,
        [masterId]
      );
      if (openSession.rowCount > 0) {
        return res.status(409).json({ error: 'You are already punched in. Please punch out first.' });
      }

      const branchId = req.user.branchId ? Number(req.user.branchId) : null;
      const notes = cleanOptionalText(req.body?.notes);
      const insertRes = await pool.query(
        `INSERT INTO master_attendance (master_user_id, branch_id, work_date, notes)
         VALUES ($1, $2, $3, $4)
         RETURNING id, work_date, punch_in_at, punch_out_at, total_minutes, notes`,
        [masterId, branchId, workDate, notes]
      );
      return res.status(201).json({ log: insertRes.rows[0] });
    } catch (err) {
      return next(err);
    }
  });

  // Daily Punch Out (End Duty) — computes total_minutes
  router.post('/attendance/punch-out', async (req, res, next) => {
    try {
      const masterId = Number(req.user.sub);
      const openRes = await pool.query(
        `SELECT id, punch_in_at FROM master_attendance
         WHERE master_user_id = $1 AND punch_out_at IS NULL
         ORDER BY work_date DESC, id DESC LIMIT 1`,
        [masterId]
      );
      if (openRes.rowCount === 0) {
        return res.status(400).json({ error: 'No active punch-in session found.' });
      }

      const session = openRes.rows[0];
      const elapsedMins = Math.max(0, Math.round((Date.now() - new Date(session.punch_in_at).getTime()) / 60_000));

      const updatedRes = await pool.query(
        `UPDATE master_attendance
         SET punch_out_at = NOW(), total_minutes = $1
         WHERE id = $2
         RETURNING id, work_date, punch_in_at, punch_out_at, total_minutes, notes`,
        [elapsedMins, session.id]
      );
      return res.json({ log: updatedRes.rows[0] });
    } catch (err) {
      return next(err);
    }
  });

  // Universal Master Attendance Roster: any master can filter by branch (or ALL) and course (or ALL)
  router.get('/attendance/roster', async (req, res, next) => {
    try {
      const rawBranch = String(req.query?.branchId || '').trim();
      const branchId = rawBranch && rawBranch.toUpperCase() !== 'ALL' ? Number(rawBranch) : null;
      const rawCourse = String(req.query?.course || '').trim();
      const courseFilter = rawCourse && rawCourse.toUpperCase() !== 'ALL' ? rawCourse : '';
      const attendanceDate = cleanOptionalDate(req.query?.date) || toIstDateString();

      const stuParams = [];
      let stuWhere = `WHERE u.role = 'student_parent' AND u.status = 'active'`;
      if (Number.isInteger(branchId) && branchId > 0) {
        stuParams.push(branchId);
        stuWhere += ` AND u.branch_id = $${stuParams.length}`;
      }

      const [branchesRes, stuRes, enRes, attRes, mpRes] = await Promise.all([
        pool.query(`SELECT id, name, base_code FROM branches WHERE is_active = TRUE ORDER BY base_code ASC`),
        pool.query(
          `SELECT u.id, u.academy_id, u.full_name, u.photo_url, u.mobile_number, u.branch_id,
                  b.name AS branch_name
           FROM users u
           LEFT JOIN branches b ON b.id = u.branch_id
           ${stuWhere}
           ORDER BY u.full_name ASC`,
          stuParams
        ),
        pool.query(
          `SELECT se.student_user_id, se.course_name
           FROM student_enrollments se
           WHERE se.status = 'active'
           ORDER BY se.id ASC`
        ),
        pool.query(
          `SELECT sa.student_user_id, sa.status, sa.notes, COALESCE(sa.marked_at, sa.created_at) AS marked_at,
                  bt.course_name
           FROM student_attendance sa
           JOIN batches bt ON bt.id = sa.batch_id
           WHERE sa.attendance_date = $1
           ORDER BY COALESCE(sa.marked_at, sa.created_at) DESC, sa.id DESC`,
          [attendanceDate]
        ),
        req.user.role === 'master'
          ? pool.query(`SELECT specialization FROM master_profiles WHERE user_id = $1 LIMIT 1`, [req.user.sub])
          : Promise.resolve({ rows: [] }),
      ]);

      const masterSpecStr = mpRes.rows[0]?.specialization || '';
      const masterSpecs = req.user.role === 'master' ? parseMasterSpecializations(masterSpecStr) : [];

      const coursesByStudent = new Map();
      for (const e of enRes.rows) {
        if (!coursesByStudent.has(e.student_user_id)) coursesByStudent.set(e.student_user_id, []);
        coursesByStudent.get(e.student_user_id).push(e.course_name);
      }

      const marksByStudent = new Map();
      for (const a of attRes.rows) {
        if (courseFilter && !courseMatchesBatchDiscipline(courseFilter, a.course_name)) continue;
        if (!marksByStudent.has(a.student_user_id)) {
          marksByStudent.set(a.student_user_id, a);
        }
      }

      const students = [];
      for (const s of stuRes.rows) {
        const studentCourses = coursesByStudent.get(s.id) || [];
        if (req.user.role === 'master' && !studentMatchesMasterCourse(studentCourses, masterSpecs)) {
          continue;
        }
        if (courseFilter) {
          const hasMatchingCourse = studentCourses.some((c) => courseMatchesBatchDiscipline(courseFilter, c));
          if (!hasMatchingCourse) continue;
        }
        const mark = marksByStudent.get(s.id);
        students.push({
          id: s.id,
          academyId: s.academy_id,
          fullName: s.full_name,
          photoUrl: s.photo_url,
          mobileNumber: s.mobile_number,
          branchId: s.branch_id,
          branchName: s.branch_name || 'Branch',
          courses: studentCourses,
          enrolledCourse:
            (courseFilter && studentCourses.find((c) => courseMatchesBatchDiscipline(courseFilter, c))) ||
            (masterSpecs.length > 0 &&
              studentCourses.find((c) => studentMatchesMasterCourse([c], masterSpecs))) ||
            studentCourses[0] ||
            'General Class',
          status: mark?.status || null,
          notes: mark?.notes || '',
          markedAt: mark?.marked_at || null,
        });
      }

      return res.json({
        branches: branchesRes.rows,
        attendanceDate,
        masterSpecialization: req.user.role === 'master' ? masterSpecStr : null,
        students,
      });
    } catch (err) {
      return next(err);
    }
  });

  // Universal Master Student Attendance Save: marks attendance across any branch & course cleanly
  router.post('/attendance/mark', async (req, res, next) => {
    try {
      const attendanceDate =
        cleanOptionalDate(req.body?.attendanceDate ?? req.body?.attendance_date) || toIstDateString();
      const rawCourse = String(req.body?.course || '').trim();
      const selectedCourse = rawCourse && rawCourse.toUpperCase() !== 'ALL' ? rawCourse : '';
      const entries = Array.isArray(req.body?.entries) ? req.body.entries : [];

      const normalized = [];
      const seen = new Set();
      for (const item of entries) {
        const sid = Number(item.studentUserId ?? item.student_user_id);
        if (!Number.isInteger(sid) || sid <= 0 || seen.has(sid)) continue;
        seen.add(sid);
        normalized.push({
          sid,
          status: ['present', 'absent', 'excused'].includes(item.status) ? item.status : 'present',
          notes: cleanOptionalText(item.notes),
          courseName: cleanOptionalText(item.courseName),
        });
      }
      if (normalized.length === 0) {
        return res.status(400).json({ error: 'Valid student attendance entries are required' });
      }

      const studentIds = normalized.map((e) => e.sid);
      const idInPlaceholders = studentIds.map((_, i) => `$${i + 1}`).join(', ');
      const [stuRes, enRes, batchRes, mpRes] = await Promise.all([
        pool.query(
          `SELECT u.id, u.branch_id, b.name AS branch_name
           FROM users u
           LEFT JOIN branches b ON b.id = u.branch_id
           WHERE u.id IN (${idInPlaceholders}) AND u.role = 'student_parent'`,
          studentIds
        ),
        pool.query(
          `SELECT student_user_id, course_name
           FROM student_enrollments
           WHERE student_user_id IN (${idInPlaceholders}) AND status = 'active'
           ORDER BY id ASC`,
          studentIds
        ),
        pool.query(
          `SELECT id, branch_id, course_name, master_user_id
           FROM batches
           WHERE is_active = TRUE
           ORDER BY id ASC`
        ),
        req.user.role === 'master'
          ? pool.query(`SELECT specialization FROM master_profiles WHERE user_id = $1 LIMIT 1`, [req.user.sub])
          : Promise.resolve({ rows: [] }),
      ]);

      const masterSpecs =
        req.user.role === 'master' ? parseMasterSpecializations(mpRes.rows[0]?.specialization) : [];

      const stuMap = new Map(stuRes.rows.map((r) => [Number(r.id), r]));
      const enrollMap = new Map();
      for (const e of enRes.rows) {
        if (!enrollMap.has(Number(e.student_user_id))) enrollMap.set(Number(e.student_user_id), []);
        enrollMap.get(Number(e.student_user_id)).push(e.course_name);
      }

      const eligibleEntries =
        req.user.role === 'master'
          ? normalized.filter((item) => studentMatchesMasterCourse(enrollMap.get(item.sid) || [], masterSpecs))
          : normalized;
      if (req.user.role === 'master' && eligibleEntries.length === 0) {
        return res.status(403).json({ error: 'You can only mark attendance for students enrolled in your course' });
      }

      const saved = await withTransaction(pool, async (client) => {
        const batchCache = new Map();
        const existingBatches = [...batchRes.rows];
        const attendanceRows = [];

        for (const item of eligibleEntries) {
          const stu = stuMap.get(item.sid);
          if (!stu || !stu.branch_id) continue;
          const stuCourses = enrollMap.get(item.sid) || [];
          const targetCourse =
            selectedCourse ||
            item.courseName ||
            stuCourses[0] ||
            'General Class';

          const cacheKey = `${stu.branch_id}::${targetCourse.toLowerCase()}`;
          let batchId = batchCache.get(cacheKey);
          if (!batchId) {
            const match = existingBatches.find(
              (bt) =>
                Number(bt.branch_id) === Number(stu.branch_id) &&
                String(bt.course_name || '').trim().toLowerCase() === targetCourse.toLowerCase()
            ) || existingBatches.find(
              (bt) =>
                Number(bt.branch_id) === Number(stu.branch_id) &&
                courseMatchesBatchDiscipline(bt.course_name, targetCourse)
            );
            if (match) {
              batchId = match.id;
            } else {
              const insBatch = await client.query(
                `INSERT INTO batches (branch_id, name, course_name, master_user_id, schedule_days, start_time, end_time)
                 VALUES ($1, $2, $3, $4, 'Mon, Wed, Fri', '05:00 PM', '06:00 PM')
                 RETURNING id, branch_id, course_name, master_user_id`,
                [stu.branch_id, `${stu.branch_name || 'Branch'} · ${targetCourse}`, targetCourse, req.user.sub]
              );
              batchId = insBatch.rows[0].id;
              existingBatches.push(insBatch.rows[0]);
            }
            batchCache.set(cacheKey, batchId);
          }

          attendanceRows.push({
            batchId,
            sid: item.sid,
            status: item.status,
            notes: item.notes,
          });
        }

        if (attendanceRows.length === 0) return [];

        const bsValues = [];
        const bsPlaceholders = attendanceRows.map((row, idx) => {
          const base = idx * 2;
          bsValues.push(row.batchId, row.sid);
          return `($${base + 1}, $${base + 2})`;
        });
        await client.query(
          `INSERT INTO batch_students (batch_id, student_user_id)
           VALUES ${bsPlaceholders.join(', ')}
           ON CONFLICT (batch_id, student_user_id) DO NOTHING`,
          bsValues
        );

        const attValues = [];
        const attPlaceholders = attendanceRows.map((row, idx) => {
          const base = idx * 6;
          attValues.push(row.batchId, row.sid, attendanceDate, row.status, req.user.sub, row.notes);
          return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, NOW())`;
        });
        const savedRes = await client.query(
          `INSERT INTO student_attendance (batch_id, student_user_id, attendance_date, status, marked_by, notes, marked_at)
           VALUES ${attPlaceholders.join(', ')}
           ON CONFLICT (batch_id, student_user_id, attendance_date)
           DO UPDATE SET
             status = EXCLUDED.status,
             marked_by = EXCLUDED.marked_by,
             notes = EXCLUDED.notes,
             marked_at = NOW()
           RETURNING *`,
          attValues
        );
        return savedRes.rows;
      });

      return res.status(201).json({
        savedCount: saved.length,
        attendanceDate,
        markedAt: new Date().toISOString(),
        records: saved,
      });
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

  // Update Choreography Progress
  router.patch('/choreographies/:id', async (req, res, next) => {
    try {
      const cid = Number(req.params.id);
      const progressPct = req.body?.progressPct != null ? Math.min(100, Math.max(0, Math.round(Number(req.body.progressPct)))) : null;
      const studentsCount = req.body?.studentsCount != null ? Math.max(0, Math.round(Number(req.body.studentsCount))) : null;
      const existing = await pool.query('SELECT master_id FROM master_choreographies WHERE id = $1 LIMIT 1', [cid]);
      if (existing.rowCount === 0) return res.status(404).json({ error: 'Choreography not found' });
      if (req.user.role !== 'super_admin' && Number(existing.rows[0].master_id) !== Number(req.user.sub)) {
        return res.status(403).json({ error: 'Cannot update another master choreography' });
      }
      const upd = await pool.query(
        `UPDATE master_choreographies
         SET progress_pct = COALESCE($1, progress_pct),
             students_count = COALESCE($2, students_count)
         WHERE id = $3
         RETURNING *`,
        [progressPct, studentsCount, cid]
      );
      return res.json({ choreography: upd.rows[0] });
    } catch (err) {
      return next(err);
    }
  });

  // List master's assigned batches filtered by branch & discipline, with student counts
  router.get('/batches', async (req, res, next) => {
    try {
      const masterId = Number(req.user.sub);
      const masterBranchId = req.user.branchId ? Number(req.user.branchId) : null;
      let sql = `SELECT bt.*, b.name AS branch_name FROM batches bt LEFT JOIN branches b ON b.id = bt.branch_id WHERE bt.is_active = TRUE`;
      const params = [];
      if (req.user.role !== 'super_admin') {
        params.push(masterId);
        sql += ` AND bt.master_user_id = $${params.length}`;
        if (masterBranchId) {
          params.push(masterBranchId);
          sql += ` AND bt.branch_id = $${params.length}`;
        }
      }
      sql += ` ORDER BY bt.id ASC`;
      const bRes = await pool.query(sql, params);
      const batches = [];
      for (const bt of bRes.rows) {
        const roster = await getScopedBatchRoster(pool, bt);
        batches.push({
          ...bt,
          branchName: bt.branch_name,
          courseName: bt.course_name,
          studentCount: roster.length,
          students: roster,
        });
      }
      return res.json({ batches });
    } catch (err) {
      return next(err);
    }
  });

  // Ensure master has an active branch- & discipline-scoped batch for Student Attendance Maker
  router.post('/batches/ensure-default', async (req, res, next) => {
    try {
      const masterId = Number(req.user.sub);
      const uRes = await pool.query(
        `SELECT u.id, u.branch_id, u.full_name, b.name AS branch_name, mp.specialization
         FROM users u
         LEFT JOIN branches b ON b.id = u.branch_id
         LEFT JOIN master_profiles mp ON mp.user_id = u.id
         WHERE u.id = $1 LIMIT 1`,
        [masterId]
      );
      if (uRes.rowCount === 0) return res.status(404).json({ error: 'Master account not found' });
      const m = uRes.rows[0];
      if (!m.branch_id) {
        return res.status(400).json({ error: 'Master must be assigned to a branch before initializing a batch' });
      }
      const courseName =
        cleanOptionalText(req.body?.courseName) || m.specialization || 'Dance';

      const result = await withTransaction(pool, async (client) => {
        const existing = await client.query(
          `SELECT * FROM batches
           WHERE master_user_id = $1 AND branch_id = $2 AND is_active = TRUE
           ORDER BY id ASC LIMIT 1`,
          [masterId, m.branch_id]
        );
        let batch;
        let created = false;
        if (existing.rowCount > 0) {
          batch = existing.rows[0];
        } else {
          const ins = await client.query(
            `INSERT INTO batches (branch_id, name, course_name, master_user_id, schedule_days, start_time, end_time)
             VALUES ($1, $2, $3, $4, 'Mon, Wed, Fri', '05:00 PM', '06:00 PM')
             RETURNING *`,
            [m.branch_id, `${m.branch_name || 'Branch'} · ${courseName}`, courseName, masterId]
          );
          batch = ins.rows[0];
          created = true;
        }
        await syncBatchWithEnrolledStudents(client, {
          batchId: batch.id,
          branchId: m.branch_id,
          courseName: batch.course_name,
        });
        return { batch, created };
      });

      const roster = await getScopedBatchRoster(pool, result.batch);
      return res.status(result.created ? 201 : 200).json({
        created: result.created,
        batch: {
          ...result.batch,
          branchName: m.branch_name,
          courseName: result.batch.course_name,
          students: roster,
        },
        roster,
      });
    } catch (err) {
      return next(err);
    }
  });

  // Get date-aware scoped roster + existing attendance marks for a specific batch
  router.get('/batches/:batchId/attendance', async (req, res, next) => {
    try {
      const batchId = Number(req.params.batchId);
      if (!Number.isInteger(batchId) || batchId <= 0) {
        return res.status(400).json({ error: 'Invalid batch id' });
      }
      const attendanceDate =
        cleanOptionalDate(req.query?.date) || toIstDateString();

      const bRes = await pool.query(
        `SELECT bt.*, b.name AS branch_name
         FROM batches bt
         LEFT JOIN branches b ON b.id = bt.branch_id
         WHERE bt.id = $1 LIMIT 1`,
        [batchId]
      );
      if (bRes.rowCount === 0) return res.status(404).json({ error: 'Batch not found' });
      const batch = bRes.rows[0];

      if (req.user.role !== 'super_admin') {
        const sameMaster = Number(batch.master_user_id) === Number(req.user.sub);
        const sameBranch = !req.user.branchId || Number(batch.branch_id) === Number(req.user.branchId);
        if (!sameMaster || !sameBranch) {
          return res.status(403).json({ error: 'You can only view attendance rosters assigned to your branch and discipline' });
        }
      }

      const [roster, attRes] = await Promise.all([
        getScopedBatchRoster(pool, batch),
        pool.query(
          `SELECT student_user_id, status, notes, COALESCE(marked_at, created_at) AS marked_at
           FROM student_attendance
           WHERE batch_id = $1 AND attendance_date = $2`,
          [batchId, attendanceDate]
        ),
      ]);

      const markMap = new Map(attRes.rows.map((r) => [r.student_user_id, r]));
      return res.json({
        batch: {
          id: batch.id,
          name: batch.name,
          courseName: batch.course_name,
          branchId: batch.branch_id,
          branchName: batch.branch_name,
          scheduleDays: batch.schedule_days,
          startTime: batch.start_time,
          endTime: batch.end_time,
        },
        attendanceDate,
        roster: roster.map((s) => {
          const mark = markMap.get(s.id);
          return {
            ...s,
            status: mark?.status || null,
            notes: mark?.notes || '',
            markedAt: mark?.marked_at || null,
          };
        }),
      });
    } catch (err) {
      return next(err);
    }
  });

  // Bulk mark batch student attendance (present | absent | excused) with single-roundtrip upsert
  router.post('/batches/:batchId/attendance', async (req, res, next) => {
    try {
      const batchId = Number(req.params.batchId);
      const attendanceDate = cleanOptionalDate(req.body?.attendanceDate ?? req.body?.attendance_date) || toIstDateString();
      const entries = Array.isArray(req.body?.entries) ? req.body.entries : [];
      if (!Number.isInteger(batchId) || batchId <= 0 || entries.length === 0) {
        return res.status(400).json({ error: 'Valid batch and attendance entries are required' });
      }

      const bRes = await pool.query('SELECT id, master_user_id, branch_id, course_name FROM batches WHERE id = $1 LIMIT 1', [batchId]);
      if (bRes.rowCount === 0) return res.status(404).json({ error: 'Batch not found' });
      const batch = bRes.rows[0];
      if (req.user.role !== 'super_admin') {
        const sameMaster = Number(batch.master_user_id) === Number(req.user.sub);
        const sameBranch = !req.user.branchId || Number(batch.branch_id) === Number(req.user.branchId);
        if (!sameMaster || !sameBranch) {
          return res.status(403).json({ error: 'You can only mark attendance for batches assigned to you' });
        }
      }

      const normalizedEntries = [];
      const seenIds = new Set();
      for (const item of entries) {
        const sid = Number(item.studentUserId ?? item.student_user_id);
        if (!Number.isInteger(sid) || sid <= 0 || seenIds.has(sid)) continue;
        seenIds.add(sid);
        normalizedEntries.push({
          sid,
          status: ['present', 'absent', 'excused'].includes(item.status) ? item.status : 'present',
          notes: cleanOptionalText(item.notes),
        });
      }
      if (normalizedEntries.length === 0) {
        return res.status(400).json({ error: 'Valid attendance entries are required' });
      }

      const allowedRoster = await getScopedBatchRoster(pool, batch);
      const allowedIds = new Set(allowedRoster.map((s) => Number(s.id)));
      const extraIds = normalizedEntries.filter((e) => !allowedIds.has(e.sid)).map((e) => e.sid);

      if (extraIds.length > 0) {
        const extraPlaceholders = extraIds.map((_, i) => `$${i + 1}`).join(', ');
        const checkRes = await pool.query(
          `SELECT id, branch_id FROM users WHERE id IN (${extraPlaceholders}) AND role = 'student_parent'`,
          extraIds
        );
        const validExtra = new Set(
          checkRes.rows
            .filter((r) => Number(r.branch_id) === Number(batch.branch_id))
            .map((r) => Number(r.id))
        );
        if (extraIds.some((id) => !validExtra.has(id))) {
          return res.status(403).json({ error: 'Student does not belong to this branch batch' });
        }
      }

      const values = [];
      const placeholders = normalizedEntries.map((item, idx) => {
        const base = idx * 6;
        values.push(batchId, item.sid, attendanceDate, item.status, req.user.sub, item.notes);
        return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, NOW())`;
      });

      const savedRes = await pool.query(
        `INSERT INTO student_attendance (batch_id, student_user_id, attendance_date, status, marked_by, notes, marked_at)
         VALUES ${placeholders.join(', ')}
         ON CONFLICT (batch_id, student_user_id, attendance_date)
         DO UPDATE SET
           status = EXCLUDED.status,
           marked_by = EXCLUDED.marked_by,
           notes = EXCLUDED.notes,
           marked_at = NOW()
         RETURNING *`,
        values
      );

      return res.status(201).json({
        savedCount: savedRes.rowCount,
        attendanceDate,
        markedAt: new Date().toISOString(),
        records: savedRes.rows,
      });
    } catch (err) {
      if (err?.status) return res.status(err.status).json({ error: err.message });
      return next(err);
    }
  });

  // Record Student Progress Card Evaluation
  router.post('/evaluations', async (req, res, next) => {
    try {
      const b = req.body || {};
      const studentUserId = Number(b.studentUserId ?? b.student_user_id);
      const stuRes = await pool.query(`SELECT id, branch_id FROM users WHERE id = $1 AND role = 'student_parent' LIMIT 1`, [studentUserId]);
      if (stuRes.rowCount === 0) return res.status(404).json({ error: 'Student not found' });
      if (req.user.role !== 'super_admin' && Number(stuRes.rows[0].branch_id) !== Number(req.user.branchId)) {
        return res.status(403).json({ error: 'Cannot evaluate students outside your branch' });
      }
      const clamp10 = (v) => Math.min(10, Math.max(1, Math.round(Number(v) || 8)));
      const ins = await pool.query(
        `INSERT INTO student_evaluations (
           student_user_id, branch_id, course_name, stage_presence, discipline, expressions,
           confidence, uniform_compliance, deductions, notes, evaluated_by
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
        [
          studentUserId,
          stuRes.rows[0].branch_id,
          cleanOptionalText(b.courseName ?? b.course_name),
          clamp10(b.stagePresence ?? b.stage_presence),
          clamp10(b.discipline),
          clamp10(b.expressions),
          clamp10(b.confidence),
          clamp10(b.uniformCompliance ?? b.uniform_compliance),
          Math.max(0, Math.round(Number(b.deductions) || 0)),
          cleanOptionalText(b.notes),
          req.user.sub,
        ]
      );
      return res.status(201).json({ evaluation: ins.rows[0] });
    } catch (err) {
      return next(err);
    }
  });

  // Record Student Award from Master portal
  router.post('/awards', async (req, res, next) => {
    try {
      const b = req.body || {};
      const studentUserId = Number(b.studentUserId ?? b.userId);
      const title = String(b.title || '').trim();
      const category = ['competition', 'first_prize', 'medal', 'shawl', 'memento', 'certificate'].includes(b.category)
        ? b.category
        : 'certificate';
      if (!studentUserId || !title) {
        return res.status(400).json({ error: 'Student and award title are required' });
      }
      const stuRes = await pool.query(`SELECT id, branch_id FROM users WHERE id = $1 AND role = 'student_parent' LIMIT 1`, [studentUserId]);
      if (stuRes.rowCount === 0) return res.status(404).json({ error: 'Student not found' });
      if (req.user.role !== 'super_admin' && Number(stuRes.rows[0].branch_id) !== Number(req.user.branchId)) {
        return res.status(403).json({ error: 'Cannot record awards outside your branch' });
      }
      const ins = await pool.query(
        `INSERT INTO student_awards (student_user_id, title, category, event_name, award_date, notes, recorded_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [studentUserId, title, category, cleanOptionalText(b.eventName), cleanOptionalDate(b.awardDate), cleanOptionalText(b.notes), req.user.sub]
      );
      return res.status(201).json({ award: ins.rows[0] });
    } catch (err) {
      return next(err);
    }
  });

  // Self-service Master Profile & Photo Update
  router.put('/profile', optionalPhotoUpload, async (req, res, next) => {
    let uploaded = { photoUrl: null, photoPublicId: null };
    try {
      const masterId = Number(req.user.sub);
      const existingRes = await pool.query(
        `SELECT u.id, u.academy_id, u.role, u.branch_id, u.full_name, u.mobile_number,
                u.email, u.photo_url, u.photo_public_id, u.blood_group, u.status, u.created_at,
                b.name AS branch_name, b.base_code AS branch_code,
                mp.specialization, mp.monthly_salary, mp.joining_date
         FROM users u
         LEFT JOIN branches b ON b.id = u.branch_id
         LEFT JOIN master_profiles mp ON mp.user_id = u.id
         WHERE u.id = $1
         LIMIT 1`,
        [masterId]
      );
      const current = existingRes.rows[0];
      if (!current) {
        return res.status(404).json({ error: 'Master account not found' });
      }

      const b = req.body || {};
      const fullName = String(b.full_name ?? b.fullName ?? current.full_name ?? '').trim();
      const mobileNumber = String(b.mobile_number ?? b.mobileNumber ?? current.mobile_number ?? '').trim();
      const emailRaw = b.email !== undefined ? String(b.email ?? '').trim().toLowerCase() : (current.email || '');
      const email = emailRaw || null;

      const fields = {};
      if (!fullName || fullName.length < 2) fields.full_name = 'Full name is required';
      if (!MOBILE_RE.test(mobileNumber)) fields.mobile_number = 'Enter a valid 10-digit Indian mobile number';
      if (email && !EMAIL_RE.test(email)) fields.email = 'Enter a valid email address';
      if (Object.keys(fields).length > 0) {
        return res.status(400).json({ error: Object.values(fields)[0], fields });
      }

      const dupFields = await checkDuplicates(pool, {
        mobileNumber,
        email,
        excludeUserId: masterId,
      });
      if (Object.keys(dupFields).length > 0) {
        return res.status(409).json({ error: Object.values(dupFields)[0], fields: dupFields });
      }

      if (req.file?.buffer && photoService) {
        uploaded = await photoService.uploadPhoto(req.file.buffer, {
          role: 'master',
          branchName: current.branch_name || 'general',
        });
      }

      const bloodGroup =
        b.blood_group !== undefined || b.bloodGroup !== undefined
          ? cleanBloodGroup(b.blood_group ?? b.bloodGroup)
          : current.blood_group;
      const specialization =
        b.specialization !== undefined
          ? cleanOptionalText(b.specialization)
          : current.specialization ?? null;
      const nextPhotoUrl = uploaded.photoUrl || current.photo_url;
      const nextPhotoPublicId = uploaded.photoPublicId || current.photo_public_id;
      const oldPublicId = current.photo_public_id;

      const updated = await withTransaction(pool, async (client) => {
        const uRes = await client.query(
          `UPDATE users
           SET full_name = $1, mobile_number = $2, email = $3, blood_group = $4,
               photo_url = $5, photo_public_id = $6, updated_at = NOW()
           WHERE id = $7
           RETURNING id, academy_id, role, branch_id, full_name, mobile_number, email,
                     photo_url, photo_public_id, blood_group, status, last_login_at, created_at`,
          [fullName, mobileNumber, email, bloodGroup, nextPhotoUrl, nextPhotoPublicId, masterId]
        );
        const userRow = uRes.rows[0];
        userRow.branch_name = current.branch_name;
        userRow.branch_code = current.branch_code;

        let profileRow;
        const mpExisting = await client.query(
          `SELECT user_id FROM master_profiles WHERE user_id = $1 LIMIT 1`,
          [masterId]
        );
        if (mpExisting.rowCount > 0) {
          const mpUpd = await client.query(
            `UPDATE master_profiles
             SET specialization = $1
             WHERE user_id = $2
             RETURNING specialization, monthly_salary, joining_date`,
            [specialization, masterId]
          );
          profileRow = mpUpd.rows[0];
        } else {
          const mpIns = await client.query(
            `INSERT INTO master_profiles (user_id, specialization)
             VALUES ($1, $2)
             RETURNING specialization, monthly_salary, joining_date`,
            [masterId, specialization]
          );
          profileRow = mpIns.rows[0];
        }

        return serializeUser(userRow, profileRow);
      });

      if (photoService && uploaded.photoPublicId && oldPublicId && uploaded.photoPublicId !== oldPublicId) {
        await photoService.deletePhoto(oldPublicId).catch(() => {});
      }

      return res.json({ user: updated });
    } catch (err) {
      if (photoService && uploaded.photoPublicId) {
        await photoService.deletePhoto(uploaded.photoPublicId).catch(() => {});
      }
      const uniqueErr = mapUniqueError(err);
      if (uniqueErr) return res.status(409).json(uniqueErr);
      return next(err);
    }
  });

  return router;
}
