const DISCIPLINE_COURSES = {
  dance: ['dance', 'bharatanatyam', 'kuchipudi', 'folk dance', 'western dance', 'western', 'kolahalam'],
  music: ['music', 'classical vocal', 'keyboard & rhythm', 'keyboard', 'vocal', 'light & film music'],
  acting: ['acting', 'stage & film acting', 'camera & film acting', 'kids creative drama', 'voice & expression'],
  karate: ['karate', 'shotokan karate'],
};

/**
 * Checks whether an enrolled course name satisfies a batch's course/discipline filter.
 * Supports exact match (e.g. "Kuchipudi" -> "Kuchipudi") as well as broad discipline
 * batches (e.g. "Dance" matches Kuchipudi, Western Dance, Folk Dance, Bharatanatyam, Kolahalam).
 */
export function courseMatchesBatchDiscipline(batchCourseName, enrolledCourseName) {
  const b = String(batchCourseName || '').trim().toLowerCase();
  const e = String(enrolledCourseName || '').trim().toLowerCase();
  if (!b || !e) return false;
  if (b === e || e.includes(b)) return true;

  // Handle "Western" <-> "Western Dance" cleanly
  if (b === 'western dance' && e === 'western') return true;
  if (b === 'western' && e.includes('western')) return true;

  const family = DISCIPLINE_COURSES[b];
  if (family) {
    return family.some((c) => e === c || e.includes(c));
  }
  return false;
}

/**
 * Syncs matching active students in a branch into matching batches by branch_id + discipline.
 * Safe to run inside an existing transaction.
 */
export async function syncStudentToMatchingBatches(client, { studentUserId, branchId, courses = [] }) {
  if (!studentUserId || !branchId || !courses.length) return;
  const bRes = await client.query(
    `SELECT id, course_name FROM batches WHERE branch_id = $1 AND is_active = TRUE`,
    [branchId]
  );
  for (const batch of bRes.rows) {
    const matches = courses.some((c) => courseMatchesBatchDiscipline(batch.course_name, c));
    if (!matches) continue;
    const exists = await client.query(
      `SELECT 1 FROM batch_students WHERE batch_id = $1 AND student_user_id = $2 LIMIT 1`,
      [batch.id, studentUserId]
    );
    if (exists.rowCount === 0) {
      await client.query(
        `INSERT INTO batch_students (batch_id, student_user_id) VALUES ($1, $2)`,
        [batch.id, studentUserId]
      );
    }
  }
}

/**
 * Populates a newly created or updated batch with active students from the same branch
 * whose student_enrollments match the batch discipline.
 */
export async function syncBatchWithEnrolledStudents(client, { batchId, branchId, courseName }) {
  if (!batchId || !branchId || !courseName) return;
  const enRes = await client.query(
    `SELECT se.student_user_id, se.course_name
     FROM student_enrollments se
     JOIN users u ON u.id = se.student_user_id
     WHERE se.branch_id = $1 AND se.status = 'active' AND u.status = 'active'`,
    [branchId]
  );
  const matchedIds = new Set();
  for (const row of enRes.rows) {
    if (courseMatchesBatchDiscipline(courseName, row.course_name)) {
      matchedIds.add(row.student_user_id);
    }
  }
  for (const sid of matchedIds) {
    const exists = await client.query(
      `SELECT 1 FROM batch_students WHERE batch_id = $1 AND student_user_id = $2 LIMIT 1`,
      [batchId, sid]
    );
    if (exists.rowCount === 0) {
      await client.query(
        `INSERT INTO batch_students (batch_id, student_user_id) VALUES ($1, $2)`,
        [batchId, sid]
      );
    }
  }
}

/**
 * Resolves the authoritative student roster for a specific batch within batch.branch_id,
 * combining explicit batch_students AND active branch enrollments matching batch discipline.
 */
export async function getScopedBatchRoster(poolOrClient, batch) {
  const [explicitRes, branchEnrollRes] = await Promise.all([
    poolOrClient.query(
      `SELECT u.id, u.academy_id, u.full_name, u.photo_url, u.mobile_number
       FROM batch_students bs
       JOIN users u ON u.id = bs.student_user_id
       WHERE bs.batch_id = $1 AND u.branch_id = $2
       ORDER BY u.full_name ASC`,
      [batch.id, batch.branch_id]
    ),
    poolOrClient.query(
      `SELECT u.id, u.academy_id, u.full_name, u.photo_url, u.mobile_number, se.course_name
       FROM student_enrollments se
       JOIN users u ON u.id = se.student_user_id
       WHERE se.branch_id = $1 AND se.status = 'active' AND u.status = 'active'
       ORDER BY u.full_name ASC`,
      [batch.branch_id]
    ),
  ]);

  const byId = new Map();
  for (const row of explicitRes.rows) {
    byId.set(row.id, {
      id: row.id,
      academyId: row.academy_id,
      fullName: row.full_name,
      photoUrl: row.photo_url,
      mobileNumber: row.mobile_number,
      enrolledCourse: batch.course_name,
    });
  }
  for (const row of branchEnrollRes.rows) {
    if (courseMatchesBatchDiscipline(batch.course_name, row.course_name)) {
      if (!byId.has(row.id)) {
        byId.set(row.id, {
          id: row.id,
          academyId: row.academy_id,
          fullName: row.full_name,
          photoUrl: row.photo_url,
          mobileNumber: row.mobile_number,
          enrolledCourse: row.course_name,
        });
      }
    }
  }
  return Array.from(byId.values()).sort((a, b) => a.fullName.localeCompare(b.fullName));
}
