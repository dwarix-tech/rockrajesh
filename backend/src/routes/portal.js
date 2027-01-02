import { Router } from 'express';
import { withTransaction } from '../db/pool.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { feeReminderMessage, buildWhatsAppLink } from '../services/whatsapp.js';
import {
  MOBILE_RE,
  EMAIL_RE,
  cleanOptionalText,
  cleanBloodGroup,
  cleanOptionalDate,
  checkDuplicates,
  serializeUser,
  mapUniqueError,
} from '../utils/users.js';
import { normalizeCompetitionStats } from '../utils/competitionStats.js';

export function createPortalRouter(pool, upload = null, photoService = null) {
  const router = Router();
  const optionalPhotoUpload = upload ? upload.single('photo') : (_req, _res, next) => next();

  router.use(requireAuth, requireRole('student_parent', 'super_admin'));

  // Student / Parent Dashboard full live overview
  router.get('/dashboard', async (req, res, next) => {
    try {
      const targetUserId =
        req.user.role === 'super_admin' && req.query?.studentId
          ? Number(req.query.studentId)
          : Number(req.user.sub);

      const userRes = await pool.query(
        `SELECT u.id, u.academy_id, u.role, u.branch_id, u.full_name, u.mobile_number,
                u.email, u.photo_url, u.blood_group, u.status, u.created_at,
                b.name AS branch_name, b.base_code AS branch_code,
                sp.gender, sp.date_of_birth, sp.guardian_name, sp.guardian_rel,
                sp.alt_mobile, sp.address, sp.joining_date
         FROM users u
         LEFT JOIN branches b ON b.id = u.branch_id
         LEFT JOIN student_profiles sp ON sp.user_id = u.id
         WHERE u.id = $1
         LIMIT 1`,
        [targetUserId]
      );
      const student = userRes.rows[0];
      if (!student) {
        return res.status(404).json({ error: 'Student profile not found' });
      }

      const [enrollRes, batchRes, attRes, planRes, invRes, payRes, evalRes, awardRes, compStatsRes] = await Promise.all([
        pool.query(
          `SELECT se.*, u.full_name AS master_name
           FROM student_enrollments se
           LEFT JOIN users u ON u.id = se.master_user_id
           WHERE se.student_user_id = $1
           ORDER BY se.id ASC`,
          [targetUserId]
        ),
        pool.query(
          `SELECT bt.id, bt.name, bt.course_name, bt.schedule_days, bt.start_time, bt.end_time,
                  u.full_name AS master_name
           FROM batch_students bs
           JOIN batches bt ON bt.id = bs.batch_id
           LEFT JOIN users u ON u.id = bt.master_user_id
           WHERE bs.student_user_id = $1 AND bt.is_active = TRUE
           ORDER BY bt.id ASC`,
          [targetUserId]
        ),
        pool.query(
          `SELECT sa.id, sa.attendance_date, sa.status, sa.notes,
                  COALESCE(sa.marked_at, sa.created_at) AS marked_at,
                  bt.name AS batch_name, bt.course_name
           FROM student_attendance sa
           JOIN batches bt ON bt.id = sa.batch_id
           WHERE sa.student_user_id = $1
           ORDER BY sa.attendance_date DESC, sa.id DESC
           LIMIT 50`,
          [targetUserId]
        ),
        pool.query(
          `SELECT * FROM fee_plans WHERE student_user_id = $1 LIMIT 1`,
          [targetUserId]
        ),
        pool.query(
          `SELECT * FROM fee_invoices
           WHERE student_user_id = $1
           ORDER BY billing_cycle_date DESC, id DESC`,
          [targetUserId]
        ),
        pool.query(
          `SELECT fp.*, fi.period_label, fi.bucket
           FROM fee_payments fp
           JOIN fee_invoices fi ON fi.id = fp.invoice_id
           WHERE fp.student_user_id = $1
           ORDER BY fp.paid_at DESC, fp.id DESC`,
          [targetUserId]
        ),
        pool.query(
          `SELECT se.*, u.full_name AS evaluator_name
           FROM student_evaluations se
           LEFT JOIN users u ON u.id = se.evaluated_by
           WHERE se.student_user_id = $1
           ORDER BY se.evaluated_at DESC, se.id DESC
           LIMIT 20`,
          [targetUserId]
        ),
        pool.query(
          `SELECT * FROM student_awards
           WHERE student_user_id = $1
           ORDER BY award_date DESC NULLS LAST, id DESC`,
          [targetUserId]
        ),
        pool.query(
          `SELECT level, participated, participations, won
           FROM student_competition_stats
           WHERE student_user_id = $1`,
          [targetUserId]
        ),
      ]);

      const marks = attRes.rows;
      const attendedCount = marks.filter((m) => m.status === 'present').length;
      const excusedCount = marks.filter((m) => m.status === 'excused').length;
      const absentCount = marks.filter((m) => m.status === 'absent').length;
      const totalSessions = marks.length;
      const ratePct = totalSessions > 0 ? Math.round((attendedCount / totalSessions) * 1000) / 10 : 0;

      const invoices = invRes.rows.map((inv) => ({
        id: inv.id,
        billingCycleDate: inv.billing_cycle_date,
        periodLabel: inv.period_label,
        amountDue: Number(inv.amount_due),
        amountPaid: Number(inv.amount_paid),
        bucket: inv.bucket,
        status: inv.status,
        dueDate: inv.due_date,
        notes: inv.notes,
      }));

      const totalPaid = invoices.reduce(
        (sum, i) =>
          sum +
          (i.status === 'paid' || i.status === 'advance'
            ? Number(i.amountPaid || i.amountDue)
            : i.status === 'partial'
              ? Number(i.amountPaid || 0)
              : 0),
        0
      );
      const totalPending = invoices
        .filter((i) => i.status === 'pending' || i.status === 'partial')
        .reduce((sum, i) => sum + Math.max(0, Number(i.amountDue) - Number(i.amountPaid)), 0);

      const clearedPeriods = invoices.filter((i) => i.status === 'paid' || i.status === 'advance').map((i) => i.periodLabel);
      const pendingPeriods = invoices.filter((i) => i.status === 'pending' || i.status === 'partial').map((i) => i.periodLabel);

      const feePlan = planRes.rows[0]
        ? {
            id: planRes.rows[0].id,
            cycleDay: planRes.rows[0].cycle_day,
            monthlyAmount: Number(planRes.rows[0].monthly_amount),
            siblingConcession: Number(planRes.rows[0].sibling_concession || 0),
            netMonthly: Math.max(0, Number(planRes.rows[0].monthly_amount) - Number(planRes.rows[0].sibling_concession || 0)),
            concessionNotes: planRes.rows[0].concession_notes,
          }
        : null;

      return res.json({
        student: {
          id: student.id,
          academyId: student.academy_id,
          role: student.role,
          branchId: student.branch_id,
          branchName: student.branch_name,
          branchCode: student.branch_code,
          fullName: student.full_name,
          mobileNumber: student.mobile_number,
          email: student.email,
          photoUrl: student.photo_url,
          bloodGroup: student.blood_group ?? null,
          status: student.status,
          gender: student.gender,
          dateOfBirth: student.date_of_birth,
          guardianName: student.guardian_name,
          guardianRel: student.guardian_rel,
          altMobile: student.alt_mobile,
          address: student.address,
          joiningDate: student.joining_date ?? student.created_at,
        },
        enrollments: enrollRes.rows.map((e) => ({
          id: e.id,
          courseName: e.course_name,
          masterUserId: e.master_user_id,
          masterName: e.master_name,
          status: e.status,
          enrolledAt: e.enrolled_at,
        })),
        batches: batchRes.rows.map((b) => ({
          id: b.id,
          name: b.name,
          courseName: b.course_name,
          scheduleDays: b.schedule_days,
          startTime: b.start_time,
          endTime: b.end_time,
          masterName: b.master_name,
        })),
        attendance: {
          attendedCount,
          absentCount,
          excusedCount,
          totalSessions,
          ratePct,
          recentMarks: marks.map((m) => ({
            id: m.id,
            attendanceDate: m.attendance_date,
            markedAt: m.marked_at,
            status: m.status,
            batchName: m.batch_name,
            courseName: m.course_name,
            notes: m.notes,
          })),
        },
        feeSummary: {
          plan: feePlan,
          totalPaid,
          totalPending,
          pendingMonths: pendingPeriods.length,
          whatsappReminderUrl: buildWhatsAppLink(
            student.mobile_number,
            feeReminderMessage({
              fullName: student.full_name,
              academyId: student.academy_id,
              clearedPeriods,
              pendingPeriods,
              totalDue: totalPending,
            })
          ),
        },
        invoices,
        payments: payRes.rows.map((p) => ({
          id: p.id,
          invoiceId: p.invoice_id,
          amountPaid: Number(p.amount_paid),
          paymentMethod: p.payment_method,
          receiptNumber: p.receipt_number,
          paidAt: p.paid_at,
          periodLabel: p.period_label,
          bucket: p.bucket,
        })),
        evaluations: evalRes.rows.map((ev) => ({
          id: ev.id,
          stagePresence: ev.stage_presence,
          discipline: ev.discipline,
          expressions: ev.expressions,
          confidence: ev.confidence,
          uniformCompliance: ev.uniform_compliance,
          deductions: ev.deductions,
          notes: ev.notes,
          evaluatorName: ev.evaluator_name,
          evaluatedAt: ev.evaluated_at,
        })),
        awards: awardRes.rows.map((a) => ({
          id: a.id,
          title: a.title,
          category: a.category,
          eventName: a.event_name,
          awardDate: a.award_date,
          notes: a.notes,
        })),
        competitionStats: normalizeCompetitionStats(compStatsRes.rows),
      });
    } catch (err) {
      return next(err);
    }
  });

  // Printable Receipt Detail (strict ownership check)
  router.get('/fees/receipts/:paymentId', async (req, res, next) => {
    try {
      const paymentId = Number(req.params.paymentId);
      if (!Number.isInteger(paymentId) || paymentId <= 0) {
        return res.status(400).json({ error: 'Invalid payment id' });
      }

      const payRes = await pool.query(
        `SELECT fp.*, fi.period_label, fi.bucket, fi.billing_cycle_date, fi.amount_due,
                u.academy_id, u.full_name, u.mobile_number, u.email,
                b.name AS branch_name, b.base_code AS branch_code,
                rec.full_name AS recorded_by_name
         FROM fee_payments fp
         JOIN fee_invoices fi ON fi.id = fp.invoice_id
         JOIN users u ON u.id = fp.student_user_id
         LEFT JOIN branches b ON b.id = u.branch_id
         LEFT JOIN users rec ON rec.id = fp.recorded_by
         WHERE fp.id = $1
         LIMIT 1`,
        [paymentId]
      );
      const row = payRes.rows[0];
      if (!row) {
        return res.status(404).json({ error: 'Receipt not found' });
      }

      if (req.user.role !== 'super_admin' && Number(row.student_user_id) !== Number(req.user.sub)) {
        return res.status(403).json({ error: 'You cannot view another student receipt' });
      }

      return res.json({
        receipt: {
          id: row.id,
          receiptNumber: row.receipt_number,
          amountPaid: Number(row.amount_paid),
          paymentMethod: row.payment_method,
          paidAt: row.paid_at,
          periodLabel: row.period_label,
          bucket: row.bucket,
          billingCycleDate: row.billing_cycle_date,
          academyId: row.academy_id,
          studentName: row.full_name,
          mobileNumber: row.mobile_number,
          branchName: row.branch_name,
          recordedByName: row.recorded_by_name,
          notes: row.notes,
        },
      });
    } catch (err) {
      return next(err);
    }
  });

  // Live Student/Parent Attendance summary & recent logs
  router.get('/attendance', async (req, res, next) => {
    try {
      const targetUserId =
        req.user.role === 'super_admin' && req.query?.studentId
          ? Number(req.query.studentId)
          : Number(req.user.sub);

      const attRes = await pool.query(
        `SELECT sa.id, sa.attendance_date, sa.status, sa.notes,
                COALESCE(sa.marked_at, sa.created_at) AS marked_at,
                bt.name AS batch_name, bt.course_name, b.name AS branch_name,
                mu.full_name AS marked_by_name
         FROM student_attendance sa
         JOIN batches bt ON bt.id = sa.batch_id
         LEFT JOIN branches b ON b.id = bt.branch_id
         LEFT JOIN users mu ON mu.id = sa.marked_by
         WHERE sa.student_user_id = $1
         ORDER BY sa.attendance_date DESC, sa.id DESC
         LIMIT 100`,
        [targetUserId]
      );

      const rows = attRes.rows;
      const presentCount = rows.filter((r) => r.status === 'present').length;
      const excusedCount = rows.filter((r) => r.status === 'excused').length;
      const absentCount = rows.filter((r) => r.status === 'absent').length;
      const totalSessions = rows.length;
      const ratePct = totalSessions > 0 ? Math.round((presentCount / totalSessions) * 1000) / 10 : 0;

      return res.json({
        attendedCount: presentCount,
        presentCount,
        excusedCount,
        absentCount,
        totalSessions,
        ratePct,
        recentMarks: rows.map((r) => ({
          id: r.id,
          attendanceDate: r.attendance_date,
          markedAt: r.marked_at,
          status: r.status,
          batchName: r.batch_name,
          courseName: r.course_name,
          branchName: r.branch_name,
          markedByName: r.marked_by_name,
          notes: r.notes,
        })),
      });
    } catch (err) {
      return next(err);
    }
  });

  // Self-service Student / Parent Profile & Photo Update
  router.put('/profile', optionalPhotoUpload, async (req, res, next) => {
    let uploaded = { photoUrl: null, photoPublicId: null };
    try {
      const targetUserId =
        req.user.role === 'super_admin' && req.query?.studentId
          ? Number(req.query.studentId)
          : Number(req.user.sub);

      const existingRes = await pool.query(
        `SELECT u.id, u.academy_id, u.role, u.branch_id, u.full_name, u.mobile_number,
                u.email, u.photo_url, u.photo_public_id, u.blood_group, u.status, u.created_at,
                b.name AS branch_name, b.base_code AS branch_code
         FROM users u
         LEFT JOIN branches b ON b.id = u.branch_id
         WHERE u.id = $1
         LIMIT 1`,
        [targetUserId]
      );
      const current = existingRes.rows[0];
      if (!current) {
        return res.status(404).json({ error: 'Student profile not found' });
      }

      const b = req.body || {};
      const fullName = String(b.full_name ?? b.fullName ?? current.full_name ?? '').trim();
      const mobileNumber = String(b.mobile_number ?? b.mobileNumber ?? current.mobile_number ?? '').trim();
      const emailRaw = b.email !== undefined ? String(b.email ?? '').trim().toLowerCase() : (current.email || '');
      const email = emailRaw || null;
      const altMobile = cleanOptionalText(b.alt_mobile ?? b.altMobile);

      const fields = {};
      if (!fullName || fullName.length < 2) fields.full_name = 'Full name is required';
      if (!MOBILE_RE.test(mobileNumber)) fields.mobile_number = 'Enter a valid 10-digit Indian mobile number';
      if (email && !EMAIL_RE.test(email)) fields.email = 'Enter a valid email address';
      if (altMobile && !MOBILE_RE.test(altMobile)) fields.alt_mobile = 'Alternate mobile must be a valid 10-digit number';
      if (Object.keys(fields).length > 0) {
        return res.status(400).json({ error: Object.values(fields)[0], fields });
      }

      const dupFields = await checkDuplicates(pool, {
        mobileNumber,
        email,
        excludeUserId: targetUserId,
      });
      if (Object.keys(dupFields).length > 0) {
        return res.status(409).json({ error: Object.values(dupFields)[0], fields: dupFields });
      }

      if (req.file?.buffer && photoService) {
        uploaded = await photoService.uploadPhoto(req.file.buffer, {
          role: 'student_parent',
          branchName: current.branch_name || 'general',
        });
      }

      const bloodGroup =
        b.blood_group !== undefined || b.bloodGroup !== undefined
          ? cleanBloodGroup(b.blood_group ?? b.bloodGroup)
          : current.blood_group;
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
          [fullName, mobileNumber, email, bloodGroup, nextPhotoUrl, nextPhotoPublicId, targetUserId]
        );
        const userRow = uRes.rows[0];
        userRow.branch_name = current.branch_name;
        userRow.branch_code = current.branch_code;

        const spExisting = await client.query(
          `SELECT gender, date_of_birth, guardian_name, guardian_rel, alt_mobile, address, joining_date
           FROM student_profiles WHERE user_id = $1 LIMIT 1`,
          [targetUserId]
        );
        const spPrev = spExisting.rows[0] || {};
        const gender = b.gender !== undefined ? cleanOptionalText(b.gender) : spPrev.gender ?? null;
        const dob =
          b.date_of_birth !== undefined || b.dateOfBirth !== undefined || b.dob !== undefined
            ? cleanOptionalDate(b.date_of_birth ?? b.dateOfBirth ?? b.dob)
            : spPrev.date_of_birth ?? null;
        const guardianName =
          b.guardian_name !== undefined || b.guardianName !== undefined
            ? cleanOptionalText(b.guardian_name ?? b.guardianName)
            : spPrev.guardian_name ?? null;
        const guardianRel =
          b.guardian_rel !== undefined || b.guardianRel !== undefined
            ? cleanOptionalText(b.guardian_rel ?? b.guardianRel)
            : spPrev.guardian_rel ?? null;
        const finalAltMobile =
          b.alt_mobile !== undefined || b.altMobile !== undefined
            ? altMobile
            : spPrev.alt_mobile ?? null;
        const address = b.address !== undefined ? cleanOptionalText(b.address) : spPrev.address ?? null;

        let profileRow;
        if (spExisting.rowCount > 0) {
          const spUpd = await client.query(
            `UPDATE student_profiles
             SET student_name = $1, gender = $2, date_of_birth = $3, guardian_name = $4,
                 guardian_rel = $5, alt_mobile = $6, address = $7
             WHERE user_id = $8
             RETURNING student_name, gender, date_of_birth, guardian_name, guardian_rel, alt_mobile, address, joining_date`,
            [fullName, gender, dob, guardianName, guardianRel, finalAltMobile, address, targetUserId]
          );
          profileRow = spUpd.rows[0];
        } else {
          const spIns = await client.query(
            `INSERT INTO student_profiles (user_id, student_name, gender, date_of_birth, guardian_name, guardian_rel, alt_mobile, address)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
             RETURNING student_name, gender, date_of_birth, guardian_name, guardian_rel, alt_mobile, address, joining_date`,
            [targetUserId, fullName, gender, dob, guardianName, guardianRel, finalAltMobile, address]
          );
          profileRow = spIns.rows[0];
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
