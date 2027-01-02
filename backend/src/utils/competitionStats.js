export const COMPETITION_LEVELS = [
  'National Level Competition',
  'State Level Competition',
  'District Level Competition',
  'Local Level Competition',
  'School Level Competition',
];

export function normalizeCompetitionStats(rows = []) {
  const byLevel = new Map();
  for (const r of rows) {
    const level = String(r.level || '').trim();
    if (!level) continue;
    const participated = Boolean(r.participated) || Number(r.participations || 0) > 0 || Number(r.won || 0) > 0;
    const participations = Math.max(participated ? 1 : 0, Math.round(Number(r.participations || 0)));
    const won = Math.max(0, Math.round(Number(r.won || 0)));
    byLevel.set(level, {
      level,
      participated,
      participations: Math.max(participations, won),
      won,
    });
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

export function summarizeCompetitionStats(stats = []) {
  const normalized = normalizeCompetitionStats(stats);
  const totalParticipations = normalized.reduce((s, r) => s + Number(r.participations || 0), 0);
  const totalWon = normalized.reduce((s, r) => s + Number(r.won || 0), 0);
  return {
    levels: normalized,
    totalParticipations,
    totalWon,
  };
}
