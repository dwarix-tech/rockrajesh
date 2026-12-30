export function summarizeAwards(awards = []) {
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

  const attendedCount = competitionRows + extraWinEvents;

  return {
    totalCount: awards.length,
    attendedCount,
    wonCount,
    giftsCount,
    certificatesCount,
  };
}
