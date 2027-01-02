export function computeGrade(score) {
  if (score === null || score === undefined || Number.isNaN(Number(score))) return null;
  const n = Number(score);
  if (n >= 95) return 'A++';
  if (n >= 90) return 'A+';
  if (n >= 85) return 'A';
  if (n >= 80) return 'B+';
  return 'B';
}

export const COMPETITION_LEVELS = [
  'National Level Competition',
  'State Level Competition',
  'District Level Competition',
  'Local Level Competition',
  'School Level Competition',
];

export function defaultCompetitionStats(existing = []) {
  const byLevel = new Map();
  for (const r of existing || []) {
    if (r?.level) {
      const participated = Boolean(r.participated) || Number(r.participations || 0) > 0 || Number(r.won || 0) > 0;
      const participations = Math.max(participated ? 1 : 0, Math.round(Number(r.participations || 0)));
      const won = Math.max(0, Math.round(Number(r.won || 0)));
      byLevel.set(r.level, {
        level: r.level,
        participated,
        participations: Math.max(participations, won),
        won,
      });
    }
  }
  return COMPETITION_LEVELS.map((level) => (
    byLevel.get(level) || {
      level,
      participated: false,
      participations: 0,
      won: 0,
    }
  ));
}

export function summarizeAwards(awards = [], competitionStats = []) {
  const wonKeys = new Set();
  let competitionRows = 0;
  let wonCount = 0;
  let giftsCount = 0;
  let certificatesCount = 0;

  const competitionKeys = new Set();
  for (const a of awards) {
    const key = `${String(a.eventName || a.title || '').trim().toLowerCase()}::${String(a.awardDate || '').slice(0, 10)}`;
    if (a.category === 'competition') {
      competitionRows += 1;
      competitionKeys.add(key);
    } else if (a.category === 'first_prize' || a.category === 'medal') {
      wonCount += 1;
      wonKeys.add(key);
    } else if (a.category === 'shawl' || a.category === 'memento') {
      giftsCount += 1;
    } else if (a.category === 'certificate') {
      certificatesCount += 1;
    }
  }

  let extraWinEvents = 0;
  for (const wk of wonKeys) {
    if (!competitionKeys.has(wk)) extraWinEvents += 1;
  }

  const levelParticipations = (competitionStats || []).reduce((s, r) => s + Number(r.participations || 0), 0);
  const levelWon = (competitionStats || []).reduce((s, r) => s + Number(r.won || 0), 0);

  const attendedCount = competitionRows + extraWinEvents + levelParticipations;
  const totalWonCount = wonCount + levelWon;

  return {
    totalCount: awards.length,
    attendedCount,
    wonCount: totalWonCount,
    levelParticipations,
    levelWon,
    giftsCount,
    certificatesCount,
  };
}
