import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { withTransaction } from '../db/pool.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { generateAcademyId } from '../utils/academyId.js';
import {
  checkDuplicates,
  cleanBloodGroup,
  cleanOptionalDate,
  cleanOptionalText,
  findBranchById,
  mapUniqueError,
  MOBILE_RE,
  serializeUser,
  validateBaseRegistration,
} from '../utils/users.js';
import {
  createOrUpdateFeePlanAndAdvance,
  formatPeriodLabel,
  makeReceiptNumber,
  syncAllCycleInvoices,
  toIsoDate,
} from '../services/billing.js';
import {
  admissionApprovedMessage,
  buildWhatsAppLink,
  customAnnouncementMessage,
  feeReminderMessage,
  paymentReceiptMessage,
} from '../services/whatsapp.js';
import {
  courseMatchesBatchDiscipline,
  syncBatchWithEnrolledStudents,
  syncStudentToMatchingBatches,
} from '../utils/disciplines.js';
import { normalizeCompetitionStats } from '../utils/competitionStats.js';
import { computeGrade } from './progressCard.js';
import { buildCourseScopedAttendance } from '../utils/attendance.js';

function resolveScopedBranchId(req) {
  if (req.user.role === 'super_admin') {
    const raw = req.query?.branchId ?? req.body?.branchId ?? req.body?.branch_id;
    const id = Number(raw);
    return Number.isInteger(id) && id > 0 ? id : null;
  }
  return req.user.branchId ? Number(req.user.branchId) : 0;
}

export function normalizeCoursesInput(rawCourses, fallbackCourse) {
  const arr = Array.isArray(rawCourses)
    ? rawCourses
    : typeof rawCourses === 'string' && rawCourses.trim()
      ? rawCourses.split(',')
      : fallbackCourse
        ? [fallbackCourse]
        : [];
  const unique = [];
  const seen = new Set();
  for (const c of arr) {
    const name = String(c || '').trim();
    if (name && !seen.has(name.toLowerCase())) {
      seen.add(name.toLowerCase());
      unique.push(name);
    }
  }
  return unique;
}

export async function applyStudentEnrollmentSetup(
  client,
  { studentUserId, branchId, courses = [], joiningDate }
) {
  const enrollDate = toIsoDate(joiningDate);
  const saved = [];
  for (const courseName of courses) {
    const existing = await client.query(
      `SELECT id, status, enrolled_at FROM student_enrollments WHERE student_user_id = $1 AND course_name = $2 LIMIT 1`,
      [studentUserId, courseName]
    );
    if (existing.rowCount > 0) {
      const row = existing.rows[0];
      const nextEnrollDate = row.status === 'active' && row.enrolled_at ? row.enrolled_at : enrollDate;
      const upd = await client.query(
        `UPDATE student_enrollments
         SET status = 'active', branch_id = $1, enrolled_at = $2
         WHERE id = $3
         RETURNING *`,
        [branchId, nextEnrollDate, row.id]
      );
      saved.push(upd.rows[0]);
    } else {
      const ins = await client.query(
        `INSERT INTO student_enrollments (student_user_id, branch_id, course_name, status, enrolled_at)
         VALUES ($1, $2, $3, 'active', $4)
         RETURNING *`,
        [studentUserId, branchId, courseName, enrollDate]
      );
      saved.push(ins.rows[0]);
    }
  }
  await syncStudentToMatchingBatches(client, { studentUserId, branchId, courses });
  return saved;
}

function computeStudentAge(dobValue) {
  if (!dobValue) return null;
  const dob = new Date(dobValue);
  if (Number.isNaN(dob.getTime())) return null;
  const now = new Date();
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const m = now.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < dob.getUTCDate())) {
    age -= 1;
  }
  return age >= 0 ? age : null;
}

function formatCourseDuration(joiningIso) {
  if (!joiningIso) return 'New Joiner';
  const start = new Date(joiningIso);
  if (Number.isNaN(start.getTime())) return '—';
  const now = new Date();
  const totalMonths =
    (now.getUTCFullYear() - start.getUTCFullYear()) * 12 +
    (now.getUTCMonth() - start.getUTCMonth());
  if (totalMonths <= 0) return 'Under 1 Month';
  if (totalMonths < 12) return `${totalMonths} Month${totalMonths === 1 ? '' : 's'}`;
  const years = Math.floor(totalMonths / 12);
  const rem = totalMonths % 12;
  return rem === 0
    ? `${years} Year${years === 1 ? '' : 's'}`
    : `${years} Yr${years === 1 ? '' : 's'} ${rem} Mo`;
}

const SEARCH_CATEGORY_KEYWORDS = {
  dance: ['dance', 'bharatanatyam', 'kuchipudi', 'folk', 'western', 'kolahalam'],
  dancer: ['dance', 'bharatanatyam', 'kuchipudi', 'folk', 'western', 'kolahalam'],
  dancers: ['dance', 'bharatanatyam', 'kuchipudi', 'folk', 'western', 'kolahalam'],
  dancing: ['dance', 'bharatanatyam', 'kuchipudi', 'folk', 'western', 'kolahalam'],
  music: ['music', 'vocal', 'keyboard', 'rhythm'],
  musician: ['music', 'vocal', 'keyboard', 'rhythm'],
  musicians: ['music', 'vocal', 'keyboard', 'rhythm'],
  singer: ['music', 'vocal'],
  singers: ['music', 'vocal'],
  singing: ['music', 'vocal'],
  actor: ['acting', 'drama', 'stage', 'camera', 'voice'],
  actors: ['acting', 'drama', 'stage', 'camera', 'voice'],
  acting: ['acting', 'drama', 'stage', 'camera', 'voice'],
  martial: ['karate', 'shotokan'],
  fighter: ['karate', 'shotokan'],
  fighters: ['karate', 'shotokan'],
};

function matchesStudentSearchTokens(student, query) {
  const tokens = String(query || '')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return false;

  const courses = (student.enrollments || []).map((e) => e.courseName).join(' ');
  const haystack = [
    student.academyId,
    student.fullName,
    student.mobileNumber,
    student.email,
    student.branchName,
    student.guardianName,
    courses,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return tokens.every((token) => {
    const candidates = SEARCH_CATEGORY_KEYWORDS[token] || [token];
    return candidates.some((kw) => haystack.includes(kw));
  });
}

export function createAdminPhase2Router(pool, upload = null, photoService = null) {
  const router = Router();
  const guard = [requireAuth, requireRole('super_admin', 'branch_admin')];
  const optionalPhotoUpload = upload ? upload.single('photo') : (_req, _res, next) => next();

  // ── Instant Student Search for Profile Inspector & Category Lists (RBAC branch-scoped) ──
  router.get('/students/search', ...guard, async (req, res, next) => {
    try {
      const q = String(req.query?.q || '').trim();
      if (!q) {
        return res.json({ students: [] });
      }

      const scopedBranchId = resolveScopedBranchId(req);
      const params = [];
      let where = `WHERE u.role = 'student_parent'`;

      if (scopedBranchId) {
        params.push(scopedBranchId);
        where += ` AND u.branch_id = $${params.length}`;
      }

      const stuRes = await pool.query(
        `SELECT u.id, u.academy_id, u.role, u.branch_id, u.full_name, u.mobile_number, u.email,
                u.photo_url, u.blood_group, u.status, u.created_at, b.name AS branch_name, b.base_code AS branch_code,
                sp.guardian_name
         FROM users u
         LEFT JOIN branches b ON b.id = u.branch_id
         LEFT JOIN student_profiles sp ON sp.user_id = u.id
         ${where}
         ORDER BY u.id DESC`,
        params
      );

      if (stuRes.rowCount === 0) {
        return res.json({ students: [] });
      }

      const enParams = [];
      const enWhere = scopedBranchId
        ? (enParams.push(scopedBranchId), `WHERE branch_id = $1 AND status = 'active'`)
        : `WHERE status = 'active'`;
      const enRes = await pool.query(
        `SELECT student_user_id, course_name, status FROM student_enrollments ${enWhere} ORDER BY id ASC`,
        enParams
      );

      const enrollMap = new Map();
      for (const e of enRes.rows) {
        if (!enrollMap.has(e.student_user_id)) enrollMap.set(e.student_user_id, []);
        enrollMap.get(e.student_user_id).push({ courseName: e.course_name, status: e.status });
      }

      const students = [];
      for (const row of stuRes.rows) {
        const serialized = {
          ...serializeUser(row),
          guardianName: row.guardian_name ?? null,
          enrollments: enrollMap.get(row.id) || [],
        };
        if (matchesStudentSearchTokens(serialized, q)) {
          students.push(serialized);
          if (students.length >= 100) break;
        }
      }

      return res.json({ students });
    } catch (err) {
      return next(err);
    }
  });

  // ── Full Student Profile Inspector Aggregation (RBAC branch-scoped) ──
  router.get('/students/:id/profile', ...guard, async (req, res, next) => {
    try {
      const studentId = Number(req.params.id);
      if (!Number.isInteger(studentId) || studentId <= 0) {
        return res.status(400).json({ error: 'Invalid student id' });
      }

      const stuRes = await pool.query(
        `SELECT u.id, u.academy_id, u.role, u.branch_id, u.full_name, u.mobile_number, u.email,
                u.photo_url, u.blood_group, u.status, u.created_at, u.last_login_at,
                b.name AS branch_name, b.base_code AS branch_code,
                sp.gender, sp.date_of_birth, sp.guardian_name, sp.guardian_rel,
                sp.alt_mobile, sp.address, sp.joining_date
         FROM users u
         LEFT JOIN branches b ON b.id = u.branch_id
         LEFT JOIN student_profiles sp ON sp.user_id = u.id
         WHERE u.id = $1 AND u.role = 'student_parent'
         LIMIT 1`,
        [studentId]
      );

      if (stuRes.rowCount === 0) {
        return res.status(404).json({ error: 'Student not found' });
      }

      const student = stuRes.rows[0];
      if (req.user.role === 'branch_admin' && Number(student.branch_id) !== Number(req.user.branchId)) {
        return res.status(403).json({ error: 'Access restricted to students in your assigned branch' });
      }

      const [enRes, batchRes, attRes, evalRes, planRes, invRes, payRes, awardRes, compStatsRes] = await Promise.all([
        pool.query(
          `SELECT se.id, se.course_name, se.status, se.enrolled_at, se.branch_id,
                  b.name AS branch_name, se.master_user_id, mu.full_name AS master_name
           FROM student_enrollments se
           LEFT JOIN branches b ON b.id = se.branch_id
           LEFT JOIN users mu ON mu.id = se.master_user_id
           WHERE se.student_user_id = $1
           ORDER BY se.enrolled_at ASC, se.id ASC`,
          [studentId]
        ),
        pool.query(
          `SELECT bs.batch_id, ba.name AS batch_name, ba.course_name, ba.schedule_days,
                  ba.start_time, ba.end_time, mu.full_name AS master_name
           FROM batch_students bs
           JOIN batches ba ON ba.id = bs.batch_id
           LEFT JOIN users mu ON mu.id = ba.master_user_id
           WHERE bs.student_user_id = $1 AND ba.is_active = TRUE
           ORDER BY ba.id ASC`,
          [studentId]
        ),
        pool.query(
          `SELECT sa.status, sa.attendance_date, bt.course_name
           FROM student_attendance sa
           LEFT JOIN batches bt ON bt.id = sa.batch_id
           WHERE sa.student_user_id = $1
           ORDER BY sa.attendance_date DESC`,
          [studentId]
        ),
        pool.query(
          `SELECT se.*, eu.full_name AS evaluator_name
           FROM student_evaluations se
           LEFT JOIN users eu ON eu.id = se.evaluated_by
           WHERE se.student_user_id = $1
           ORDER BY se.evaluated_at DESC, se.id DESC`,
          [studentId]
        ),
        pool.query(
          `SELECT monthly_amount, sibling_concession, cycle_day, concession_notes, is_active
           FROM fee_plans
           WHERE student_user_id = $1
           ORDER BY id DESC LIMIT 1`,
          [studentId]
        ),
        pool.query(
          `SELECT * FROM fee_invoices WHERE student_user_id = $1 ORDER BY billing_cycle_date ASC, id ASC`,
          [studentId]
        ),
        pool.query(
          `SELECT invoice_id, amount_paid, payment_method, receipt_number, paid_at
           FROM fee_payments
           WHERE student_user_id = $1
           ORDER BY paid_at DESC, id DESC`,
          [studentId]
        ),
        pool.query(
          `SELECT id, title, category, event_name, award_date, notes, created_at
           FROM student_awards
           WHERE student_user_id = $1
           ORDER BY award_date DESC NULLS LAST, id DESC`,
          [studentId]
        ),
        pool.query(
          `SELECT level, participated, participations, won
           FROM student_competition_stats
           WHERE student_user_id = $1`,
          [studentId]
        ),
      ]);

      const attSummary = buildCourseScopedAttendance(enRes.rows, attRes.rows);
      const activeEnrollments = enRes.rows.filter((e) => e.status === 'active');

      const latestEvalRaw = evalRes.rows[0] || null;
      let latestEval = null;
      if (latestEvalRaw) {
        const technique = Math.min(100, Math.round(Number(latestEvalRaw.stage_presence || 0) * 10));
        const expression = Math.min(100, Math.round(Number(latestEvalRaw.expressions || 0) * 10));
        const stagePresence = Math.min(100, Math.round(Number(latestEvalRaw.confidence || 0) * 10));
        const discipline = Math.min(100, Math.round(Number(latestEvalRaw.discipline || 0) * 10));
        const uniformCompliance = Math.min(100, Math.round(Number(latestEvalRaw.uniform_compliance || 0) * 10));
        const avg = (technique + expression + stagePresence + discipline + uniformCompliance) / 5;
        const overallScore = Math.max(0, Math.min(100, Math.round(avg - Number(latestEvalRaw.deductions || 0))));
        latestEval = {
          id: latestEvalRaw.id,
          technique,
          expression,
          stagePresence,
          discipline,
          uniformCompliance,
          deductions: Number(latestEvalRaw.deductions || 0),
          overallScore,
          grade: computeGrade(overallScore),
          notes: latestEvalRaw.notes,
          evaluatorName: latestEvalRaw.evaluator_name,
          evaluatedAt: latestEvalRaw.evaluated_at,
        };
      }

      const paymentByInvoice = new Map();
      for (const p of payRes.rows) {
        if (!paymentByInvoice.has(p.invoice_id)) {
          paymentByInvoice.set(p.invoice_id, p);
        }
      }

      const invoices = invRes.rows.map((inv) => {
        const pay = paymentByInvoice.get(inv.id);
        return {
          id: inv.id,
          periodLabel: inv.period_label,
          billingCycleDate: inv.billing_cycle_date,
          dueDate: inv.due_date,
          bucket: inv.bucket,
          status: inv.status,
          amountDue: Number(inv.amount_due || 0),
          amountPaid: Number(inv.amount_paid || 0),
          paymentDate: pay?.paid_at || null,
          receiptNumber: pay?.receipt_number || null,
          paymentMethod: pay?.payment_method || null,
          notes: inv.notes || null,
        };
      });

      const feePlan = planRes.rows[0]
        ? {
            monthlyAmount: Number(planRes.rows[0].monthly_amount || 0),
            siblingConcession: Number(planRes.rows[0].sibling_concession || 0),
            cycleDay: planRes.rows[0].cycle_day,
            concessionNotes: planRes.rows[0].concession_notes,
            isActive: planRes.rows[0].is_active,
          }
        : null;

      const awards = awardRes.rows.map((a) => ({
        id: a.id,
        title: a.title,
        category: a.category,
        eventName: a.event_name,
        awardDate: a.award_date,
        notes: a.notes,
      }));
      const giftsCount = awards.filter((a) => a.category === 'shawl' || a.category === 'memento').length;
      const joiningDate = student.joining_date || student.created_at;

      return res.json({
        profile: {
          ...serializeUser(student),
          gender: student.gender ?? null,
          dateOfBirth: student.date_of_birth ?? null,
          age: computeStudentAge(student.date_of_birth),
          guardianName: student.guardian_name ?? null,
          guardianRel: student.guardian_rel ?? null,
          altMobile: student.alt_mobile ?? null,
          address: student.address ?? null,
          joiningDate,
          durationLabel: formatCourseDuration(joiningDate),
        },
        enrollments: activeEnrollments.map((e) => ({
          id: e.id,
          courseName: e.course_name,
          status: e.status,
          enrolledAt: e.enrolled_at,
          branchName: e.branch_name,
          masterName: e.master_name,
        })),
        batches: batchRes.rows.map((b) => ({
          batchId: b.batch_id,
          batchName: b.batch_name,
          courseName: b.course_name,
          scheduleDays: b.schedule_days,
          startTime: b.start_time,
          endTime: b.end_time,
          masterName: b.master_name,
        })),
        attendance: attSummary,
        evaluations: {
          latest: latestEval,
          historyCount: evalRes.rows.length,
        },
        fees: {
          plan: feePlan,
          invoices,
          totalPaid: invoices
            .filter((i) => i.status === 'paid' || i.status === 'advance')
            .reduce((sum, i) => sum + (i.amountPaid || i.amountDue), 0),
          totalPending: invoices
            .filter((i) => i.status === 'pending' || i.status === 'partial')
            .reduce((sum, i) => sum + Math.max(0, i.amountDue - i.amountPaid), 0),
        },
        awards,
        competitionStats: normalizeCompetitionStats(compStatsRes.rows),
        awardsSummary: {
          totalCount: awards.length,
          giftsCount,
        },
      });
    } catch (err) {
      return next(err);
    }
  });

  // ── MODULE 1: Direct Student Creation, Student Lookup & Re-Enrollment ──
  router.post('/students/direct', ...guard, optionalPhotoUpload, async (req, res, next) => {
    let uploaded = { photoUrl: null, photoPublicId: null };
    try {
      const body = req.body || {};
      const scopedBranchId = req.user.role === 'branch_admin' ? Number(req.user.branchId) : body.branch_id ?? body.branchId;
      const { fields, data } = validateBaseRegistration(
        { ...body, branch_id: scopedBranchId },
        { requireBranch: true }
      );
      const altMobile = cleanOptionalText(body.alt_mobile ?? body.altMobile);
      if (altMobile && !MOBILE_RE.test(altMobile)) {
        fields.alt_mobile = 'Alternate mobile must be a valid 10-digit number';
      }
      if (Object.keys(fields).length > 0) {
        return res.status(400).json({ error: 'Validation failed', fields });
      }

      const branch = await findBranchById(pool, data.branchId);
      if (!branch) {
        return res.status(400).json({ error: 'Selected branch was not found' });
      }

      const dupFields = await checkDuplicates(pool, {
        mobileNumber: data.mobileNumber,
        email: data.email,
      });
      if (Object.keys(dupFields).length > 0) {
        return res.status(409).json({ error: Object.values(dupFields)[0], fields: dupFields });
      }

      if (req.file?.buffer && photoService) {
        uploaded = await photoService.uploadPhoto(req.file.buffer, {
          role: 'student_parent',
          branchName: branch.name,
        });
      }

      const bloodGroup = cleanBloodGroup(body.blood_group ?? body.bloodGroup);
      const courses = normalizeCoursesInput(body.courses, body.course_name ?? body.courseName);
      const joiningDate = cleanOptionalDate(body.joining_date ?? body.joiningDate) || toIsoDate(new Date());
      const passwordHash = await bcrypt.hash(data.password, 12);

      const result = await withTransaction(pool, async (client) => {
        const academyId = await generateAcademyId(client, {
          branchId: branch.id,
          baseCode: branch.base_code,
          role: 'student_parent',
        });

        const uRes = await client.query(
          `INSERT INTO users (
             academy_id, role, branch_id, full_name, mobile_number, email,
             password_hash, photo_url, photo_public_id, blood_group, status, created_by
           ) VALUES ($1, 'student_parent', $2, $3, $4, $5, $6, $7, $8, $9, 'active', $10)
           RETURNING id, academy_id, role, branch_id, full_name, mobile_number, email, photo_url, photo_public_id, blood_group, status, created_at`,
          [
            academyId,
            branch.id,
            data.fullName,
            data.mobileNumber,
            data.email,
            passwordHash,
            uploaded.photoUrl,
            uploaded.photoPublicId,
            bloodGroup,
            req.user.sub,
          ]
        );
        const userRow = uRes.rows[0];
        userRow.branch_name = branch.name;
        userRow.branch_code = branch.base_code;

        await client.query(
          `INSERT INTO student_profiles (
             user_id, student_name, gender, date_of_birth, guardian_name, guardian_rel, alt_mobile, address, joining_date
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            userRow.id,
            data.fullName,
            cleanOptionalText(body.gender),
            cleanOptionalDate(body.date_of_birth ?? body.dob),
            cleanOptionalText(body.guardian_name ?? body.guardianName),
            cleanOptionalText(body.guardian_rel ?? body.guardianRel),
            altMobile,
            cleanOptionalText(body.address),
            joiningDate,
          ]
        );

        const enrollments = await applyStudentEnrollmentSetup(client, {
          studentUserId: userRow.id,
          branchId: branch.id,
          courses,
          joiningDate,
        });

        const advAmtRaw = body.advance_amount ?? body.advanceAmount;
        const initialAdvanceRaw = body.initial_advance_paid ?? body.initialAdvancePaid;
        const initialAdvancePaid =
          advAmtRaw !== undefined && advAmtRaw !== null && String(advAmtRaw).trim() !== '' && Number(advAmtRaw) > 0
            ? Number(advAmtRaw)
            : initialAdvanceRaw === true || initialAdvanceRaw === 'true' || initialAdvanceRaw === '1';

        const billing = await createOrUpdateFeePlanAndAdvance(client, {
          studentUserId: userRow.id,
          branchId: branch.id,
          branchCode: branch.base_code,
          joiningDate,
          customMonthlyFee: body.custom_monthly_fee ?? body.customMonthlyFee,
          siblingConcession: body.sibling_concession ?? body.siblingConcession ?? 0,
          concessionNotes: cleanOptionalText(body.concession_notes ?? body.concessionNotes),
          initialAdvancePaid,
          paymentMethod: cleanOptionalText(body.payment_method ?? body.paymentMethod) || 'Cash',
          advancePaidAt: cleanOptionalDate(body.advance_paid_at ?? body.advancePaidAt),
          recordedBy: req.user.sub,
        });

        const prevPendingRaw = body.previous_pending_amount ?? body.previousPendingAmount;
        const prevPendingAmt =
          prevPendingRaw !== undefined && prevPendingRaw !== null && String(prevPendingRaw).trim() !== ''
            ? Number(prevPendingRaw)
            : 0;
        if (Number.isFinite(prevPendingAmt) && prevPendingAmt > 0) {
          const prevLabel =
            cleanOptionalText(body.previous_pending_notes ?? body.previousPendingNotes) ||
            'Previous Pending Balance';
          await client.query(
            `INSERT INTO fee_invoices (
               student_user_id, branch_id, billing_cycle_date, period_label,
               amount_due, amount_paid, bucket, status, due_date, notes
             ) VALUES ($1, $2, $3, $4, $5, 0, 'monthly', 'pending', $3, $6)`,
            [userRow.id, branch.id, joiningDate, prevLabel, prevPendingAmt, prevLabel]
          );
        }

        return {
          user: serializeUser(userRow),
          enrollments,
          billing,
          whatsappUrl: buildWhatsAppLink(
            userRow.mobile_number,
            admissionApprovedMessage({
              fullName: userRow.full_name,
              academyId: userRow.academy_id,
              branchName: branch.name,
              courses,
              feeAmount: billing.payableAmount,
            })
          ),
        };
      });

      return res.status(201).json(result);
    } catch (err) {
      if (photoService && uploaded.photoPublicId) {
        await photoService.deletePhoto(uploaded.photoPublicId).catch(() => {});
      }
      const uniqueErr = mapUniqueError(err);
      if (uniqueErr) return res.status(409).json(uniqueErr);
      return next(err);
    }
  });

  // Direct Master Entry (Super Admin only)
  router.post('/masters/direct', requireAuth, requireRole('super_admin'), optionalPhotoUpload, async (req, res, next) => {
    let uploaded = { photoUrl: null, photoPublicId: null };
    try {
      const body = req.body || {};
      const { fields, data } = validateBaseRegistration(body, { requireBranch: true });
      const specialization = cleanOptionalText(body.specialization);
      if (!specialization) {
        fields.specialization = 'Please select a specialization';
      }
      const salaryRaw = body.monthly_salary ?? body.monthlySalary;
      const monthlySalary =
        salaryRaw !== undefined && salaryRaw !== null && String(salaryRaw).trim() !== ''
          ? Number(salaryRaw)
          : null;
      if (monthlySalary !== null && (!Number.isFinite(monthlySalary) || monthlySalary < 0)) {
        fields.monthly_salary = 'Monthly salary must be a valid non-negative number';
      }
      if (Object.keys(fields).length > 0) {
        return res.status(400).json({ error: Object.values(fields)[0], fields });
      }

      const branch = await findBranchById(pool, data.branchId);
      if (!branch) {
        return res.status(400).json({ error: 'Selected branch was not found' });
      }

      const dupFields = await checkDuplicates(pool, {
        mobileNumber: data.mobileNumber,
        email: data.email,
      });
      if (Object.keys(dupFields).length > 0) {
        return res.status(409).json({ error: Object.values(dupFields)[0], fields: dupFields });
      }

      if (req.file?.buffer && photoService) {
        uploaded = await photoService.uploadPhoto(req.file.buffer, {
          role: 'master',
          branchName: branch.name,
        });
      }

      const bloodGroup = cleanBloodGroup(body.blood_group ?? body.bloodGroup);
      const joiningDate = cleanOptionalDate(body.joining_date ?? body.joiningDate) || toIsoDate(new Date());
      const passwordHash = await bcrypt.hash(data.password, 12);

      const created = await withTransaction(pool, async (client) => {
        const academyId = await generateAcademyId(client, {
          branchId: branch.id,
          baseCode: branch.base_code,
          role: 'master',
        });

        const uRes = await client.query(
          `INSERT INTO users (
             academy_id, role, branch_id, full_name, mobile_number, email,
             password_hash, photo_url, photo_public_id, blood_group, status, created_by
           ) VALUES ($1, 'master', $2, $3, $4, $5, $6, $7, $8, $9, 'active', $10)
           RETURNING id, academy_id, role, branch_id, full_name, mobile_number, email, photo_url, photo_public_id, blood_group, status, created_at`,
          [
            academyId,
            branch.id,
            data.fullName,
            data.mobileNumber,
            data.email,
            passwordHash,
            uploaded.photoUrl,
            uploaded.photoPublicId,
            bloodGroup,
            req.user.sub,
          ]
        );
        const userRow = uRes.rows[0];
        userRow.branch_name = branch.name;
        userRow.branch_code = branch.base_code;

        const mpRes = await client.query(
          `INSERT INTO master_profiles (user_id, specialization, monthly_salary, joining_date)
           VALUES ($1, $2, $3, $4)
           RETURNING specialization, monthly_salary, joining_date`,
          [userRow.id, specialization, monthlySalary, joiningDate]
        );

        return {
          user: serializeUser(userRow, mpRes.rows[0]),
          masterProfile: mpRes.rows[0],
        };
      });

      return res.status(201).json(created);
    } catch (err) {
      if (photoService && uploaded.photoPublicId) {
        await photoService.deletePhoto(uploaded.photoPublicId).catch(() => {});
      }
      const uniqueErr = mapUniqueError(err);
      if (uniqueErr) return res.status(409).json(uniqueErr);
      return next(err);
    }
  });

  // Full Student Profile Edit (Super Admin only)
  router.put('/students/:id', requireAuth, requireRole('super_admin'), async (req, res, next) => {
    try {
      const studentId = Number(req.params.id);
      if (!Number.isInteger(studentId) || studentId <= 0) {
        return res.status(400).json({ error: 'Invalid student id' });
      }

      const existingRes = await pool.query(
        `SELECT * FROM users WHERE id = $1 AND role = 'student_parent' LIMIT 1`,
        [studentId]
      );
      if (existingRes.rowCount === 0) {
        return res.status(404).json({ error: 'Student not found' });
      }
      const existing = existingRes.rows[0];
      const body = req.body || {};

      const fullName = String(body.full_name ?? body.fullName ?? existing.full_name).trim();
      const mobileNumber = String(body.mobile_number ?? body.mobileNumber ?? existing.mobile_number).trim();
      const emailRaw = body.email !== undefined ? String(body.email || '').trim().toLowerCase() : existing.email;
      const email = emailRaw || null;
      const branchId = body.branch_id ?? body.branchId ?? existing.branch_id;
      const status = ['active', 'inactive', 'pending_approval'].includes(body.status) ? body.status : existing.status;
      const newPassword = String(body.password ?? '');
      const altMobile = cleanOptionalText(body.alt_mobile ?? body.altMobile);

      const fields = {};
      if (!fullName || fullName.length < 2) fields.full_name = 'Full name is required';
      if (!MOBILE_RE.test(mobileNumber)) fields.mobile_number = 'Enter a valid 10-digit mobile number';
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fields.email = 'Enter a valid email address';
      if (altMobile && !MOBILE_RE.test(altMobile)) fields.alt_mobile = 'Alternate mobile must be a valid 10-digit number';
      if (newPassword && newPassword.length < 6) fields.password = 'New password must be at least 6 characters';
      if (!branchId || !Number.isInteger(Number(branchId))) fields.branch_id = 'Select a valid branch';
      if (Object.keys(fields).length > 0) {
        return res.status(400).json({ error: Object.values(fields)[0], fields });
      }

      const branch = await findBranchById(pool, Number(branchId));
      if (!branch) {
        return res.status(400).json({ error: 'Selected branch was not found' });
      }

      const dupFields = await checkDuplicates(pool, {
        mobileNumber,
        email,
        excludeUserId: studentId,
      });
      if (Object.keys(dupFields).length > 0) {
        return res.status(409).json({ error: Object.values(dupFields)[0], fields: dupFields });
      }

      const passwordHash = newPassword ? await bcrypt.hash(newPassword, 12) : existing.password_hash;
      const joiningDate = cleanOptionalDate(body.joining_date ?? body.joiningDate);
      const dob = cleanOptionalDate(body.date_of_birth ?? body.dateOfBirth);
      const gender = cleanOptionalText(body.gender);
      const guardianName = cleanOptionalText(body.guardian_name ?? body.guardianName);
      const guardianRel = cleanOptionalText(body.guardian_rel ?? body.guardianRel);
      const address = cleanOptionalText(body.address);
      const bloodGroup =
        body.blood_group !== undefined || body.bloodGroup !== undefined
          ? cleanBloodGroup(body.blood_group ?? body.bloodGroup)
          : existing.blood_group;
      const hasCoursesInput = body.courses !== undefined || body.course_name !== undefined || body.courseName !== undefined;
      const courses = hasCoursesInput ? normalizeCoursesInput(body.courses, body.course_name ?? body.courseName) : null;

      const ALLOWED_AWARD_CATS = new Set(['competition', 'first_prize', 'medal', 'shawl', 'memento', 'certificate']);
      const rawAwards = Array.isArray(body.newAwards ?? body.awards) ? (body.newAwards ?? body.awards) : [];
      const newAwards = [];
      for (const item of rawAwards) {
        if (!item || typeof item !== 'object') continue;
        const title = String(item.title || '').trim();
        const eventName = cleanOptionalText(item.eventName ?? item.event_name);
        const notes = cleanOptionalText(item.notes);
        if (!title && !eventName && !notes) continue;
        if (!title) {
          return res.status(400).json({ error: 'Award title is required for each added award' });
        }
        newAwards.push({
          title,
          category: ALLOWED_AWARD_CATS.has(item.category) ? item.category : 'certificate',
          eventName,
          awardDate: cleanOptionalDate(item.awardDate ?? item.award_date),
          notes,
        });
      }

      const updated = await withTransaction(pool, async (client) => {
        const uRes = await client.query(
          `UPDATE users
           SET full_name = $1, mobile_number = $2, email = $3, branch_id = $4,
               status = $5, password_hash = $6, blood_group = $7, updated_at = NOW()
           WHERE id = $8
           RETURNING id, academy_id, role, branch_id, full_name, mobile_number, email, photo_url, blood_group, status, created_at`,
          [fullName, mobileNumber, email, branch.id, status, passwordHash, bloodGroup, studentId]
        );
        const userRow = uRes.rows[0];
        userRow.branch_name = branch.name;
        userRow.branch_code = branch.base_code;

        const spExist = await client.query(`SELECT user_id FROM student_profiles WHERE user_id = $1 LIMIT 1`, [studentId]);
        if (spExist.rowCount === 0) {
          await client.query(
            `INSERT INTO student_profiles (
               user_id, student_name, gender, date_of_birth, guardian_name, guardian_rel, alt_mobile, address, joining_date
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
            [studentId, fullName, gender, dob, guardianName, guardianRel, altMobile, address, joiningDate]
          );
        } else {
          await client.query(
            `UPDATE student_profiles
             SET student_name = $1, gender = $2, date_of_birth = $3, guardian_name = $4,
                 guardian_rel = $5, alt_mobile = $6, address = $7,
                 joining_date = COALESCE($8, joining_date)
             WHERE user_id = $9`,
            [fullName, gender, dob, guardianName, guardianRel, altMobile, address, joiningDate, studentId]
          );
        }

        let enrollments = [];
        if (courses !== null) {
          if (courses.length > 0) {
            await client.query(
              `UPDATE student_enrollments
               SET status = 'dropped'
               WHERE student_user_id = $1 AND NOT (course_name = ANY($2::text[]))`,
              [studentId, courses]
            );
            // Remove student from batch_students for batches whose course is no longer active
            const bsRes = await client.query(
              `SELECT bs.batch_id, bt.course_name
               FROM batch_students bs
               JOIN batches bt ON bt.id = bs.batch_id
               WHERE bs.student_user_id = $1`,
              [studentId]
            );
            for (const bs of bsRes.rows) {
              const stillActive = courses.some((c) => courseMatchesBatchDiscipline(bs.course_name, c));
              if (!stillActive) {
                await client.query(
                  `DELETE FROM batch_students WHERE batch_id = $1 AND student_user_id = $2`,
                  [bs.batch_id, studentId]
                );
              }
            }
            enrollments = await applyStudentEnrollmentSetup(client, {
              studentUserId: studentId,
              branchId: branch.id,
              courses,
              joiningDate: toIsoDate(new Date()),
            });
          } else {
            await client.query(`UPDATE student_enrollments SET status = 'dropped' WHERE student_user_id = $1`, [studentId]);
            await client.query(`DELETE FROM batch_students WHERE student_user_id = $1`, [studentId]);
          }
        }

        const feeMonthlyRaw = body.monthly_amount ?? body.monthlyAmount ?? body.custom_monthly_fee ?? body.customMonthlyFee;
        const feeConcessionRaw = body.sibling_concession ?? body.siblingConcession;
        const feeCycleRaw = body.cycle_day ?? body.cycleDay;
        const feeNotes = cleanOptionalText(body.concession_notes ?? body.concessionNotes);
        if (feeMonthlyRaw !== undefined || feeConcessionRaw !== undefined || feeCycleRaw !== undefined || feeNotes !== null) {
          const fpRes = await client.query(`SELECT * FROM fee_plans WHERE student_user_id = $1 LIMIT 1`, [studentId]);
          if (fpRes.rowCount > 0) {
            const cur = fpRes.rows[0];
            const nextMonthly =
              feeMonthlyRaw !== undefined && String(feeMonthlyRaw).trim() !== ''
                ? Number(feeMonthlyRaw)
                : Number(cur.monthly_amount);
            const nextConcession =
              feeConcessionRaw !== undefined && String(feeConcessionRaw).trim() !== ''
                ? Number(feeConcessionRaw)
                : Number(cur.sibling_concession);
            const nextCycle =
              feeCycleRaw !== undefined && String(feeCycleRaw).trim() !== ''
                ? Math.min(28, Math.max(1, Math.round(Number(feeCycleRaw))))
                : cur.cycle_day;
            await client.query(
              `UPDATE fee_plans
               SET branch_id = $1, monthly_amount = $2, sibling_concession = $3,
                   cycle_day = $4, concession_notes = $5, updated_at = NOW()
               WHERE student_user_id = $6`,
              [branch.id, nextMonthly, nextConcession, nextCycle, feeNotes, studentId]
            );
            const nextNetMonthly = Math.max(0, nextMonthly - nextConcession);
            await client.query(
              `UPDATE fee_invoices
               SET amount_due = $1, updated_at = NOW()
               WHERE student_user_id = $2
                 AND bucket = 'monthly'
                 AND status = 'pending'
                 AND amount_paid = 0
                 AND notes = 'Monthly cycle fee'`,
              [nextNetMonthly, studentId]
            );
          } else if (feeMonthlyRaw !== undefined && String(feeMonthlyRaw).trim() !== '') {
            await createOrUpdateFeePlanAndAdvance(client, {
              studentUserId: studentId,
              branchId: branch.id,
              branchCode: branch.base_code,
              joiningDate: joiningDate || toIsoDate(new Date()),
              customMonthlyFee: feeMonthlyRaw,
              siblingConcession: feeConcessionRaw ?? 0,
              concessionNotes: feeNotes,
              initialAdvancePaid: false,
              recordedBy: req.user.sub,
            });
            if (feeCycleRaw !== undefined && String(feeCycleRaw).trim() !== '') {
              const explicitCycle = Math.min(28, Math.max(1, Math.round(Number(feeCycleRaw))));
              await client.query(
                `UPDATE fee_plans SET cycle_day = $1, updated_at = NOW() WHERE student_user_id = $2`,
                [explicitCycle, studentId]
              );
            }
          }
        }

        for (const aw of newAwards) {
          await client.query(
            `INSERT INTO student_awards (student_user_id, title, category, event_name, award_date, notes, recorded_by)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [studentId, aw.title, aw.category, aw.eventName, aw.awardDate, aw.notes, req.user.sub]
          );
        }

        const rawCompStats = body.competition_stats ?? body.competitionStats;
        if (Array.isArray(rawCompStats)) {
          const normalizedStats = normalizeCompetitionStats(rawCompStats);
          for (const item of normalizedStats) {
            await client.query(
              `INSERT INTO student_competition_stats (student_user_id, level, participated, participations, won, updated_at)
               VALUES ($1, $2, $3, $4, $5, NOW())
               ON CONFLICT (student_user_id, level)
               DO UPDATE SET participated = EXCLUDED.participated,
                             participations = EXCLUDED.participations,
                             won = EXCLUDED.won,
                             updated_at = NOW()`,
              [studentId, item.level, item.participated, item.participations, item.won]
            );
          }
        }

        const [awardsRes, compStatsRes] = await Promise.all([
          client.query(
            `SELECT id, title, category, event_name, award_date, notes, created_at
             FROM student_awards
             WHERE student_user_id = $1
             ORDER BY award_date DESC NULLS LAST, id DESC`,
            [studentId]
          ),
          client.query(
            `SELECT level, participated, participations, won
             FROM student_competition_stats
             WHERE student_user_id = $1`,
            [studentId]
          ),
        ]);

        return {
          user: serializeUser(userRow),
          enrollments,
          awards: awardsRes.rows.map((a) => ({
            id: a.id,
            title: a.title,
            category: a.category,
            eventName: a.event_name,
            awardDate: a.award_date,
            notes: a.notes,
          })),
          competitionStats: normalizeCompetitionStats(compStatsRes.rows),
        };
      });

      return res.json(updated);
    } catch (err) {
      const uniqueErr = mapUniqueError(err);
      if (uniqueErr) return res.status(409).json(uniqueErr);
      return next(err);
    }
  });

  // Update existing student profile details and enrolled courses (RBAC branch-scoped)
  router.patch('/students/:id', ...guard, async (req, res, next) => {
    try {
      const studentId = Number(req.params.id);
      if (!Number.isInteger(studentId) || studentId <= 0) {
        return res.status(400).json({ error: 'Invalid student id' });
      }
      const body = req.body || {};

      const existingRes = await pool.query(
        `SELECT u.*, b.name AS branch_name, b.base_code AS branch_code
         FROM users u
         LEFT JOIN branches b ON b.id = u.branch_id
         WHERE u.id = $1 AND u.role = 'student_parent'
         LIMIT 1`,
        [studentId]
      );
      if (existingRes.rowCount === 0) {
        return res.status(404).json({ error: 'Student account not found' });
      }
      const target = existingRes.rows[0];
      if (req.user.role === 'branch_admin' && Number(target.branch_id) !== Number(req.user.branchId)) {
        return res.status(403).json({ error: 'Cannot edit student from another branch' });
      }

      const fullName = cleanOptionalText(body.full_name ?? body.fullName) || target.full_name;
      const mobileNumber = cleanOptionalText(body.mobile_number ?? body.mobileNumber) || target.mobile_number;
      if (!MOBILE_RE.test(mobileNumber)) {
        return res.status(400).json({ error: 'Valid 10-digit mobile number is required' });
      }
      const email = body.email !== undefined ? cleanOptionalText(body.email) : target.email;
      const altMobile = body.alt_mobile !== undefined || body.altMobile !== undefined
        ? cleanOptionalText(body.alt_mobile ?? body.altMobile)
        : undefined;
      if (altMobile && !MOBILE_RE.test(altMobile)) {
        return res.status(400).json({ error: 'Alternate mobile must be a valid 10-digit number' });
      }

      let branchId = target.branch_id;
      let branchName = target.branch_name;
      let branchCode = target.branch_code;
      if (req.user.role === 'super_admin' && (body.branch_id || body.branchId)) {
        const b = await findBranchById(pool, body.branch_id ?? body.branchId);
        if (!b) return res.status(400).json({ error: 'Selected branch was not found' });
        branchId = b.id;
        branchName = b.name;
        branchCode = b.base_code;
      }

      const dupCheck = await pool.query(
        `SELECT mobile_number, email FROM users
         WHERE id <> $1 AND (mobile_number = $2 OR ($3::text IS NOT NULL AND LOWER(email) = LOWER($3)))
         LIMIT 1`,
        [studentId, mobileNumber, email]
      );
      if (dupCheck.rowCount > 0) {
        return res.status(409).json({ error: 'Mobile number or email is already used by another account' });
      }

      const updatedPayload = await withTransaction(pool, async (client) => {
        const uUpd = await client.query(
          `UPDATE users
           SET full_name = $1, mobile_number = $2, email = $3, branch_id = $4, updated_at = NOW()
           WHERE id = $5
           RETURNING id, academy_id, role, branch_id, full_name, mobile_number, email, photo_url, status, created_at`,
          [fullName, mobileNumber, email, branchId, studentId]
        );
        const userRow = uUpd.rows[0];
        userRow.branch_name = branchName;
        userRow.branch_code = branchCode;

        const existingProf = await client.query(
          `SELECT * FROM student_profiles WHERE user_id = $1 LIMIT 1`,
          [studentId]
        );
        const prev = existingProf.rows[0] || {};
        const nextGender = body.gender !== undefined ? cleanOptionalText(body.gender) : prev.gender ?? null;
        const nextDob = body.date_of_birth !== undefined || body.dob !== undefined
          ? cleanOptionalDate(body.date_of_birth ?? body.dob)
          : prev.date_of_birth ?? null;
        const nextGuardian = body.guardian_name !== undefined || body.guardianName !== undefined
          ? cleanOptionalText(body.guardian_name ?? body.guardianName)
          : prev.guardian_name ?? null;
        const nextRel = body.guardian_rel !== undefined || body.guardianRel !== undefined
          ? cleanOptionalText(body.guardian_rel ?? body.guardianRel)
          : prev.guardian_rel ?? null;
        const nextAlt = altMobile !== undefined ? altMobile : prev.alt_mobile ?? null;
        const nextAddr = body.address !== undefined ? cleanOptionalText(body.address) : prev.address ?? null;
        const nextJoin = body.joining_date !== undefined || body.joiningDate !== undefined
          ? cleanOptionalDate(body.joining_date ?? body.joiningDate)
          : prev.joining_date ?? null;

        if (existingProf.rowCount === 0) {
          await client.query(
            `INSERT INTO student_profiles (
               user_id, student_name, gender, date_of_birth, guardian_name, guardian_rel, alt_mobile, address, joining_date
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
            [studentId, fullName, nextGender, nextDob, nextGuardian, nextRel, nextAlt, nextAddr, nextJoin]
          );
        } else {
          await client.query(
            `UPDATE student_profiles
             SET student_name = $1, gender = $2, date_of_birth = $3, guardian_name = $4,
                 guardian_rel = $5, alt_mobile = $6, address = $7, joining_date = $8
             WHERE user_id = $9`,
            [fullName, nextGender, nextDob, nextGuardian, nextRel, nextAlt, nextAddr, nextJoin, studentId]
          );
        }

        let enrollments = [];
        if (body.courses !== undefined) {
          const courses = normalizeCoursesInput(body.courses);
          await client.query(
            `UPDATE student_enrollments SET status = 'dropped' WHERE student_user_id = $1`,
            [studentId]
          );
          if (courses.length > 0) {
            enrollments = await applyStudentEnrollmentSetup(client, {
              studentUserId: studentId,
              branchId,
              courses,
              joiningDate: nextJoin || new Date().toISOString().slice(0, 10),
            });
          }
        } else {
          const curEn = await client.query(
            `SELECT * FROM student_enrollments WHERE student_user_id = $1 AND status = 'active' ORDER BY id ASC`,
            [studentId]
          );
          enrollments = curEn.rows;
        }

        return { user: serializeUser(userRow), enrollments };
      });

      return res.json(updatedPayload);
    } catch (err) {
      const uniqueErr = mapUniqueError(err);
      if (uniqueErr) return res.status(409).json(uniqueErr);
      return next(err);
    }
  });

  // Lookup existing/dropped student by Academy ID, mobile, or email for Re-enrollment
  router.get('/students/lookup', ...guard, async (req, res, next) => {
    try {
      const q = String(req.query?.q || '').trim();
      if (!q) {
        return res.status(400).json({ error: 'Search query (Academy ID, mobile, or email) is required' });
      }

      const params = [q, `%${q}%`];
      let where = `WHERE u.role = 'student_parent' AND (LOWER(u.academy_id) = LOWER($1) OR u.mobile_number = $1 OR LOWER(u.email) = LOWER($1) OR LOWER(u.full_name) LIKE LOWER($2))`;
      if (req.user.role === 'branch_admin') {
        params.push(Number(req.user.branchId));
        where += ` AND u.branch_id = $${params.length}`;
      }

      const stuRes = await pool.query(
        `SELECT u.id, u.academy_id, u.role, u.branch_id, u.full_name, u.mobile_number, u.email,
                u.photo_url, u.blood_group, u.status, u.created_at, b.name AS branch_name, b.base_code AS branch_code,
                sp.guardian_name, sp.joining_date,
                fp.monthly_amount, fp.sibling_concession, fp.cycle_day
         FROM users u
         LEFT JOIN branches b ON b.id = u.branch_id
         LEFT JOIN student_profiles sp ON sp.user_id = u.id
         LEFT JOIN fee_plans fp ON fp.student_user_id = u.id
         ${where}
         ORDER BY u.id DESC
         LIMIT 10`,
        params
      );

      const students = [];
      for (const row of stuRes.rows) {
        const enRes = await pool.query(
          `SELECT id, course_name, status, enrolled_at FROM student_enrollments WHERE student_user_id = $1 ORDER BY id ASC`,
          [row.id]
        );
        students.push({
          ...serializeUser(row),
          guardianName: row.guardian_name ?? null,
          joiningDate: row.joining_date ?? row.created_at,
          feePlan: row.monthly_amount != null
            ? {
                monthlyAmount: Number(row.monthly_amount),
                siblingConcession: Number(row.sibling_concession || 0),
                cycleDay: row.cycle_day,
              }
            : null,
          enrollments: enRes.rows.map((e) => ({
            id: e.id,
            courseName: e.course_name,
            status: e.status,
            enrolledAt: e.enrolled_at,
          })),
        });
      }

      return res.json({ students });
    } catch (err) {
      return next(err);
    }
  });

  // Reactivate returning/dropped student preserving their original academy_id
  router.post('/students/:id/re-enroll', ...guard, async (req, res, next) => {
    try {
      const studentId = Number(req.params.id);
      if (!Number.isInteger(studentId) || studentId <= 0) {
        return res.status(400).json({ error: 'Invalid student id' });
      }
      const body = req.body || {};
      const courses = normalizeCoursesInput(body.courses, body.course_name ?? body.courseName);
      const rejoinDate = cleanOptionalDate(body.joining_date ?? body.rejoinDate) || toIsoDate(new Date());

      const existingRes = await pool.query(
        `SELECT u.*, b.name AS branch_name, b.base_code AS branch_code
         FROM users u
         LEFT JOIN branches b ON b.id = u.branch_id
         WHERE u.id = $1 AND u.role = 'student_parent'
         LIMIT 1`,
        [studentId]
      );
      const target = existingRes.rows[0];
      if (!target) {
        return res.status(404).json({ error: 'Student account not found' });
      }
      if (req.user.role === 'branch_admin' && Number(target.branch_id) !== Number(req.user.branchId)) {
        return res.status(403).json({ error: 'Cannot re-enroll student from another branch' });
      }

      const targetBranchId =
        req.user.role === 'super_admin' && body.branch_id
          ? Number(body.branch_id)
          : Number(target.branch_id);
      const branch = await findBranchById(pool, targetBranchId);
      if (!branch) {
        return res.status(400).json({ error: 'Branch not found' });
      }

      const result = await withTransaction(pool, async (client) => {
        const upd = await client.query(
          `UPDATE users
           SET status = 'active', branch_id = $1, updated_at = NOW()
           WHERE id = $2
           RETURNING id, academy_id, role, branch_id, full_name, mobile_number, email, photo_url, status, created_at`,
          [branch.id, studentId]
        );
        const updated = upd.rows[0];
        updated.branch_name = branch.name;
        updated.branch_code = branch.base_code;

        // Keep existing joining_date if already set; only fill if NULL
        await client.query(
          `UPDATE student_profiles SET joining_date = COALESCE(joining_date, $1) WHERE user_id = $2`,
          [rejoinDate, studentId]
        );

        const enrollments = await applyStudentEnrollmentSetup(client, {
          studentUserId: studentId,
          branchId: branch.id,
          courses,
          joiningDate: rejoinDate,
        });

        let billing = null;
        if (
          body.custom_monthly_fee != null ||
          body.sibling_concession != null ||
          body.initial_advance_paid
        ) {
          billing = await createOrUpdateFeePlanAndAdvance(client, {
            studentUserId: studentId,
            branchId: branch.id,
            branchCode: branch.base_code,
            joiningDate: rejoinDate,
            customMonthlyFee: body.custom_monthly_fee ?? body.customMonthlyFee,
            siblingConcession: body.sibling_concession ?? body.siblingConcession ?? 0,
            concessionNotes: cleanOptionalText(body.concession_notes ?? body.concessionNotes),
            initialAdvancePaid: body.initial_advance_paid ?? body.initialAdvancePaid ?? false,
            paymentMethod: cleanOptionalText(body.payment_method ?? body.paymentMethod) || 'Cash',
            recordedBy: req.user.sub,
          });
        }

        return {
          user: serializeUser(updated),
          enrollments,
          billing,
        };
      });

      return res.json(result);
    } catch (err) {
      return next(err);
    }
  });

  // ── MODULE 2: Cycle-Based Fee Ledger, Sync, Extra Fees, Mark Received, Receipts ──
  router.get('/fees', ...guard, async (req, res, next) => {
    try {
      const branchId = resolveScopedBranchId(req);
      const bucketFilter = cleanOptionalText(req.query?.bucket);
      const statusFilter = cleanOptionalText(req.query?.status);

      const invParams = [];
      const clauses = [];
      if (branchId) {
        invParams.push(branchId);
        clauses.push(`fi.branch_id = $${invParams.length}`);
      }
      if (bucketFilter) {
        invParams.push(bucketFilter);
        clauses.push(`fi.bucket = $${invParams.length}`);
      }
      if (statusFilter) {
        invParams.push(statusFilter);
        clauses.push(`fi.status = $${invParams.length}`);
      }
      const whereClause = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';

      const invRes = await pool.query(
        `SELECT fi.*, u.academy_id, u.full_name, u.mobile_number,
                b.name AS branch_name, b.base_code AS branch_code
         FROM fee_invoices fi
         JOIN users u ON u.id = fi.student_user_id
         LEFT JOIN branches b ON b.id = fi.branch_id
         ${whereClause}
         ORDER BY fi.billing_cycle_date DESC, fi.id DESC
         LIMIT 250`,
        invParams
      );

      const payParams = [];
      const payWhere = branchId ? (payParams.push(branchId), `WHERE fi.branch_id = $1`) : '';
      const payRes = await pool.query(
        `SELECT fp.*, fi.period_label, fi.bucket, u.academy_id, u.full_name, b.name AS branch_name
         FROM fee_payments fp
         JOIN fee_invoices fi ON fi.id = fp.invoice_id
         JOIN users u ON u.id = fp.student_user_id
         LEFT JOIN branches b ON b.id = fi.branch_id
         ${payWhere}
         ORDER BY fp.paid_at DESC, fp.id DESC
         LIMIT 100`,
        payParams
      );

      const invoices = invRes.rows.map((r) => ({
        id: r.id,
        studentUserId: r.student_user_id,
        academyId: r.academy_id,
        fullName: r.full_name,
        mobileNumber: r.mobile_number,
        branchId: r.branch_id,
        branchName: r.branch_name,
        billingCycleDate: r.billing_cycle_date,
        periodLabel: r.period_label,
        amountDue: Number(r.amount_due),
        amountPaid: Number(r.amount_paid),
        bucket: r.bucket,
        status: r.status,
        dueDate: r.due_date,
        notes: r.notes,
      }));

      const summary = {
        advanceTotal: invoices.filter((i) => i.status === 'advance').reduce((s, i) => s + i.amountPaid, 0),
        advanceCount: invoices.filter((i) => i.status === 'advance').length,
        paidTotal: invoices
          .filter((i) => i.status === 'paid' || i.status === 'partial')
          .reduce((s, i) => s + i.amountPaid, 0),
        paidCount: invoices.filter((i) => i.status === 'paid').length,
        partialTotal: invoices.filter((i) => i.status === 'partial').reduce((s, i) => s + i.amountPaid, 0),
        partialDueTotal: invoices
          .filter((i) => i.status === 'partial')
          .reduce((s, i) => s + Math.max(0, i.amountDue - i.amountPaid), 0),
        partialCount: invoices.filter((i) => i.status === 'partial').length,
        pendingTotal: invoices
          .filter((i) => i.status === 'pending' || i.status === 'partial')
          .reduce((s, i) => s + Math.max(0, i.amountDue - i.amountPaid), 0),
        pendingCount: invoices.filter((i) => i.status === 'pending' || i.status === 'partial').length,
      };

      return res.json({
        summary,
        invoices,
        payments: payRes.rows.map((p) => ({
          id: p.id,
          invoiceId: p.invoice_id,
          studentUserId: p.student_user_id,
          academyId: p.academy_id,
          fullName: p.full_name,
          branchName: p.branch_name,
          amountPaid: Number(p.amount_paid),
          paymentMethod: p.payment_method,
          receiptNumber: p.receipt_number,
          paidAt: p.paid_at,
          periodLabel: p.period_label,
          bucket: p.bucket,
          notes: p.notes || null,
        })),
      });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/fees/sync-cycles', ...guard, async (req, res, next) => {
    try {
      const branchId = resolveScopedBranchId(req);
      const refDate = req.body?.referenceDate ? new Date(`${toIsoDate(req.body.referenceDate)}T00:00:00Z`) : new Date();
      const created = await syncAllCycleInvoices(pool, { branchId, referenceDate: refDate });
      return res.json({ createdCount: created.length, invoices: created });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/fees/extra', ...guard, async (req, res, next) => {
    try {
      const body = req.body || {};
      const studentUserId = Number(body.studentUserId ?? body.student_user_id);
      const bucket = body.bucket === 'uniform' ? 'uniform' : 'extra';
      const amount = Number(body.amountDue ?? body.amount);
      const label = cleanOptionalText(body.periodLabel ?? body.label) || (bucket === 'uniform' ? 'Academy Uniform' : 'Special Workshop / Extra Fee');
      const dueDate = cleanOptionalDate(body.dueDate) || toIsoDate(new Date());

      if (!Number.isInteger(studentUserId) || studentUserId <= 0 || !Number.isFinite(amount) || amount <= 0) {
        return res.status(400).json({ error: 'Valid student and positive fee amount are required' });
      }

      const stuRes = await pool.query(
        `SELECT id, branch_id FROM users WHERE id = $1 AND role = 'student_parent' LIMIT 1`,
        [studentUserId]
      );
      const stu = stuRes.rows[0];
      if (!stu) return res.status(404).json({ error: 'Student not found' });
      if (req.user.role === 'branch_admin' && Number(stu.branch_id) !== Number(req.user.branchId)) {
        return res.status(403).json({ error: 'Cannot add fees for another branch' });
      }

      const ins = await pool.query(
        `INSERT INTO fee_invoices (
           student_user_id, branch_id, billing_cycle_date, period_label,
           amount_due, amount_paid, bucket, status, due_date, notes
         ) VALUES ($1, $2, $3, $4, $5, 0, $6, 'pending', $3, $7)
         RETURNING *`,
        [studentUserId, stu.branch_id, dueDate, label, amount, bucket, cleanOptionalText(body.notes)]
      );
      return res.status(201).json({ invoice: ins.rows[0] });
    } catch (err) {
      return next(err);
    }
  });

  // Add older / historical fee record (Paid, Partial, or Pending) for existing academy students
  router.post('/fees/older', ...guard, async (req, res, next) => {
    try {
      const body = req.body || {};
      const studentUserId = Number(body.studentUserId ?? body.student_user_id);
      const bucket = ['monthly', 'uniform', 'extra'].includes(body.bucket) ? body.bucket : 'monthly';
      const cycleDate =
        cleanOptionalDate(body.billingCycleDate ?? body.billing_cycle_date) || toIsoDate(new Date());
      const periodLabel =
        cleanOptionalText(body.periodLabel ?? body.period_label) ||
        `${formatPeriodLabel(cycleDate)} ${bucket === 'monthly' ? 'Monthly Fee' : bucket === 'uniform' ? 'Uniform Fee' : 'Extra Fee'}`;
      const amountDue = Number(body.amountDue ?? body.amount_due ?? body.amount);
      const requestedStatus = ['pending', 'paid', 'partial'].includes(body.status) ? body.status : 'pending';
      const notes = cleanOptionalText(body.notes);

      if (!Number.isInteger(studentUserId) || studentUserId <= 0 || !Number.isFinite(amountDue) || amountDue <= 0) {
        return res.status(400).json({ error: 'Valid student and positive fee amount are required' });
      }

      let amountPaid = 0;
      if (requestedStatus === 'paid') {
        amountPaid = amountDue;
      } else if (requestedStatus === 'partial') {
        const rawPaid = Number(body.amountPaid ?? body.amount_paid);
        if (!Number.isFinite(rawPaid) || rawPaid <= 0 || rawPaid >= amountDue) {
          return res.status(400).json({ error: 'For partial status, amount paid must be greater than 0 and less than total fee' });
        }
        amountPaid = rawPaid;
      }

      const stuRes = await pool.query(
        `SELECT id, branch_id FROM users WHERE id = $1 AND role = 'student_parent' LIMIT 1`,
        [studentUserId]
      );
      const stu = stuRes.rows[0];
      if (!stu) return res.status(404).json({ error: 'Student not found' });
      if (req.user.role === 'branch_admin' && Number(stu.branch_id) !== Number(req.user.branchId)) {
        return res.status(403).json({ error: 'Cannot add fees for another branch' });
      }

      const paymentMethod = cleanOptionalText(body.paymentMethod ?? body.payment_method) || 'Cash';
      const paidAtDate = cleanOptionalDate(body.paidAt ?? body.paid_at);

      const out = await withTransaction(pool, async (client) => {
        const invIns = await client.query(
          `INSERT INTO fee_invoices (
             student_user_id, branch_id, billing_cycle_date, period_label,
             amount_due, amount_paid, bucket, status, due_date, notes
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $3, $9)
           RETURNING *`,
          [studentUserId, stu.branch_id, cycleDate, periodLabel, amountDue, amountPaid, bucket, requestedStatus, notes]
        );
        const invoice = invIns.rows[0];

        let payment = null;
        if (amountPaid > 0) {
          const receiptNumber = makeReceiptNumber();
          const payIns = paidAtDate
            ? await client.query(
                `INSERT INTO fee_payments (
                   invoice_id, student_user_id, amount_paid, payment_method, receipt_number, paid_at, recorded_by, notes
                 ) VALUES ($1, $2, $3, $4, $5, $6::timestamptz, $7, $8)
                 RETURNING *`,
                [invoice.id, studentUserId, amountPaid, paymentMethod, receiptNumber, `${paidAtDate}T12:00:00Z`, req.user.sub, notes]
              )
            : await client.query(
                `INSERT INTO fee_payments (
                   invoice_id, student_user_id, amount_paid, payment_method, receipt_number, recorded_by, notes
                 ) VALUES ($1, $2, $3, $4, $5, $6, $7)
                 RETURNING *`,
                [invoice.id, studentUserId, amountPaid, paymentMethod, receiptNumber, req.user.sub, notes]
              );
          payment = payIns.rows[0];
        }

        return { invoice, payment };
      });

      return res.status(201).json(out);
    } catch (err) {
      return next(err);
    }
  });

  // One-step direct offline fee recording (Cash / PhonePe / UPI — Full, Advance, or Half/Partial)
  router.post('/fees/record-offline', ...guard, async (req, res, next) => {
    try {
      const body = req.body || {};
      const studentUserId = Number(body.studentUserId ?? body.student_user_id);
      const bucket = ['monthly', 'advance', 'uniform', 'extra'].includes(body.bucket)
        ? body.bucket
        : 'monthly';
      const amountPaid = Number(body.amountPaid ?? body.amount_paid);
      const rawTotal = body.totalAmount ?? body.total_amount ?? body.amountDue ?? body.amount_due;
      const totalAmount =
        rawTotal !== undefined && rawTotal !== null && String(rawTotal).trim() !== ''
          ? Number(rawTotal)
          : amountPaid;
      const paymentMethod = cleanOptionalText(body.paymentMethod ?? body.payment_method) || 'Cash';
      const paidAtDate = cleanOptionalDate(body.paidAt ?? body.paid_at);
      const notes = cleanOptionalText(body.notes);
      const cycleDate = cleanOptionalDate(body.billingCycleDate ?? body.billing_cycle_date) || toIsoDate(new Date());
      const periodLabel =
        cleanOptionalText(body.periodLabel ?? body.period_label) || formatPeriodLabel(cycleDate);

      if (!Number.isInteger(studentUserId) || studentUserId <= 0 || !Number.isFinite(amountPaid) || amountPaid <= 0) {
        return res.status(400).json({ error: 'Valid student and positive payment amount are required' });
      }
      if (!Number.isFinite(totalAmount) || totalAmount < amountPaid) {
        return res.status(400).json({ error: 'Total fee amount must be greater than or equal to amount paid' });
      }

      const stuRes = await pool.query(
        `SELECT id, branch_id, academy_id, full_name, mobile_number
         FROM users WHERE id = $1 AND role = 'student_parent' LIMIT 1`,
        [studentUserId]
      );
      const stu = stuRes.rows[0];
      if (!stu) return res.status(404).json({ error: 'Student not found' });
      if (req.user.role === 'branch_admin' && Number(stu.branch_id) !== Number(req.user.branchId)) {
        return res.status(403).json({ error: 'Cannot record fees for another branch' });
      }

      const status =
        amountPaid >= totalAmount
          ? bucket === 'advance'
            ? 'advance'
            : 'paid'
          : 'partial';
      const remainingBalance = Math.max(0, totalAmount - amountPaid);

      const out = await withTransaction(pool, async (client) => {
        const invIns = await client.query(
          `INSERT INTO fee_invoices (
             student_user_id, branch_id, billing_cycle_date, period_label,
             amount_due, amount_paid, bucket, status, due_date, notes
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $3, $9)
           RETURNING *`,
          [studentUserId, stu.branch_id, cycleDate, periodLabel, totalAmount, amountPaid, bucket, status, notes]
        );
        const invoice = invIns.rows[0];
        const receiptNumber = makeReceiptNumber();
        const payIns = paidAtDate
          ? await client.query(
              `INSERT INTO fee_payments (
                 invoice_id, student_user_id, amount_paid, payment_method, receipt_number, paid_at, recorded_by, notes
               ) VALUES ($1, $2, $3, $4, $5, $6::timestamptz, $7, $8)
               RETURNING *`,
              [invoice.id, studentUserId, amountPaid, paymentMethod, receiptNumber, `${paidAtDate}T12:00:00Z`, req.user.sub, notes]
            )
          : await client.query(
              `INSERT INTO fee_payments (
                 invoice_id, student_user_id, amount_paid, payment_method, receipt_number, recorded_by, notes
               ) VALUES ($1, $2, $3, $4, $5, $6, $7)
               RETURNING *`,
              [invoice.id, studentUserId, amountPaid, paymentMethod, receiptNumber, req.user.sub, notes]
            );
        return { invoice, payment: payIns.rows[0] };
      });

      const whatsappUrl = buildWhatsAppLink(
        stu.mobile_number,
        paymentReceiptMessage({
          fullName: stu.full_name,
          academyId: stu.academy_id,
          periodLabel,
          amountPaid,
          receiptNumber: out.payment.receipt_number,
          remainingBalance,
        })
      );

      return res.status(201).json({ ...out, remainingBalance, whatsappUrl });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/fees/:invoiceId/mark-received', ...guard, async (req, res, next) => {
    try {
      const invoiceId = Number(req.params.invoiceId);
      if (!Number.isInteger(invoiceId) || invoiceId <= 0) {
        return res.status(400).json({ error: 'Invalid invoice id' });
      }

      const method = cleanOptionalText(req.body?.paymentMethod ?? req.body?.payment_method) || 'Cash';
      const paidAtDate = cleanOptionalDate(req.body?.paidAt ?? req.body?.paid_at);
      const notes = cleanOptionalText(req.body?.notes);

      const invRes = await pool.query(
        `SELECT fi.*, u.academy_id, u.full_name, u.mobile_number
         FROM fee_invoices fi
         JOIN users u ON u.id = fi.student_user_id
         WHERE fi.id = $1
         LIMIT 1`,
        [invoiceId]
      );
      const inv = invRes.rows[0];
      if (!inv) return res.status(404).json({ error: 'Invoice not found' });
      if (req.user.role === 'branch_admin' && Number(inv.branch_id) !== Number(req.user.branchId)) {
        return res.status(403).json({ error: 'Cannot collect fees for another branch' });
      }
      if (inv.status === 'paid' || inv.status === 'advance') {
        return res.status(409).json({ error: 'Invoice is already cleared' });
      }

      const amountRemaining = Math.max(0, Number(inv.amount_due) - Number(inv.amount_paid || 0));
      const paidAmount =
        req.body?.amountPaid != null && Number.isFinite(Number(req.body.amountPaid))
          ? Math.min(amountRemaining, Math.max(0, Number(req.body.amountPaid)))
          : amountRemaining;
      if (paidAmount <= 0) {
        return res.status(400).json({ error: 'Payment amount must be positive' });
      }

      const nextPaidTotal = Number(inv.amount_paid || 0) + paidAmount;
      const nextStatus = nextPaidTotal >= Number(inv.amount_due) ? 'paid' : 'partial';

      const out = await withTransaction(pool, async (client) => {
        const updInv = await client.query(
          `UPDATE fee_invoices
           SET amount_paid = $1, status = $2, updated_at = NOW()
           WHERE id = $3
           RETURNING *`,
          [nextPaidTotal, nextStatus, invoiceId]
        );
        const receiptNumber = makeReceiptNumber();
        const payRes = paidAtDate
          ? await client.query(
              `INSERT INTO fee_payments (
                 invoice_id, student_user_id, amount_paid, payment_method, receipt_number, paid_at, recorded_by, notes
               ) VALUES ($1, $2, $3, $4, $5, $6::timestamptz, $7, $8)
               RETURNING *`,
              [invoiceId, inv.student_user_id, paidAmount, method, receiptNumber, `${paidAtDate}T12:00:00Z`, req.user.sub, notes]
            )
          : await client.query(
              `INSERT INTO fee_payments (
                 invoice_id, student_user_id, amount_paid, payment_method, receipt_number, recorded_by, notes
               ) VALUES ($1, $2, $3, $4, $5, $6, $7)
               RETURNING *`,
              [invoiceId, inv.student_user_id, paidAmount, method, receiptNumber, req.user.sub, notes]
            );
        return { invoice: updInv.rows[0], payment: payRes.rows[0] };
      });

      const remainingBalance = Math.max(0, Number(inv.amount_due) - nextPaidTotal);
      const whatsappUrl = buildWhatsAppLink(
        inv.mobile_number,
        paymentReceiptMessage({
          fullName: inv.full_name,
          academyId: inv.academy_id,
          periodLabel: inv.period_label,
          amountPaid: paidAmount,
          receiptNumber: out.payment.receipt_number,
          remainingBalance,
        })
      );

      return res.json({ ...out, remainingBalance, whatsappUrl });
    } catch (err) {
      return next(err);
    }
  });

  // Deduct a partial payment across a student's pending/partial invoices (oldest due first)
  router.post('/fees/deduct-partial', ...guard, async (req, res, next) => {
    try {
      const body = req.body || {};
      const studentUserId = Number(body.studentUserId ?? body.student_user_id);
      const amountPaid = Number(body.amountPaid ?? body.amount_paid);
      const paymentMethod = cleanOptionalText(body.paymentMethod ?? body.payment_method) || 'Cash';
      const paidAtDate = cleanOptionalDate(body.paidAt ?? body.paid_at);
      const notes = cleanOptionalText(body.notes) || 'Partial payment deducted from total pending';

      if (!Number.isInteger(studentUserId) || studentUserId <= 0 || !Number.isFinite(amountPaid) || amountPaid <= 0) {
        return res.status(400).json({ error: 'Valid student and positive partial payment amount are required' });
      }

      const stuRes = await pool.query(
        `SELECT id, branch_id, academy_id, full_name, mobile_number
         FROM users WHERE id = $1 AND role = 'student_parent' LIMIT 1`,
        [studentUserId]
      );
      const stu = stuRes.rows[0];
      if (!stu) return res.status(404).json({ error: 'Student not found' });
      if (req.user.role === 'branch_admin' && Number(stu.branch_id) !== Number(req.user.branchId)) {
        return res.status(403).json({ error: 'Cannot collect fees for another branch' });
      }

      const invRes = await pool.query(
        `SELECT * FROM fee_invoices
         WHERE student_user_id = $1 AND status IN ('pending', 'partial')
         ORDER BY billing_cycle_date ASC, id ASC`,
        [studentUserId]
      );
      const pendingInvoices = invRes.rows;
      const totalPending = pendingInvoices.reduce(
        (sum, inv) => sum + Math.max(0, Number(inv.amount_due) - Number(inv.amount_paid || 0)),
        0
      );

      if (totalPending <= 0) {
        return res.status(400).json({ error: 'No pending fees found for this student' });
      }
      if (amountPaid > totalPending) {
        return res.status(400).json({ error: `Amount cannot exceed total pending balance (₹${totalPending})` });
      }

      const out = await withTransaction(pool, async (client) => {
        let remainingToApply = amountPaid;
        const updatedInvoices = [];
        const payments = [];

        for (const inv of pendingInvoices) {
          if (remainingToApply <= 0) break;
          const invDue = Math.max(0, Number(inv.amount_due) - Number(inv.amount_paid || 0));
          if (invDue <= 0) continue;

          const applyAmt = Math.min(remainingToApply, invDue);
          const nextPaidTotal = Number(inv.amount_paid || 0) + applyAmt;
          const nextStatus = nextPaidTotal >= Number(inv.amount_due) ? 'paid' : 'partial';

          const updInv = await client.query(
            `UPDATE fee_invoices
             SET amount_paid = $1, status = $2, updated_at = NOW()
             WHERE id = $3
             RETURNING *`,
            [nextPaidTotal, nextStatus, inv.id]
          );
          updatedInvoices.push(updInv.rows[0]);

          const receiptNumber = makeReceiptNumber();
          const payRes = paidAtDate
            ? await client.query(
                `INSERT INTO fee_payments (
                   invoice_id, student_user_id, amount_paid, payment_method, receipt_number, paid_at, recorded_by, notes
                 ) VALUES ($1, $2, $3, $4, $5, $6::timestamptz, $7, $8)
                 RETURNING *`,
                [inv.id, studentUserId, applyAmt, paymentMethod, receiptNumber, `${paidAtDate}T12:00:00Z`, req.user.sub, notes]
              )
            : await client.query(
                `INSERT INTO fee_payments (
                   invoice_id, student_user_id, amount_paid, payment_method, receipt_number, recorded_by, notes
                 ) VALUES ($1, $2, $3, $4, $5, $6, $7)
                 RETURNING *`,
                [inv.id, studentUserId, applyAmt, paymentMethod, receiptNumber, req.user.sub, notes]
              );
          payments.push(payRes.rows[0]);
          remainingToApply -= applyAmt;
        }

        return { updatedInvoices, payments };
      });

      const remainingTotalPending = Math.max(0, totalPending - amountPaid);
      const firstReceipt = out.payments[0]?.receipt_number || '';
      const whatsappUrl = buildWhatsAppLink(
        stu.mobile_number,
        paymentReceiptMessage({
          fullName: stu.full_name,
          academyId: stu.academy_id,
          periodLabel: out.updatedInvoices.map((i) => i.period_label).join(', '),
          amountPaid,
          receiptNumber: firstReceipt,
          remainingBalance: remainingTotalPending,
        })
      );

      return res.json({
        totalDeducted: amountPaid,
        remainingTotalPending,
        ...out,
        whatsappUrl,
      });
    } catch (err) {
      return next(err);
    }
  });

  // ── MODULE 3: Batches CRUD, Student Assignment & Admin Attendance View ──
  router.get('/batches', ...guard, async (req, res, next) => {
    try {
      const branchId = resolveScopedBranchId(req);
      const params = [];
      const where = branchId ? (params.push(branchId), `WHERE bt.branch_id = $1`) : '';
      const rowsRes = await pool.query(
        `SELECT bt.*, b.name AS branch_name, u.full_name AS master_name
         FROM batches bt
         LEFT JOIN branches b ON b.id = bt.branch_id
         LEFT JOIN users u ON u.id = bt.master_user_id
         ${where}
         ORDER BY bt.id DESC`,
        params
      );

      const batches = [];
      for (const b of rowsRes.rows) {
        const bsRes = await pool.query(
          `SELECT u.id, u.academy_id, u.full_name
           FROM batch_students bs
           JOIN users u ON u.id = bs.student_user_id
           WHERE bs.batch_id = $1
           ORDER BY u.full_name ASC`,
          [b.id]
        );
        batches.push({
          id: b.id,
          branchId: b.branch_id,
          branchName: b.branch_name,
          name: b.name,
          courseName: b.course_name,
          masterUserId: b.master_user_id,
          masterName: b.master_name,
          scheduleDays: b.schedule_days,
          startTime: b.start_time,
          endTime: b.end_time,
          isActive: b.is_active,
          students: bsRes.rows.map((s) => ({ id: s.id, academyId: s.academy_id, fullName: s.full_name })),
        });
      }
      return res.json({ batches });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/batches', ...guard, async (req, res, next) => {
    try {
      const body = req.body || {};
      const branchId = resolveScopedBranchId(req);
      const name = String(body.name || '').trim();
      const courseName = String(body.courseName ?? body.course_name ?? '').trim();
      const masterUserId = body.masterUserId ?? body.master_user_id ? Number(body.masterUserId ?? body.master_user_id) : null;
      const scheduleDays = cleanOptionalText(body.scheduleDays ?? body.schedule_days) || 'Mon, Wed, Fri';
      const startTime = cleanOptionalText(body.startTime ?? body.start_time) || '05:00 PM';
      const endTime = cleanOptionalText(body.endTime ?? body.end_time) || '06:00 PM';

      if (!branchId || !name || !courseName) {
        return res.status(400).json({ error: 'Branch, batch name, and course name are required' });
      }
      const branch = await findBranchById(pool, branchId);
      if (!branch) return res.status(400).json({ error: 'Branch not found' });

      const batch = await withTransaction(pool, async (client) => {
        const ins = await client.query(
          `INSERT INTO batches (branch_id, name, course_name, master_user_id, schedule_days, start_time, end_time)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           RETURNING *`,
          [branch.id, name, courseName, masterUserId, scheduleDays, startTime, endTime]
        );
        const row = ins.rows[0];
        const studentIds = Array.isArray(body.studentIds) ? body.studentIds.map(Number).filter((x) => Number.isInteger(x) && x > 0) : [];
        for (const sid of studentIds) {
          await client.query(
            `INSERT INTO batch_students (batch_id, student_user_id)
             VALUES ($1, $2) ON CONFLICT (batch_id, student_user_id) DO NOTHING`,
            [row.id, sid]
          );
        }
        await syncBatchWithEnrolledStudents(client, {
          batchId: row.id,
          branchId: branch.id,
          courseName,
        });
        return row;
      });

      return res.status(201).json({ batch });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/batches/:batchId/students', ...guard, async (req, res, next) => {
    try {
      const batchId = Number(req.params.batchId);
      const studentIds = Array.isArray(req.body?.studentIds)
        ? req.body.studentIds.map(Number).filter((x) => Number.isInteger(x) && x > 0)
        : [];
      const bRes = await pool.query('SELECT id, branch_id FROM batches WHERE id = $1 LIMIT 1', [batchId]);
      if (bRes.rowCount === 0) return res.status(404).json({ error: 'Batch not found' });
      if (req.user.role === 'branch_admin' && Number(bRes.rows[0].branch_id) !== Number(req.user.branchId)) {
        return res.status(403).json({ error: 'Cannot manage another branch batch' });
      }

      await withTransaction(pool, async (client) => {
        for (const sid of studentIds) {
          await client.query(
            `INSERT INTO batch_students (batch_id, student_user_id)
             VALUES ($1, $2) ON CONFLICT (batch_id, student_user_id) DO NOTHING`,
            [batchId, sid]
          );
        }
      });
      return res.json({ ok: true, assignedCount: studentIds.length });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/attendance', ...guard, async (req, res, next) => {
    try {
      const branchId = resolveScopedBranchId(req);
      const batchId = req.query?.batchId ? Number(req.query.batchId) : null;
      const params = [];
      const clauses = [];
      if (branchId) {
        params.push(branchId);
        clauses.push(`bt.branch_id = $${params.length}`);
      }
      if (batchId) {
        params.push(batchId);
        clauses.push(`sa.batch_id = $${params.length}`);
      }
      const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
      const attRes = await pool.query(
        `SELECT sa.*, u.academy_id, u.full_name, bt.name AS batch_name, bt.course_name, b.name AS branch_name
         FROM student_attendance sa
         JOIN batches bt ON bt.id = sa.batch_id
         JOIN users u ON u.id = sa.student_user_id
         LEFT JOIN branches b ON b.id = bt.branch_id
         ${where}
         ORDER BY sa.attendance_date DESC, sa.id DESC
         LIMIT 200`,
        params
      );
      return res.json({
        records: attRes.rows.map((r) => ({
          id: r.id,
          batchId: r.batch_id,
          batchName: r.batch_name,
          courseName: r.course_name,
          branchName: r.branch_name,
          studentUserId: r.student_user_id,
          academyId: r.academy_id,
          studentName: r.full_name,
          attendanceDate: r.attendance_date,
          status: r.status,
          notes: r.notes,
        })),
      });
    } catch (err) {
      return next(err);
    }
  });

  // Branch-scoped Student Attendance Report (Super Admin: all 5 branches; Branch Admin: own branch only)
  router.get('/attendance/students', ...guard, async (req, res, next) => {
    try {
      const requestedBranch = req.query?.branchId ? Number(req.query.branchId) : null;
      if (req.user.role === 'branch_admin' && requestedBranch && requestedBranch !== Number(req.user.branchId)) {
        return res.status(403).json({ error: 'Access restricted to attendance in your assigned branch' });
      }
      const scopedBranchId = req.user.role === 'branch_admin' ? Number(req.user.branchId) : requestedBranch;
      const filterDate = cleanOptionalDate(req.query?.date);
      const courseFilter = String(req.query?.course || '').trim();
      const q = String(req.query?.q || '').trim().toLowerCase();

      const params = [];
      const clauses = [];
      if (scopedBranchId) {
        params.push(scopedBranchId);
        clauses.push(`bt.branch_id = $${params.length}`);
      }
      if (filterDate) {
        params.push(filterDate);
        clauses.push(`sa.attendance_date = $${params.length}`);
      }

      const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
      const attRes = await pool.query(
        `SELECT sa.id, sa.batch_id, sa.student_user_id, sa.attendance_date, sa.status, sa.notes,
                COALESCE(sa.marked_at, sa.created_at) AS marked_at,
                u.academy_id, u.full_name AS student_name, u.mobile_number,
                bt.branch_id, bt.name AS batch_name, bt.course_name,
                b.name AS branch_name, m.full_name AS marked_by_name
         FROM student_attendance sa
         JOIN batches bt ON bt.id = sa.batch_id
         JOIN users u ON u.id = sa.student_user_id
         LEFT JOIN branches b ON b.id = bt.branch_id
         LEFT JOIN users m ON m.id = sa.marked_by
         ${where}
         ORDER BY sa.attendance_date DESC, sa.id DESC
         LIMIT 300`,
        params
      );

      const records = attRes.rows
        .filter((r) => {
          if (courseFilter && !courseMatchesBatchDiscipline(courseFilter, r.course_name)) {
            return false;
          }
          if (q) {
            const hay = `${r.academy_id} ${r.student_name} ${r.mobile_number || ''} ${r.batch_name}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        })
        .map((r) => ({
          id: r.id,
          batchId: r.batch_id,
          batchName: r.batch_name,
          courseName: r.course_name,
          branchId: r.branch_id,
          branchName: r.branch_name,
          studentUserId: r.student_user_id,
          academyId: r.academy_id,
          studentName: r.student_name,
          attendanceDate: r.attendance_date,
          markedAt: r.marked_at,
          status: r.status,
          notes: r.notes,
          markedByName: r.marked_by_name,
        }));

      const present = records.filter((r) => r.status === 'present').length;
      const absent = records.filter((r) => r.status === 'absent').length;
      const excused = records.filter((r) => r.status === 'excused').length;
      const total = records.length;
      const ratePct = total > 0 ? Math.round(((present + excused) / total) * 100) : 0;

      return res.json({
        records,
        summary: { total, present, absent, excused, ratePct },
      });
    } catch (err) {
      return next(err);
    }
  });

  // Branch-scoped Master Punch-In/Out Attendance Report
  router.get('/attendance/masters', ...guard, async (req, res, next) => {
    try {
      const requestedBranch = req.query?.branchId ? Number(req.query.branchId) : null;
      if (req.user.role === 'branch_admin' && requestedBranch && requestedBranch !== Number(req.user.branchId)) {
        return res.status(403).json({ error: 'Access restricted to master attendance in your assigned branch' });
      }
      const scopedBranchId = req.user.role === 'branch_admin' ? Number(req.user.branchId) : requestedBranch;
      const filterDate = cleanOptionalDate(req.query?.date);
      const q = String(req.query?.q || '').trim().toLowerCase();

      const params = [];
      const clauses = [];
      if (scopedBranchId) {
        params.push(scopedBranchId);
        clauses.push(`ma.branch_id = $${params.length}`);
      }
      if (filterDate) {
        params.push(filterDate);
        clauses.push(`ma.work_date = $${params.length}`);
      }

      const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
      const maRes = await pool.query(
        `SELECT ma.id, ma.master_user_id, ma.branch_id, ma.work_date, ma.punch_in_at, ma.punch_out_at,
                ma.total_minutes, ma.notes,
                u.academy_id, u.full_name AS master_name, u.mobile_number,
                b.name AS branch_name, mp.specialization
         FROM master_attendance ma
         JOIN users u ON u.id = ma.master_user_id
         LEFT JOIN branches b ON b.id = ma.branch_id
         LEFT JOIN master_profiles mp ON mp.user_id = u.id
         ${where}
         ORDER BY ma.work_date DESC, ma.id DESC
         LIMIT 200`,
        params
      );

      const records = maRes.rows
        .filter((r) => {
          if (!q) return true;
          const hay = `${r.academy_id} ${r.master_name} ${r.specialization || ''} ${r.branch_name || ''}`.toLowerCase();
          return hay.includes(q);
        })
        .map((r) => {
          const computedMinutes = r.punch_out_at
            ? Number(r.total_minutes || 0)
            : Math.max(0, Math.round((Date.now() - new Date(r.punch_in_at).getTime()) / 60_000));
          return {
            id: r.id,
            masterUserId: r.master_user_id,
            academyId: r.academy_id,
            masterName: r.master_name,
            specialization: r.specialization || 'Instructor',
            branchId: r.branch_id,
            branchName: r.branch_name,
            workDate: r.work_date,
            punchInAt: r.punch_in_at,
            punchOutAt: r.punch_out_at,
            totalMinutes: computedMinutes,
            status: r.punch_out_at ? 'completed' : 'active',
            notes: r.notes,
          };
        });

      return res.json({
        records,
        summary: {
          totalShifts: records.length,
          activeNow: records.filter((r) => r.status === 'active').length,
          completedCount: records.filter((r) => r.status === 'completed').length,
          totalMinutes: records.reduce((s, r) => s + r.totalMinutes, 0),
        },
      });
    } catch (err) {
      return next(err);
    }
  });

  // ── MODULE 4: Master Full Profile & Salary Update, Choreography Progress, Evaluations & Awards ──
  router.patch('/masters/:id', requireAuth, requireRole('super_admin'), async (req, res, next) => {
    try {
      const masterId = Number(req.params.id);
      if (!Number.isInteger(masterId) || masterId <= 0) {
        return res.status(400).json({ error: 'Invalid master id' });
      }
      const b = req.body || {};

      const uRes = await pool.query(`SELECT * FROM users WHERE id = $1 AND role = 'master' LIMIT 1`, [masterId]);
      if (uRes.rowCount === 0) {
        return res.status(404).json({ error: 'Master account not found' });
      }
      const existingUser = uRes.rows[0];

      const fullName = String(b.fullName ?? b.full_name ?? existingUser.full_name).trim();
      const mobileNumber = String(b.mobileNumber ?? b.mobile_number ?? existingUser.mobile_number).trim();
      const emailRaw =
        b.email !== undefined ? String(b.email || '').trim().toLowerCase() : existingUser.email;
      const email = emailRaw || null;
      const branchId = b.branchId ?? b.branch_id ?? existingUser.branch_id;
      const status = ['active', 'inactive', 'pending_approval'].includes(b.status) ? b.status : existingUser.status;
      const newPassword = String(b.password ?? '');

      const fields = {};
      if (!fullName || fullName.length < 2) fields.full_name = 'Full name is required';
      if (!MOBILE_RE.test(mobileNumber)) fields.mobile_number = 'Enter a valid 10-digit mobile number';
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fields.email = 'Enter a valid email address';
      if (newPassword && newPassword.length < 6) fields.password = 'New password must be at least 6 characters';
      if (!branchId || !Number.isInteger(Number(branchId))) fields.branch_id = 'Select a valid branch';
      if (Object.keys(fields).length > 0) {
        return res.status(400).json({ error: Object.values(fields)[0], fields });
      }

      const branch = await findBranchById(pool, Number(branchId));
      if (!branch) {
        return res.status(400).json({ error: 'Selected branch was not found' });
      }

      const dupFields = await checkDuplicates(pool, {
        mobileNumber,
        email,
        excludeUserId: masterId,
      });
      if (Object.keys(dupFields).length > 0) {
        return res.status(409).json({ error: Object.values(dupFields)[0], fields: dupFields });
      }

      const monthlySalaryRaw = b.monthlySalary ?? b.monthly_salary;
      const hasSalary = monthlySalaryRaw !== undefined;
      const monthlySalary =
        hasSalary && monthlySalaryRaw !== null && String(monthlySalaryRaw).trim() !== ''
          ? Number(monthlySalaryRaw)
          : null;
      if (hasSalary && monthlySalary !== null && (!Number.isFinite(monthlySalary) || monthlySalary < 0)) {
        return res.status(400).json({ error: 'Monthly salary must be a valid non-negative number' });
      }

      const specialization =
        b.specialization !== undefined ? cleanOptionalText(b.specialization) : undefined;
      const joiningDate =
        b.joiningDate !== undefined || b.joining_date !== undefined
          ? cleanOptionalDate(b.joiningDate ?? b.joining_date)
          : undefined;
      const bloodGroup =
        b.blood_group !== undefined || b.bloodGroup !== undefined
          ? cleanBloodGroup(b.blood_group ?? b.bloodGroup)
          : existingUser.blood_group;
      const passwordHash = newPassword ? await bcrypt.hash(newPassword, 12) : existingUser.password_hash;

      const out = await withTransaction(pool, async (client) => {
        const updUser = await client.query(
          `UPDATE users
           SET full_name = $1, mobile_number = $2, email = $3, branch_id = $4,
               status = $5, password_hash = $6, blood_group = $7, updated_at = NOW()
           WHERE id = $8
           RETURNING id, academy_id, role, branch_id, full_name, mobile_number, email, photo_url, blood_group, status, created_at`,
          [fullName, mobileNumber, email, branch.id, status, passwordHash, bloodGroup, masterId]
        );
        const userRow = updUser.rows[0];
        userRow.branch_name = branch.name;
        userRow.branch_code = branch.base_code;

        const existingProf = await client.query('SELECT * FROM master_profiles WHERE user_id = $1 LIMIT 1', [masterId]);
        if (existingProf.rowCount === 0) {
          await client.query(
            `INSERT INTO master_profiles (user_id, specialization, monthly_salary, joining_date)
             VALUES ($1, $2, $3, $4)`,
            [masterId, specialization ?? null, monthlySalary ?? null, joiningDate ?? null]
          );
        } else {
          const cur = existingProf.rows[0];
          await client.query(
            `UPDATE master_profiles
             SET specialization = $1,
                 monthly_salary = $2,
                 joining_date = $3
             WHERE user_id = $4`,
            [
              specialization !== undefined ? specialization : cur.specialization,
              hasSalary ? monthlySalary : cur.monthly_salary,
              joiningDate !== undefined ? joiningDate : cur.joining_date,
              masterId,
            ]
          );
        }

        const profRes = await client.query('SELECT * FROM master_profiles WHERE user_id = $1', [masterId]);
        return {
          user: serializeUser(userRow, profRes.rows[0]),
          masterProfile: profRes.rows[0],
        };
      });

      return res.json(out);
    } catch (err) {
      const uniqueErr = mapUniqueError(err);
      if (uniqueErr) return res.status(409).json(uniqueErr);
      return next(err);
    }
  });

  router.patch('/choreographies/:id', requireAuth, requireRole('super_admin'), async (req, res, next) => {
    try {
      const cid = Number(req.params.id);
      const progressPct = req.body?.progressPct != null ? Math.min(100, Math.max(0, Math.round(Number(req.body.progressPct)))) : null;
      const studentsCount = req.body?.studentsCount != null ? Math.max(0, Math.round(Number(req.body.studentsCount))) : null;
      const upd = await pool.query(
        `UPDATE master_choreographies
         SET progress_pct = COALESCE($1, progress_pct),
             students_count = COALESCE($2, students_count)
         WHERE id = $3
         RETURNING *`,
        [progressPct, studentsCount, cid]
      );
      if (upd.rowCount === 0) return res.status(404).json({ error: 'Choreography not found' });
      return res.json({ choreography: upd.rows[0] });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/evaluations', ...guard, async (req, res, next) => {
    try {
      const b = req.body || {};
      const studentUserId = Number(b.studentUserId ?? b.student_user_id);
      const stuRes = await pool.query(`SELECT id, branch_id FROM users WHERE id = $1 AND role = 'student_parent' LIMIT 1`, [studentUserId]);
      if (stuRes.rowCount === 0) return res.status(404).json({ error: 'Student not found' });
      if (req.user.role === 'branch_admin' && Number(stuRes.rows[0].branch_id) !== Number(req.user.branchId)) {
        return res.status(403).json({ error: 'Cannot evaluate student from another branch' });
      }
      const clamp10 = (v) => Math.min(10, Math.max(1, Math.round(Number(v) || 8)));
      const ins = await pool.query(
        `INSERT INTO student_evaluations (
           student_user_id, branch_id, course_name, stage_presence, discipline, expressions,
           confidence, uniform_compliance, deductions, notes, evaluated_by
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING *`,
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

  router.post('/awards', ...guard, async (req, res, next) => {
    try {
      const b = req.body || {};
      const recipientType = b.recipientType === 'master' ? 'master' : 'student';
      const userId = Number(b.userId ?? b.studentUserId ?? b.masterUserId);
      const title = String(b.title || '').trim();
      const category = ['competition', 'first_prize', 'medal', 'shawl', 'memento', 'certificate'].includes(b.category)
        ? b.category
        : 'certificate';
      if (!userId || !title) {
        return res.status(400).json({ error: 'Recipient and award title are required' });
      }

      const uRes = await pool.query(`SELECT id, branch_id, role FROM users WHERE id = $1 LIMIT 1`, [userId]);
      if (uRes.rowCount === 0) return res.status(404).json({ error: 'User not found' });
      if (req.user.role === 'branch_admin' && Number(uRes.rows[0].branch_id) !== Number(req.user.branchId)) {
        return res.status(403).json({ error: 'Cannot record awards for another branch' });
      }

      if (recipientType === 'master') {
        const ins = await pool.query(
          `INSERT INTO master_awards (master_user_id, title, category, event_name, award_date, notes, recorded_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
          [userId, title, category, cleanOptionalText(b.eventName), cleanOptionalDate(b.awardDate), cleanOptionalText(b.notes), req.user.sub]
        );
        return res.status(201).json({ award: ins.rows[0] });
      }
      const ins = await pool.query(
        `INSERT INTO student_awards (student_user_id, title, category, event_name, award_date, notes, recorded_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [userId, title, category, cleanOptionalText(b.eventName), cleanOptionalDate(b.awardDate), cleanOptionalText(b.notes), req.user.sub]
      );
      return res.status(201).json({ award: ins.rows[0] });
    } catch (err) {
      return next(err);
    }
  });

  // ── MODULE 5: WhatsApp Pending Fee Reminders & Custom Parent Announcements ──
  router.post('/notifications/whatsapp-reminders', ...guard, async (req, res, next) => {
    try {
      const branchId = resolveScopedBranchId(req);
      const customMessage = cleanOptionalText(req.body?.customMessage);
      const mode = req.body?.mode === 'custom' && customMessage ? 'custom' : 'pending_fees';

      const params = [];
      let where = `WHERE u.role = 'student_parent' AND u.status = 'active'`;
      if (branchId) {
        params.push(branchId);
        where += ` AND u.branch_id = $${params.length}`;
      }

      const stuRes = await pool.query(
        `SELECT u.id, u.academy_id, u.full_name, u.mobile_number, b.name AS branch_name
         FROM users u
         LEFT JOIN branches b ON b.id = u.branch_id
         ${where}
         ORDER BY u.id DESC`,
        params
      );

      const links = [];
      for (const s of stuRes.rows) {
        if (mode === 'custom') {
          const text = customAnnouncementMessage({
            fullName: s.full_name,
            academyId: s.academy_id,
            text: customMessage,
          });
          links.push({
            studentUserId: s.id,
            academyId: s.academy_id,
            fullName: s.full_name,
            mobileNumber: s.mobile_number,
            branchName: s.branch_name,
            message: text,
            whatsappUrl: buildWhatsAppLink(s.mobile_number, text),
          });
          continue;
        }

        const invRes = await pool.query(
          `SELECT period_label, status, amount_due, amount_paid
           FROM fee_invoices WHERE student_user_id = $1 ORDER BY billing_cycle_date ASC`,
          [s.id]
        );
        const pending = invRes.rows.filter((i) => i.status === 'pending' || i.status === 'partial');
        if (pending.length === 0) continue;

        const clearedPeriods = invRes.rows
          .filter((i) => i.status === 'paid' || i.status === 'advance')
          .map((i) => i.period_label);
        const pendingPeriods = pending.map((i) => {
          const bal = Math.max(0, Number(i.amount_due) - Number(i.amount_paid || 0));
          return i.status === 'partial' ? `${i.period_label} (Half/Bal Rs.${bal})` : i.period_label;
        });
        const totalDue = pending.reduce((sum, i) => sum + Math.max(0, Number(i.amount_due) - Number(i.amount_paid || 0)), 0);

        const text = feeReminderMessage({
          fullName: s.full_name,
          academyId: s.academy_id,
          clearedPeriods,
          pendingPeriods,
          totalDue,
        });
        links.push({
          studentUserId: s.id,
          academyId: s.academy_id,
          fullName: s.full_name,
          mobileNumber: s.mobile_number,
          branchName: s.branch_name,
          pendingMonths: pending.length,
          totalDue,
          message: text,
          whatsappUrl: buildWhatsAppLink(s.mobile_number, text),
        });
      }

      return res.json({ mode, count: links.length, notifications: links });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
