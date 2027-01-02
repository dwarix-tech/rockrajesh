import express from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { summarizeCompetitionStats } from '../utils/competitionStats.js';

function computeAge(dobValue) {
  if (!dobValue) return null;
  const dob = new Date(dobValue);
  if (Number.isNaN(dob.getTime())) return null;
  const now = new Date();
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const monthDiff = now.getUTCMonth() - dob.getUTCMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getUTCDate() < dob.getUTCDate())) {
    age -= 1;
  }
  return age >= 0 ? age : null;
}

export function computeGrade(score) {
  if (score === null || score === undefined) return null;
  if (score >= 95) return 'A++';
  if (score >= 90) return 'A+';
  if (score >= 85) return 'A';
  if (score >= 80) return 'B+';
  return 'B';
}

function buildAcademicYearLabel(date = new Date()) {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const startYear = month >= 4 ? year : year - 1;
  return `${startYear} - ${startYear + 1}`;
}

function buildSkillsBreakdown(evaluation) {
  if (!evaluation) return [];
  const toPct = (val) => Math.max(0, Math.min(100, Math.round(Number(val || 0) * 10)));
  return [
    {
      key: 'technique_rhythm',
      label: 'Technique & Rhythm',
      subtitle: 'Footwork, posture, stamina',
      score: toPct(evaluation.stage_presence),
      rawRating: Number(evaluation.stage_presence || 0),
    },
    {
      key: 'expression_abhinaya',
      label: 'Expression & Abhinaya',
      subtitle: 'Facial expression, emotional depth',
      score: toPct(evaluation.expressions),
      rawRating: Number(evaluation.expressions || 0),
    },
    {
      key: 'stage_presence_confidence',
      label: 'Stage Presence & Confidence',
      subtitle: 'Poise, projection, stage fearlessness',
      score: toPct(evaluation.confidence),
      rawRating: Number(evaluation.confidence || 0),
    },
    {
      key: 'discipline_punctuality',
      label: 'Discipline & Punctuality',
      subtitle: 'Respect, attendance, dedication',
      score: toPct(evaluation.discipline),
      rawRating: Number(evaluation.discipline || 0),
    },
    {
      key: 'uniform_practice',
      label: 'Uniform & Practice Compliance',
      subtitle: 'Attire, neatness, dedication',
      score: toPct(evaluation.uniform_compliance),
      rawRating: Number(evaluation.uniform_compliance || 0),
    },
  ];
}

export async function buildStudentProgressCard(pool, actorUser, studentId, { includeFees = false } = {}) {
  const numericStudentId = Number(studentId);
  if (!Number.isInteger(numericStudentId) || numericStudentId <= 0) {
    const err = new Error('Invalid student id');
    err.status = 400;
    throw err;
  }

  const studentRes = await pool.query(
    `SELECT u.id, u.academy_id, u.role, u.branch_id, u.full_name, u.mobile_number, u.email,
            u.photo_url, u.blood_group, u.status, u.created_at,
            b.name AS branch_name, b.base_code AS branch_base_code,
            sp.gender, sp.date_of_birth, sp.guardian_name, sp.guardian_rel,
            sp.alt_mobile, sp.address, sp.joining_date
     FROM users u
     LEFT JOIN branches b ON b.id = u.branch_id
     LEFT JOIN student_profiles sp ON sp.user_id = u.id
     WHERE u.id = $1 AND u.role = 'student_parent'`,
    [numericStudentId],
  );

  if (studentRes.rowCount === 0) {
    const err = new Error('Student not found');
    err.status = 404;
    throw err;
  }

  const student = studentRes.rows[0];

  // Enforce strict RBAC boundaries per role
  if (actorUser.role === 'student_parent') {
    if (Number(actorUser.sub) !== Number(student.id)) {
      const err = new Error('You may only view your own progress card');
      err.status = 403;
      throw err;
    }
  } else if (actorUser.role === 'branch_admin') {
    if (Number(actorUser.branchId) !== Number(student.branch_id)) {
      const err = new Error('Access restricted to your assigned branch');
      err.status = 403;
      throw err;
    }
  } else if (actorUser.role === 'master') {
    const [enrollAssign, batchAssign] = await Promise.all([
      pool.query(
        `SELECT 1 FROM student_enrollments WHERE student_user_id = $1 AND master_user_id = $2 LIMIT 1`,
        [numericStudentId, actorUser.sub],
      ),
      pool.query(
        `SELECT 1
         FROM batch_students bs
         JOIN batches ba ON ba.id = bs.batch_id
         WHERE bs.student_user_id = $1 AND ba.master_user_id = $2
         LIMIT 1`,
        [numericStudentId, actorUser.sub],
      ),
    ]);
    if (enrollAssign.rowCount === 0 && batchAssign.rowCount === 0) {
      const err = new Error('Access restricted to students in your assigned batches or courses');
      err.status = 403;
      throw err;
    }
  } else if (actorUser.role !== 'super_admin') {
    const err = new Error('Forbidden');
    err.status = 403;
    throw err;
  }

  const [enrollmentsRes, batchesRes, attendanceRes, evaluationsRes, awardsRes, compStatsRes] = await Promise.all([
    pool.query(
      `SELECT se.id, se.course_name, se.status, se.enrolled_at, se.branch_id,
              b.name AS branch_name, se.master_user_id, mu.full_name AS master_name
       FROM student_enrollments se
       LEFT JOIN branches b ON b.id = se.branch_id
       LEFT JOIN users mu ON mu.id = se.master_user_id
       WHERE se.student_user_id = $1
       ORDER BY se.enrolled_at ASC, se.id ASC`,
      [numericStudentId],
    ),
    pool.query(
      `SELECT bs.batch_id, ba.course_name, ba.schedule_days, ba.start_time, ba.end_time,
              ba.master_user_id, mu.full_name AS master_name
       FROM batch_students bs
       JOIN batches ba ON ba.id = bs.batch_id
       LEFT JOIN users mu ON mu.id = ba.master_user_id
       WHERE bs.student_user_id = $1 AND ba.is_active = TRUE
       ORDER BY ba.id ASC`,
      [numericStudentId],
    ),
    pool.query(
      `SELECT sa.batch_id, ba.course_name, sa.status, sa.attendance_date
       FROM student_attendance sa
       LEFT JOIN batches ba ON ba.id = sa.batch_id
       WHERE sa.student_user_id = $1
       ORDER BY sa.attendance_date DESC, sa.id DESC`,
      [numericStudentId],
    ),
    pool.query(
      `SELECT se.*, eu.full_name AS evaluator_name
       FROM student_evaluations se
       LEFT JOIN users eu ON eu.id = se.evaluated_by
       WHERE se.student_user_id = $1
       ORDER BY se.evaluated_at DESC, se.id DESC`,
      [numericStudentId],
    ),
    pool.query(
      `SELECT id, title, category, event_name, award_date, notes, created_at
       FROM student_awards
       WHERE student_user_id = $1
       ORDER BY award_date DESC NULLS LAST, id DESC`,
      [numericStudentId],
    ),
    pool.query(
      `SELECT level, participated, participations, won
       FROM student_competition_stats
       WHERE student_user_id = $1`,
      [numericStudentId],
    ),
  ]);

  // Attendance aggregation (overall + per course/batch) in JS for portability
  const byCourseMap = new Map();
  let presentCount = 0;
  let absentCount = 0;
  let excusedCount = 0;

  for (const row of attendanceRes.rows) {
    const courseName = row.course_name || 'General Batch';
    if (!byCourseMap.has(courseName)) {
      byCourseMap.set(courseName, {
        courseName,
        totalSessions: 0,
        presentCount: 0,
        absentCount: 0,
        excusedCount: 0,
      });
    }
    const bucket = byCourseMap.get(courseName);
    bucket.totalSessions += 1;
    if (row.status === 'present') {
      presentCount += 1;
      bucket.presentCount += 1;
    } else if (row.status === 'absent') {
      absentCount += 1;
      bucket.absentCount += 1;
    } else if (row.status === 'excused') {
      excusedCount += 1;
      bucket.excusedCount += 1;
    }
  }

  const totalSessions = attendanceRes.rows.length;
  const attendedCount = presentCount;
  const ratePct = totalSessions > 0 ? Math.round(((presentCount + excusedCount) / totalSessions) * 100) : 0;

  const byCourse = Array.from(byCourseMap.values()).map((c) => ({
    ...c,
    ratePct: c.totalSessions > 0 ? Math.round(((c.presentCount + c.excusedCount) / c.totalSessions) * 100) : 0,
  }));

  const evalScore = (ev) => {
    if (!ev) return null;
    const avg =
      (Number(ev.stage_presence || 0) +
        Number(ev.expressions || 0) +
        Number(ev.confidence || 0) +
        Number(ev.discipline || 0) +
        Number(ev.uniform_compliance || 0)) /
      5;
    return Math.max(0, Math.min(100, Math.round(avg * 10 - Number(ev.deductions || 0))));
  };

  // Evaluations & skills
  const latestEvaluation = evaluationsRes.rows[0] || null;
  const skills = buildSkillsBreakdown(latestEvaluation);
  const overallScore = evalScore(latestEvaluation);
  const grade = computeGrade(overallScore);

  const courseProgress = enrollmentsRes.rows.map((en) => {
    const attMatch = byCourse.find(
      (c) => String(c.courseName || '').trim().toLowerCase() === String(en.course_name || '').trim().toLowerCase()
    );
    const courseEval = evaluationsRes.rows.find(
      (ev) => ev.course_name && String(ev.course_name).trim().toLowerCase() === String(en.course_name || '').trim().toLowerCase()
    );
    const score = evalScore(courseEval);
    return {
      courseName: en.course_name,
      status: en.status,
      enrolledAt: en.enrolled_at,
      masterName: en.master_name || null,
      totalSessions: attMatch?.totalSessions || 0,
      presentCount: attMatch?.presentCount || 0,
      absentCount: attMatch?.absentCount || 0,
      ratePct: attMatch?.ratePct ?? 0,
      overallScore: score,
      grade: computeGrade(score),
    };
  });

  // Awards & Honors counts
  const awards = awardsRes.rows.map((a) => ({
    id: a.id,
    title: a.title,
    category: a.category,
    eventName: a.event_name,
    awardDate: a.award_date,
    notes: a.notes,
  }));
  const giftsCount = awards.filter((a) => a.category === 'shawl' || a.category === 'memento').length;
  const compSummary = summarizeCompetitionStats(compStatsRes.rows);

  // Determine primary instructor name for the card signature
  const primaryMasterName =
    enrollmentsRes.rows.find((e) => e.master_name)?.master_name ||
    batchesRes.rows.find((b) => b.master_name)?.master_name ||
    latestEvaluation?.evaluator_name ||
    'Academy Instructor';

  // Gate fee summary strictly by role & toggle
  let feeSummary = null;
  const canViewFees =
    actorUser.role === 'super_admin' ||
    actorUser.role === 'branch_admin' ||
    (actorUser.role === 'student_parent' && includeFees);

  if (canViewFees) {
    const [planRes, invRes] = await Promise.all([
      pool.query(
        `SELECT monthly_amount, sibling_concession, cycle_day, concession_notes, is_active
         FROM fee_plans
         WHERE student_user_id = $1 AND is_active = TRUE
         ORDER BY id DESC LIMIT 1`,
        [numericStudentId],
      ),
      pool.query(
        `SELECT status, amount_due, amount_paid, period_label, billing_cycle_date
         FROM fee_invoices
         WHERE student_user_id = $1
         ORDER BY billing_cycle_date DESC, id DESC`,
        [numericStudentId],
      ),
    ]);

    const plan = planRes.rows[0] || null;
    let paidAmount = 0;
    let pendingAmount = 0;
    let advanceAmount = 0;
    let pendingCount = 0;
    let paidCount = 0;
    for (const inv of invRes.rows) {
      const due = Number(inv.amount_due || 0);
      const paid = Number(inv.amount_paid || 0);
      if (inv.status === 'paid') {
        paidAmount += paid || due;
        paidCount += 1;
      } else if (inv.status === 'advance') {
        advanceAmount += paid || due;
        paidCount += 1;
      } else {
        paidAmount += paid;
        pendingAmount += Math.max(0, due - paid);
        pendingCount += 1;
      }
    }

    feeSummary = {
      monthlyFee: plan ? Number(plan.monthly_amount || 0) : null,
      siblingConcession: plan ? Number(plan.sibling_concession || 0) : 0,
      cycleDay: plan ? plan.cycle_day : null,
      concessionNotes: plan ? plan.concession_notes : null,
      paidAmount,
      pendingAmount,
      advanceAmount,
      pendingCount,
      paidCount,
      latestInvoice: invRes.rows[0] || null,
    };
  }

  return {
    generatedAt: new Date().toISOString(),
    academicYear: buildAcademicYearLabel(),
    student: {
      id: student.id,
      academyId: student.academy_id,
      fullName: student.full_name,
      mobileNumber: student.mobile_number,
      altMobile: student.alt_mobile,
      email: student.email,
      photoUrl: student.photo_url,
      bloodGroup: student.blood_group ?? null,
      status: student.status,
      branchId: student.branch_id,
      branchName: student.branch_name || 'Main Branch',
      branchCode: student.branch_base_code || null,
      gender: student.gender,
      dateOfBirth: student.date_of_birth,
      age: computeAge(student.date_of_birth),
      guardianName: student.guardian_name,
      guardianRel: student.guardian_rel,
      address: student.address,
      joiningDate: student.joining_date || student.created_at,
    },
    enrollments: enrollmentsRes.rows.map((e) => ({
      id: e.id,
      courseName: e.course_name,
      status: e.status,
      enrolledAt: e.enrolled_at,
      branchName: e.branch_name,
      masterName: e.master_name,
    })),
    batches: batchesRes.rows.map((b) => ({
      batchId: b.batch_id,
      courseName: b.course_name,
      scheduleDays: b.schedule_days,
      startTime: b.start_time,
      endTime: b.end_time,
      masterName: b.master_name,
    })),
    courseProgress,
    attendance: {
      totalSessions,
      attendedCount,
      presentCount,
      absentCount,
      excusedCount,
      ratePct,
      byCourse,
    },
    performance: {
      overallScore,
      grade,
      skills,
      latestEvaluation: latestEvaluation
        ? {
            id: latestEvaluation.id,
            deductions: Number(latestEvaluation.deductions || 0),
            notes: latestEvaluation.notes,
            evaluatedBy: latestEvaluation.evaluator_name,
            evaluatedAt: latestEvaluation.evaluated_at,
          }
        : null,
      evaluationHistory: evaluationsRes.rows.map((ev) => ({
        id: ev.id,
        courseName: ev.course_name || null,
        stagePresence: ev.stage_presence,
        discipline: ev.discipline,
        expressions: ev.expressions,
        confidence: ev.confidence,
        uniformCompliance: ev.uniform_compliance,
        deductions: Number(ev.deductions || 0),
        notes: ev.notes,
        evaluatedBy: ev.evaluator_name,
        evaluatedAt: ev.evaluated_at,
      })),
    },
    awards,
    competitionStats: compSummary.levels,
    awardsSummary: {
      totalCount: awards.length,
      giftsCount,
      totalParticipations: compSummary.totalParticipations,
      totalWon: compSummary.totalWon,
    },
    signOffs: {
      instructorName: primaryMasterName,
      founderName: 'Sri Rock Rajesh',
      founderTitle: 'Founder & Director, Rock Rajesh Academy',
    },
    feeSummary,
  };
}

export function createProgressCardRouter(pool) {
  const router = express.Router();

  // Student / Parent self-service progress card
  router.get('/portal/progress-card', requireAuth, requireRole('student_parent'), async (req, res, next) => {
    try {
      const includeFees = req.query.includeFees === '1' || req.query.includeFees === 'true';
      const card = await buildStudentProgressCard(pool, req.user, req.user.sub, { includeFees });
      return res.json(card);
    } catch (err) {
      if (err.status) {
        return res.status(err.status).json({ error: err.message });
      }
      return next(err);
    }
  });

  // Admin / Master / Self student progress card endpoint
  router.get('/students/:studentId/progress-card', requireAuth, async (req, res, next) => {
    try {
      const includeFees = req.query.includeFees === '1' || req.query.includeFees === 'true';
      const card = await buildStudentProgressCard(pool, req.user, req.params.studentId, { includeFees });
      return res.json(card);
    } catch (err) {
      if (err.status) {
        return res.status(err.status).json({ error: err.message });
      }
      return next(err);
    }
  });

  return router;
}
