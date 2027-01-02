import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { withTransaction } from '../db/pool.js';
import { issueSessionCookie, requireAuth, requireRole } from '../middleware/auth.js';
import { generateAcademyId } from '../utils/academyId.js';
import {
  checkDuplicates,
  cleanOptionalDate,
  cleanOptionalText,
  findBranchById,
  mapUniqueError,
  serializeUser,
  validateBaseRegistration,
} from '../utils/users.js';
import { createOrUpdateFeePlanAndAdvance, toIsoDate } from '../services/billing.js';
import { admissionApprovedMessage, buildWhatsAppLink } from '../services/whatsapp.js';
import { applyStudentEnrollmentSetup, createAdminPhase2Router, normalizeCoursesInput } from './adminPhase2.js';

const ADMIN_PROVISION_ROLES = new Set(['branch_admin', 'super_admin']);

export function createAdminRouter(pool, upload = null, photoService = null) {
  const router = Router();
  router.use(createAdminPhase2Router(pool, upload, photoService));

  // Isolated admin login: only super_admin and branch_admin
  router.post('/login', async (req, res, next) => {
    try {
      const identifier = String(req.body?.identifier ?? req.body?.uid ?? '').trim();
      const password = String(req.body?.password ?? '');

      if (!identifier || !password) {
        return res.status(400).json({ error: 'Admin email, mobile or ID and password are required' });
      }

      const result = await pool.query(
        `SELECT u.*, b.name AS branch_name, b.base_code AS branch_code
         FROM users u
         LEFT JOIN branches b ON b.id = u.branch_id
         WHERE (
           LOWER(u.email) = LOWER($1)
           OR u.mobile_number = $1
           OR LOWER(u.academy_id) = LOWER($1)
         )
           AND u.role IN ('super_admin', 'branch_admin')
         LIMIT 1`,
        [identifier]
      );

      const user = result.rows[0];
      if (!user || !(await bcrypt.compare(password, user.password_hash))) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }

      if (user.status === 'inactive') {
        return res.status(403).json({ error: 'Admin account is inactive' });
      }

      await pool.query('UPDATE users SET last_login_at = NOW() WHERE id = $1', [user.id]);
      issueSessionCookie(res, user);
      return res.json({ user: serializeUser(user) });
    } catch (err) {
      return next(err);
    }
  });

  // Admin Dashboard overview data (super_admin sees all branches; branch_admin scoped to own branch)
  router.get('/dashboard', requireAuth, requireRole('super_admin', 'branch_admin'), async (req, res, next) => {
    try {
      const isSuperAdmin = req.user.role === 'super_admin';
      const requestedBranchId = req.query?.branchId ? Number(req.query.branchId) : null;
      const scopedBranchId = isSuperAdmin
        ? (Number.isInteger(requestedBranchId) && requestedBranchId > 0 ? requestedBranchId : null)
        : Number(req.user.branchId || 0);

      const branchStatsRes = await pool.query(
        `SELECT b.id, b.name, b.base_code,
                SUM(CASE WHEN u.role = 'student_parent' THEN 1 ELSE 0 END)::int AS student_count,
                SUM(CASE WHEN u.role = 'master' THEN 1 ELSE 0 END)::int AS master_count,
                SUM(CASE WHEN u.role IN ('student_parent', 'master') AND u.status = 'pending_approval' THEN 1 ELSE 0 END)::int AS pending_count
         FROM branches b
         LEFT JOIN users u ON u.branch_id = b.id
         WHERE b.is_active = TRUE
         GROUP BY b.id, b.name, b.base_code
         ORDER BY b.base_code ASC`
      );

      const membersParams = [];
      let membersWhere = `WHERE u.role IN ('student_parent', 'master')`;
      if (scopedBranchId) {
        membersParams.push(scopedBranchId);
        membersWhere += ` AND u.branch_id = $${membersParams.length}`;
      }

      const membersRes = await pool.query(
        `SELECT u.id, u.academy_id, u.role, u.branch_id, u.full_name, u.mobile_number,
                u.email, u.photo_url, u.blood_group, u.status, u.last_login_at, u.created_at,
                b.name AS branch_name, b.base_code AS branch_code,
                sp.gender, sp.alt_mobile, sp.guardian_name, sp.guardian_rel, sp.date_of_birth, sp.address, sp.joining_date,
                mp.specialization, mp.monthly_salary, mp.joining_date AS master_joining_date,
                fp.monthly_amount AS plan_monthly_amount, fp.sibling_concession AS plan_concession,
                fp.cycle_day AS plan_cycle_day, fp.concession_notes AS plan_concession_notes
         FROM users u
         LEFT JOIN branches b ON b.id = u.branch_id
         LEFT JOIN student_profiles sp ON sp.user_id = u.id
         LEFT JOIN master_profiles mp ON mp.user_id = u.id
         LEFT JOIN fee_plans fp ON fp.student_user_id = u.id
         ${membersWhere}
         ORDER BY u.id DESC`,
        membersParams
      );

      const enParams = [];
      const enWhere = scopedBranchId ? (enParams.push(scopedBranchId), `WHERE branch_id = $1`) : '';
      const activeEnWhere = scopedBranchId
        ? `WHERE branch_id = $1 AND status = 'active'`
        : `WHERE status = 'active'`;
      const awardWhere = scopedBranchId ? `WHERE u.branch_id = $1` : '';
      const [enRes, invRes, choreoRes, stuAwardsRes, masterAwardsRes] = await Promise.all([
        pool.query(`SELECT student_user_id, course_name, status FROM student_enrollments ${activeEnWhere} ORDER BY id ASC`, enParams),
        pool.query(
          `SELECT status, amount_due, amount_paid FROM fee_invoices ${enWhere}`,
          enParams
        ),
        pool.query(
          `SELECT mc.*, u.full_name AS master_name
           FROM master_choreographies mc
           JOIN users u ON u.id = mc.master_id
           ${scopedBranchId ? 'WHERE mc.branch_id = $1' : ''}
           ORDER BY mc.id DESC LIMIT 60`,
          enParams
        ),
        pool.query(
          `SELECT sa.id, sa.title, sa.category, sa.event_name, sa.award_date, sa.notes, sa.created_at,
                  u.id AS user_id, u.academy_id, u.full_name AS recipient_name, b.name AS branch_name
           FROM student_awards sa
           JOIN users u ON u.id = sa.student_user_id
           LEFT JOIN branches b ON b.id = u.branch_id
           ${awardWhere}
           ORDER BY sa.award_date DESC NULLS LAST, sa.id DESC LIMIT 50`,
          enParams
        ),
        pool.query(
          `SELECT ma.id, ma.title, ma.category, ma.event_name, ma.award_date, ma.notes, ma.created_at,
                  u.id AS user_id, u.academy_id, u.full_name AS recipient_name, b.name AS branch_name
           FROM master_awards ma
           JOIN users u ON u.id = ma.master_user_id
           LEFT JOIN branches b ON b.id = u.branch_id
           ${awardWhere}
           ORDER BY ma.award_date DESC NULLS LAST, ma.id DESC LIMIT 50`,
          enParams
        ),
      ]);

      const enrollMap = new Map();
      for (const e of enRes.rows) {
        if (!enrollMap.has(e.student_user_id)) enrollMap.set(e.student_user_id, []);
        enrollMap.get(e.student_user_id).push({ courseName: e.course_name, status: e.status });
      }

      const feeSummary = {
        advanceTotal: invRes.rows.filter((i) => i.status === 'advance').reduce((s, i) => s + Number(i.amount_paid || 0), 0),
        paidTotal: invRes.rows
          .filter((i) => i.status === 'paid' || i.status === 'partial')
          .reduce((s, i) => s + Number(i.amount_paid || 0), 0),
        partialTotal: invRes.rows.filter((i) => i.status === 'partial').reduce((s, i) => s + Number(i.amount_paid || 0), 0),
        pendingTotal: invRes.rows
          .filter((i) => i.status === 'pending' || i.status === 'partial')
          .reduce((s, i) => s + Math.max(0, Number(i.amount_due) - Number(i.amount_paid || 0)), 0),
        paidCount: invRes.rows.filter((i) => i.status === 'paid' || i.status === 'advance').length,
        partialCount: invRes.rows.filter((i) => i.status === 'partial').length,
        pendingCount: invRes.rows.filter((i) => i.status === 'pending' || i.status === 'partial').length,
      };

      const allMembers = membersRes.rows;
      const students = allMembers.filter((m) => m.role === 'student_parent');
      const masters = allMembers.filter((m) => m.role === 'master');
      const pendingRequests = allMembers.filter((m) => m.status === 'pending_approval');

      const staffMap = new Map();
      for (const m of masters) {
        const spec = String(m.specialization || 'General Arts').trim() || 'General Arts';
        staffMap.set(spec, (staffMap.get(spec) || 0) + 1);
      }
      const staffBreakdown = Array.from(staffMap.entries())
        .map(([specialization, count]) => ({ specialization, count }))
        .sort((a, b) => b.count - a.count || a.specialization.localeCompare(b.specialization));

      const loginParams = [];
      let loginWhere = `WHERE u.last_login_at IS NOT NULL`;
      if (!isSuperAdmin && scopedBranchId) {
        loginParams.push(scopedBranchId);
        loginWhere += ` AND u.branch_id = $${loginParams.length}`;
      } else if (scopedBranchId) {
        loginParams.push(scopedBranchId);
        loginWhere += ` AND (u.branch_id = $${loginParams.length} OR u.role = 'super_admin')`;
      }
      const loginsRes = await pool.query(
        `SELECT u.id, u.academy_id, u.role, u.full_name, u.last_login_at, b.name AS branch_name
         FROM users u
         LEFT JOIN branches b ON b.id = u.branch_id
         ${loginWhere}
         ORDER BY u.last_login_at DESC
         LIMIT 6`,
        loginParams
      );

      let admins = [];
      if (isSuperAdmin) {
        const adminsRes = await pool.query(
          `SELECT u.id, u.academy_id, u.role, u.branch_id, u.full_name, u.mobile_number,
                  u.email, u.blood_group, u.status, u.last_login_at, u.created_at,
                  b.name AS branch_name, b.base_code AS branch_code
           FROM users u
           LEFT JOIN branches b ON b.id = u.branch_id
           WHERE u.role IN ('super_admin', 'branch_admin')
           ORDER BY u.id DESC`
        );
        admins = adminsRes.rows.map((r) => serializeUser(r));
      }

      const mapMember = (r) => ({
        ...serializeUser(r),
        specialization: r.specialization ?? null,
        monthlySalary: r.monthly_salary != null ? Number(r.monthly_salary) : null,
        gender: r.gender ?? null,
        altMobile: r.alt_mobile ?? null,
        guardianName: r.guardian_name ?? null,
        guardianRel: r.guardian_rel ?? null,
        dateOfBirth: r.date_of_birth ?? null,
        address: r.address ?? null,
        joiningDate: (r.role === 'master' ? r.master_joining_date : r.joining_date) ?? r.created_at,
        enrollments: enrollMap.get(r.id) || [],
        feePlan: r.plan_monthly_amount != null
          ? {
              monthlyAmount: Number(r.plan_monthly_amount),
              siblingConcession: Number(r.plan_concession || 0),
              cycleDay: r.plan_cycle_day,
              concessionNotes: r.plan_concession_notes ?? null,
            }
          : null,
      });

      const awards = [
        ...stuAwardsRes.rows.map((a) => ({ ...a, recipientType: 'student' })),
        ...masterAwardsRes.rows.map((a) => ({ ...a, recipientType: 'master' })),
      ]
        .sort((a, b) => new Date(b.award_date || b.created_at).getTime() - new Date(a.award_date || a.created_at).getTime())
        .slice(0, 50)
        .map((a) => ({
          id: `${a.recipientType}-${a.id}`,
          recipientType: a.recipientType,
          userId: a.user_id,
          academyId: a.academy_id,
          recipientName: a.recipient_name,
          branchName: a.branch_name,
          title: a.title,
          category: a.category,
          eventName: a.event_name,
          awardDate: a.award_date,
          notes: a.notes,
        }));

      return res.json({
        summary: {
          totalStudents: students.length,
          activeStudents: students.filter((s) => s.status === 'active').length,
          pendingStudents: students.filter((s) => s.status === 'pending_approval').length,
          totalMasters: masters.length,
          activeMasters: masters.filter((m) => m.status === 'active').length,
          pendingMasters: masters.filter((m) => m.status === 'pending_approval').length,
          totalBranches: branchStatsRes.rows.length,
          pendingApprovals: pendingRequests.length,
        },
        feeSummary,
        awards,
        choreographies: choreoRes.rows.map((c) => ({
          id: c.id,
          masterId: c.master_id,
          masterName: c.master_name,
          title: c.title,
          category: c.category,
          progressPct: Number(c.progress_pct),
          studentsCount: Number(c.students_count),
          createdAt: c.created_at,
        })),
        branches: branchStatsRes.rows.map((b) => ({
          id: b.id,
          name: b.name,
          baseCode: b.base_code,
          studentCount: b.student_count,
          masterCount: b.master_count,
          pendingCount: b.pending_count,
        })),
        requests: pendingRequests.map(mapMember),
        students: students.map(mapMember),
        masters: masters.map(mapMember),
        staffBreakdown,
        recentLogins: loginsRes.rows.map((r) => ({
          id: r.id,
          academyId: r.academy_id,
          role: r.role,
          fullName: r.full_name,
          branchName: r.branch_name,
          lastLoginAt: r.last_login_at,
        })),
        admins,
      });
    } catch (err) {
      return next(err);
    }
  });

  // Approve / Reject / Update user account status
  router.patch('/users/:id/status', requireAuth, requireRole('super_admin', 'branch_admin'), async (req, res, next) => {
    try {
      const targetId = Number(req.params.id);
      const nextStatus = String(req.body?.status || '').trim();
      if (!Number.isInteger(targetId) || targetId <= 0) {
        return res.status(400).json({ error: 'Invalid user id' });
      }
      if (!['active', 'inactive', 'pending_approval'].includes(nextStatus)) {
        return res.status(400).json({ error: 'Status must be active, inactive, or pending_approval' });
      }
      if (targetId === Number(req.user.sub) && nextStatus !== 'active') {
        return res.status(400).json({ error: 'You cannot deactivate your own admin account' });
      }

      const existingRes = await pool.query(
        `SELECT u.id, u.role, u.branch_id, u.academy_id, u.full_name, u.mobile_number,
                b.name AS branch_name, b.base_code AS branch_code
         FROM users u
         LEFT JOIN branches b ON b.id = u.branch_id
         WHERE u.id = $1 LIMIT 1`,
        [targetId]
      );
      const target = existingRes.rows[0];
      if (!target) {
        return res.status(404).json({ error: 'User not found' });
      }

      if (req.user.role === 'branch_admin') {
        if (!['student_parent', 'master'].includes(target.role) || Number(target.branch_id) !== Number(req.user.branchId)) {
          return res.status(403).json({ error: 'Branch admins can only review students and masters in their own branch' });
        }
      }

      const body = req.body || {};
      const payload = await withTransaction(pool, async (client) => {
        const updatedRes = await client.query(
          `UPDATE users
           SET status = $1, updated_at = NOW()
           WHERE id = $2
           RETURNING id, academy_id, role, branch_id, full_name, mobile_number, email, photo_url, status, last_login_at, created_at`,
          [nextStatus, targetId]
        );
        const updated = updatedRes.rows[0];
        updated.branch_name = target.branch_name ?? null;
        updated.branch_code = target.branch_code ?? null;

        let enrollments = [];
        let billing = null;
        let whatsappUrl = null;

        if (target.role === 'student_parent' && nextStatus === 'active' && target.branch_id) {
          const joiningDate = cleanOptionalDate(body.joining_date ?? body.joiningDate) || toIsoDate(new Date());
          await client.query(
            `UPDATE student_profiles SET joining_date = $1 WHERE user_id = $2`,
            [joiningDate, targetId]
          );

          const courses = normalizeCoursesInput(body.courses, body.course_name ?? body.courseName);
          if (courses.length > 0) {
            enrollments = await applyStudentEnrollmentSetup(client, {
              studentUserId: targetId,
              branchId: target.branch_id,
              courses,
              joiningDate,
            });
          }

          const hasBillingInput =
            body.custom_monthly_fee != null ||
            body.customMonthlyFee != null ||
            body.sibling_concession != null ||
            body.siblingConcession != null ||
            body.initial_advance_paid != null ||
            body.initialAdvancePaid != null ||
            courses.length > 0 ||
            body.joining_date ||
            body.joiningDate;

          if (hasBillingInput) {
            const advAmtRaw = body.advance_amount ?? body.advanceAmount;
            const advAmt =
              advAmtRaw !== undefined && advAmtRaw !== null && String(advAmtRaw).trim() !== '' && Number(advAmtRaw) > 0
                ? Number(advAmtRaw)
                : (body.initial_advance_paid ?? body.initialAdvancePaid ?? false);

            billing = await createOrUpdateFeePlanAndAdvance(client, {
              studentUserId: targetId,
              branchId: target.branch_id,
              branchCode: target.branch_code,
              joiningDate,
              customMonthlyFee: body.custom_monthly_fee ?? body.customMonthlyFee,
              siblingConcession: body.sibling_concession ?? body.siblingConcession ?? 0,
              concessionNotes: cleanOptionalText(body.concession_notes ?? body.concessionNotes),
              initialAdvancePaid: advAmt,
              paymentMethod: cleanOptionalText(body.payment_method ?? body.paymentMethod) || 'Cash',
              advancePaidAt: cleanOptionalDate(body.advance_paid_at ?? body.advancePaidAt),
              recordedBy: req.user.sub,
            });
          }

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
              [targetId, target.branch_id, joiningDate, prevLabel, prevPendingAmt, prevLabel]
            );
          }

          whatsappUrl = buildWhatsAppLink(
            updated.mobile_number,
            admissionApprovedMessage({
              fullName: updated.full_name,
              academyId: updated.academy_id,
              branchName: target.branch_name || 'Academy',
              courses: enrollments.map((e) => e.course_name),
              feeAmount: billing?.payableAmount ?? null,
            })
          );
        }

        return {
          user: serializeUser(updated),
          enrollments,
          billing,
          whatsappUrl,
        };
      });

      return res.json(payload);
    } catch (err) {
      return next(err);
    }
  });

  // List super_admin & branch_admin accounts (super_admin only)
  router.get('/users', requireAuth, requireRole('super_admin'), async (_req, res, next) => {
    try {
      const result = await pool.query(
        `SELECT u.id, u.academy_id, u.role, u.branch_id, u.full_name, u.mobile_number,
                u.email, u.status, u.created_at, b.name AS branch_name, b.base_code AS branch_code
         FROM users u
         LEFT JOIN branches b ON b.id = u.branch_id
         WHERE u.role IN ('super_admin', 'branch_admin')
         ORDER BY u.id DESC`
      );
      return res.json({ users: result.rows.map((r) => serializeUser(r)) });
    } catch (err) {
      return next(err);
    }
  });

  // Provision branch_admin or super_admin (strictly restricted to super_admin)
  router.post('/users', requireAuth, requireRole('super_admin'), async (req, res, next) => {
    try {
      const body = req.body || {};
      const requestedRole = String(body.role || '').trim();
      if (!ADMIN_PROVISION_ROLES.has(requestedRole)) {
        return res.status(400).json({
          error: 'Role must be branch_admin or super_admin',
          fields: { role: 'Select branch_admin or super_admin' },
        });
      }

      const needsBranch = requestedRole === 'branch_admin';
      const { fields, data } = validateBaseRegistration(body, { requireBranch: needsBranch });
      if (Object.keys(fields).length > 0) {
        return res.status(400).json({ error: 'Validation failed', fields });
      }

      let branch = null;
      if (needsBranch) {
        branch = await findBranchById(pool, data.branchId);
        if (!branch) {
          return res.status(400).json({
            error: 'Selected branch was not found',
            fields: { branch_id: 'Selected branch was not found' },
          });
        }
      }

      const dupFields = await checkDuplicates(pool, {
        mobileNumber: data.mobileNumber,
        email: data.email,
      });
      if (Object.keys(dupFields).length > 0) {
        return res.status(409).json({
          error: Object.values(dupFields)[0],
          fields: dupFields,
        });
      }

      const passwordHash = await bcrypt.hash(data.password, 12);

      const created = await withTransaction(pool, async (client) => {
        const year = new Date().getFullYear();
        let academyId;

        if (requestedRole === 'branch_admin') {
          academyId = await generateAcademyId(client, {
            branchId: branch.id,
            baseCode: branch.base_code,
            role: 'branch_admin',
            year,
          });
        } else {
          // Use head branch ID sequence row or count for super_admin cleanly
          const saCount = await client.query(
            `SELECT COUNT(*)::int AS cnt FROM users WHERE role = 'super_admin'`
          );
          const nextNum = Number(saCount.rows[0]?.cnt || 0) + 1;
          academyId = `RRA${year}SA${String(nextNum).padStart(2, '0')}`;
        }

        const insertRes = await client.query(
          `INSERT INTO users (
             academy_id, role, branch_id, full_name, mobile_number, email,
             password_hash, status, created_by
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'active', $8)
           RETURNING id, academy_id, role, branch_id, full_name, mobile_number, email, status, created_at`,
          [
            academyId,
            requestedRole,
            branch ? branch.id : null,
            data.fullName,
            data.mobileNumber,
            data.email,
            passwordHash,
            req.user.sub,
          ]
        );
        const row = insertRes.rows[0];
        row.branch_name = branch?.name ?? null;
        row.branch_code = branch?.base_code ?? null;
        return serializeUser(row);
      });

      return res.status(201).json({
        message: 'Admin account created successfully',
        user: created,
      });
    } catch (err) {
      const uniqueErr = mapUniqueError(err);
      if (uniqueErr) {
        return res.status(409).json(uniqueErr);
      }
      return next(err);
    }
  });

  return router;
}
