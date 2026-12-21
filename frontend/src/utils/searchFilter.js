const CATEGORY_KEYWORDS = {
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

/**
 * Multi-token search matcher supporting IDs, names, mobiles, branches,
 * enrolled courses, and category aliases (e.g. "dancers", "dancer bhimadolu").
 */
export function matchesAdminSearch(row, query) {
  const tokens = String(query || '')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return true;

  const coursesText = (row.enrollments || []).map((e) => e.courseName).join(' ');
  const haystack = [
    row.academyId,
    row.fullName,
    row.studentName,
    row.mobileNumber,
    row.email,
    row.branchName,
    row.specialization,
    row.guardianName,
    row.courseName,
    coursesText,
    row.periodLabel,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return tokens.every((token) => {
    const candidates = CATEGORY_KEYWORDS[token] || [token];
    return candidates.some((kw) => haystack.includes(kw));
  });
}
