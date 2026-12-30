import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { withTransaction } from '../db/pool.js';
import { clearSessionCookie, issueSessionCookie, requireAuth } from '../middleware/auth.js';
import { generateAcademyId } from '../utils/academyId.js';
import { buildWhatsAppLink, registrationSubmittedMessage } from '../services/whatsapp.js';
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

export function createAuthRouter(pool, upload, photoService) {
  const router = Router();

  async function handlePublicRegister(req, res, next, fixedRole) {
    const body = req.body || {};
    const { fields, data } = validateBaseRegistration(body, { requireBranch: true });

    const altMobile = cleanOptionalText(body.alt_mobile ?? body.altMobile);
    if (fixedRole === 'student_parent' && altMobile && !MOBILE_RE.test(altMobile)) {
      fields.alt_mobile = 'Alternate mobile must be a valid 10-digit number';
    }

    if (Object.keys(fields).length > 0) {
      return res.status(400).json({ error: 'Validation failed', fields });
    }

    let uploaded = { photoUrl: null, photoPublicId: null };

    try {
      const branch = await findBranchById(pool, data.branchId);
      if (!branch) {
        return res.status(400).json({
          error: 'Selected branch was not found',
          fields: { branch_id: 'Selected branch was not found' },
        });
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

      if (req.file?.buffer) {
        uploaded = await photoService.uploadPhoto(req.file.buffer, {
          role: fixedRole,
          branchName: branch.name,
        });
      }

      const passwordHash = await bcrypt.hash(data.password, 12);

      const created = await withTransaction(pool, async (client) => {
        const academyId = await generateAcademyId(client, {
          branchId: branch.id,
          baseCode: branch.base_code,
          role: fixedRole,
        });

        const bloodGroup = cleanBloodGroup(body.blood_group ?? body.bloodGroup);
        const userRes = await client.query(
          `INSERT INTO users (
             academy_id, role, branch_id, full_name, mobile_number, email,
             password_hash, photo_url, photo_public_id, blood_group, status
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'pending_approval')
           RETURNING id, academy_id, role, branch_id, full_name, mobile_number, email, photo_url, photo_public_id, blood_group, status, created_at`,
          [
            academyId,
            fixedRole,
            branch.id,
            data.fullName,
            data.mobileNumber,
            data.email,
            passwordHash,
            uploaded.photoUrl,
            uploaded.photoPublicId,
            bloodGroup,
          ]
        );
        const userRow = userRes.rows[0];
        userRow.branch_name = branch.name;
        userRow.branch_code = branch.base_code;

        let profile = null;
        let enrollments = [];
        if (fixedRole === 'student_parent') {
          const profRes = await client.query(
            `INSERT INTO student_profiles (
               user_id, student_name, gender, date_of_birth, guardian_name, guardian_rel, alt_mobile, address, joining_date
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
             RETURNING student_name, gender, date_of_birth, guardian_name, guardian_rel, alt_mobile, address, joining_date`,
            [
              userRow.id,
              data.fullName,
              cleanOptionalText(body.gender),
              cleanOptionalDate(body.date_of_birth ?? body.dob),
              cleanOptionalText(body.guardian_name ?? body.guardianName ?? body.parentName),
              cleanOptionalText(body.guardian_rel ?? body.guardianRel ?? body.relation),
              altMobile,
              cleanOptionalText(body.address),
              cleanOptionalDate(body.joining_date ?? body.joiningDate),
            ]
          );
          profile = profRes.rows[0];

          const selectedCourse = cleanOptionalText(
            body.specialization ?? body.course_name ?? body.courseName ?? body.course
          );
          if (selectedCourse) {
            const enRes = await client.query(
              `INSERT INTO student_enrollments (student_user_id, branch_id, course_name, status, enrolled_at)
               VALUES ($1, $2, $3, 'active', $4)
               RETURNING id, course_name, status, enrolled_at`,
              [
                userRow.id,
                branch.id,
                selectedCourse,
                cleanOptionalDate(body.joining_date ?? body.joiningDate) || new Date().toISOString().slice(0, 10),
              ]
            );
            enrollments = enRes.rows.map((e) => ({
              id: e.id,
              courseName: e.course_name,
              status: e.status,
              enrolledAt: e.enrolled_at,
            }));
          }
        } else {
          const profRes = await client.query(
            `INSERT INTO master_profiles (user_id, specialization, joining_date)
             VALUES ($1, $2, $3)
             RETURNING specialization, monthly_salary, joining_date`,
            [
              userRow.id,
              cleanOptionalText(body.specialization),
              cleanOptionalDate(body.joining_date ?? body.joiningDate),
            ]
          );
          profile = profRes.rows[0];
        }

        const serialized = serializeUser(userRow, profile);
        if (fixedRole === 'student_parent') {
          serialized.enrollments = enrollments;
          serialized.specialization = enrollments[0]?.courseName || null;
        }
        return serialized;
      });

      const whatsappUrl = buildWhatsAppLink(
        created.mobileNumber,
        registrationSubmittedMessage({
          fullName: created.fullName,
          academyId: created.academyId,
          branchName: created.branchName || 'Academy',
        })
      );

      return res.status(201).json({
        message: 'Registration completed successfully',
        user: created,
        whatsappUrl,
      });
    } catch (err) {
      await photoService.deletePhoto(uploaded.photoPublicId);
      const uniqueErr = mapUniqueError(err);
      if (uniqueErr) {
        return res.status(409).json(uniqueErr);
      }
      return next(err);
    }
  }

  // Public Student / Parent registration (hardcodes role = 'student_parent')
  router.post('/register/student', upload.single('photo'), (req, res, next) =>
    handlePublicRegister(req, res, next, 'student_parent')
  );

  // Public Master registration (hardcodes role = 'master')
  router.post('/register/master', upload.single('photo'), (req, res, next) =>
    handlePublicRegister(req, res, next, 'master')
  );

  // Standard login for student_parent and master using mobile_number OR academy_id
  router.post('/login', async (req, res, next) => {
    try {
      const identifier = String(req.body?.identifier ?? req.body?.uid ?? '').trim();
      const password = String(req.body?.password ?? '');

      if (!identifier || !password) {
        return res.status(400).json({ error: 'Mobile number or ID and password are required' });
      }

      const result = await pool.query(
        `SELECT u.*, b.name AS branch_name, b.base_code AS branch_code
         FROM users u
         LEFT JOIN branches b ON b.id = u.branch_id
         WHERE (u.mobile_number = $1 OR LOWER(u.academy_id) = LOWER($1))
           AND u.role IN ('student_parent', 'master')
         LIMIT 1`,
        [identifier]
      );

      const user = result.rows[0];
      if (!user || !(await bcrypt.compare(password, user.password_hash))) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }

      if (user.status === 'inactive') {
        return res.status(403).json({ error: 'Your account is inactive. Please contact the academy office.' });
      }

      await pool.query('UPDATE users SET last_login_at = NOW() WHERE id = $1', [user.id]);
      issueSessionCookie(res, user);
      return res.json({ user: serializeUser(user) });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/logout', (_req, res) => {
    clearSessionCookie(res);
    return res.json({ ok: true });
  });

  router.get('/me', requireAuth, async (req, res, next) => {
    try {
      const result = await pool.query(
        `SELECT u.id, u.academy_id, u.role, u.branch_id, u.full_name, u.mobile_number,
                u.email, u.photo_url, u.photo_public_id, u.blood_group, u.status, u.created_at,
                b.name AS branch_name, b.base_code AS branch_code
         FROM users u
         LEFT JOIN branches b ON b.id = u.branch_id
         WHERE u.id = $1
         LIMIT 1`,
        [req.user.sub]
      );

      const row = result.rows[0];
      if (!row) {
        return res.status(404).json({ error: 'User not found' });
      }

      let profile = null;
      if (row.role === 'student_parent') {
        const p = await pool.query(
          `SELECT student_name, gender, date_of_birth, guardian_name, guardian_rel, alt_mobile, address, joining_date
           FROM student_profiles WHERE user_id = $1 LIMIT 1`,
          [row.id]
        );
        profile = p.rows[0] || null;
      } else if (row.role === 'master') {
        const p = await pool.query(
          `SELECT specialization, monthly_salary, joining_date
           FROM master_profiles WHERE user_id = $1 LIMIT 1`,
          [row.id]
        );
        profile = p.rows[0] || null;
      }

      return res.json({ user: serializeUser(row, profile) });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/change-password', requireAuth, async (req, res, next) => {
    try {
      const currentPassword = String(req.body?.currentPassword ?? '');
      const newPassword = String(req.body?.newPassword ?? '');

      if (!currentPassword || !newPassword) {
        return res.status(400).json({ error: 'Current password and new password are required' });
      }
      if (newPassword.length < 6) {
        return res.status(400).json({ error: 'New password must be at least 6 characters' });
      }

      const result = await pool.query(
        `SELECT id, password_hash FROM users WHERE id = $1 LIMIT 1`,
        [req.user.sub]
      );
      const user = result.rows[0];
      if (!user || !(await bcrypt.compare(currentPassword, user.password_hash))) {
        return res.status(401).json({ error: 'Current password is incorrect' });
      }

      const nextHash = await bcrypt.hash(newPassword, 12);
      await pool.query(
        `UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2`,
        [nextHash, user.id]
      );
      return res.json({ ok: true, message: 'Password updated successfully' });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
