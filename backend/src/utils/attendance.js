import { courseMatchesBatchDiscipline } from './disciplines.js';

function toIso(val) {
  if (!val) return '';
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
}

/**
 * Computes overall (active-course-scoped) and per-course attendance separately.
 * - For active enrollments, only sessions on or after enrolled_at count toward that course
 *   (so shifting from Course A to Course B starts Course B's attendance from the shift date).
 * - Dropped/prior courses keep their own separate bucket so history is preserved without
 *   mixing into the active course's totals.
 */
export function buildCourseScopedAttendance(enrollments = [], attendanceRows = []) {
  const hasEnrollments = enrollments.length > 0;
  const activeEnrollments = enrollments.filter((e) => e.status === 'active');
  const droppedEnrollments = enrollments.filter((e) => e.status !== 'active');

  const courseBuckets = new Map();
  for (const en of activeEnrollments) {
    courseBuckets.set(`active::${String(en.course_name).toLowerCase()}`, {
      courseName: en.course_name,
      status: 'active',
      enrolledAt: toIso(en.enrolled_at),
      totalSessions: 0,
      presentCount: 0,
      absentCount: 0,
      excusedCount: 0,
    });
  }

  let activePresent = 0;
  let activeAbsent = 0;
  let activeExcused = 0;
  let activeTotal = 0;

  for (const row of attendanceRows) {
    const rowCourse = row.course_name || 'General Class';
    const rowDate = toIso(row.attendance_date);

    // Check if this attendance belongs to an active enrollment
    const activeMatch = activeEnrollments.find(
      (en) =>
        courseMatchesBatchDiscipline(en.course_name, rowCourse) ||
        courseMatchesBatchDiscipline(rowCourse, en.course_name)
    );

    if (activeMatch || !hasEnrollments) {
      if (activeMatch) {
        const enDate = toIso(activeMatch.enrolled_at);
        // Only count sessions from the enrollment/shift date onwards for the active course
        if (enDate && rowDate && rowDate < enDate) {
          continue;
        }
      }
      const courseLabel = activeMatch ? activeMatch.course_name : rowCourse;
      const key = `active::${String(courseLabel).toLowerCase()}`;
      if (!courseBuckets.has(key)) {
        courseBuckets.set(key, {
          courseName: courseLabel,
          status: 'active',
          enrolledAt: activeMatch ? toIso(activeMatch.enrolled_at) : '',
          totalSessions: 0,
          presentCount: 0,
          absentCount: 0,
          excusedCount: 0,
        });
      }
      const bucket = courseBuckets.get(key);
      bucket.totalSessions += 1;
      activeTotal += 1;
      if (row.status === 'present') {
        bucket.presentCount += 1;
        activePresent += 1;
      } else if (row.status === 'absent') {
        bucket.absentCount += 1;
        activeAbsent += 1;
      } else if (row.status === 'excused') {
        bucket.excusedCount += 1;
        activeExcused += 1;
      }
      continue;
    }

    // Otherwise track separately under prior/dropped course history
    const droppedMatch = droppedEnrollments.find(
      (en) =>
        courseMatchesBatchDiscipline(en.course_name, rowCourse) ||
        courseMatchesBatchDiscipline(rowCourse, en.course_name)
    );
    const label = droppedMatch ? droppedMatch.course_name : rowCourse;
    const key = `prior::${String(label).toLowerCase()}`;
    if (!courseBuckets.has(key)) {
      courseBuckets.set(key, {
        courseName: label,
        status: 'dropped',
        enrolledAt: droppedMatch ? toIso(droppedMatch.enrolled_at) : '',
        totalSessions: 0,
        presentCount: 0,
        absentCount: 0,
        excusedCount: 0,
      });
    }
    const bucket = courseBuckets.get(key);
    bucket.totalSessions += 1;
    if (row.status === 'present') bucket.presentCount += 1;
    else if (row.status === 'absent') bucket.absentCount += 1;
    else if (row.status === 'excused') bucket.excusedCount += 1;
  }

  const byCourse = Array.from(courseBuckets.values()).map((c) => ({
    ...c,
    ratePct: c.totalSessions > 0 ? Math.round((c.presentCount / c.totalSessions) * 1000) / 10 : 0,
  }));

  const ratePct = activeTotal > 0 ? Math.round((activePresent / activeTotal) * 1000) / 10 : 0;

  return {
    totalSessions: activeTotal,
    attendedCount: activePresent,
    presentCount: activePresent,
    absentCount: activeAbsent,
    excusedCount: activeExcused,
    ratePct,
    byCourse,
  };
}
