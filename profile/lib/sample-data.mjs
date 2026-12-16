import { createRng } from './svg.mjs';

export function buildSampleGithubData(username = 'satyamsrj') {
  const rng = createRng(`sample-calendar-${username}`);
  const endDate = new Date('2026-12-15T00:00:00Z');
  const totalDays = 52 * 7 + 2; // 366 days aligned into 53 columns
  const startDate = new Date(endDate.getTime() - (totalDays - 1) * 86400000);

  // Align startDate back to Sunday so weeks are clean 7-day columns
  const startDay = startDate.getUTCDay();
  const alignedStart = new Date(startDate.getTime() - startDay * 86400000);

  const allDays = [];
  let cursor = new Date(alignedStart.getTime());
  let idx = 0;

  // Deterministic longest streak window (18 days around weeks 30..32) and current streak (6 days)
  while (cursor <= endDate) {
    const iso = cursor.toISOString().slice(0, 10);
    const daysFromEnd = Math.round((endDate.getTime() - cursor.getTime()) / 86400000);
    let count = 0;

    if (idx >= 210 && idx <= 227) {
      // 18-day longest streak
      count = 3 + Math.floor(rng() * 8);
    } else if (daysFromEnd <= 5) {
      // 6-day current streak
      count = 2 + Math.floor(rng() * 6);
    } else if (idx === 209 || idx === 228 || daysFromEnd === 6) {
      // Explicit zero boundaries so streaks stay exact
      count = 0;
    } else {
      const r = rng();
      if (r > 0.62) count = 1 + Math.floor(rng() * 3);
      else if (r > 0.48) count = 4 + Math.floor(rng() * 6);
      else count = 0;
    }

    const level =
      count === 0
        ? 'NONE'
        : count <= 2
          ? 'FIRST_QUARTILE'
          : count <= 5
            ? 'SECOND_QUARTILE'
            : count <= 8
              ? 'THIRD_QUARTILE'
              : 'FOURTH_QUARTILE';

    allDays.push({ date: iso, contributionCount: count, contributionLevel: level });
    cursor = new Date(cursor.getTime() + 86400000);
    idx += 1;
  }

  const weeks = [];
  for (let i = 0; i < allDays.length; i += 7) {
    weeks.push({ contributionDays: allDays.slice(i, i + 7) });
  }

  const totalContributions = allDays.reduce((sum, d) => sum + d.contributionCount, 0);

  // Recompute streaks directly from generated days for exact consistency
  let longestCount = 0;
  let longestStart = null;
  let longestEnd = null;
  let runCount = 0;
  let runStart = null;
  for (const d of allDays) {
    if (d.contributionCount > 0) {
      if (runCount === 0) runStart = d.date;
      runCount += 1;
      if (runCount >= longestCount) {
        longestCount = runCount;
        longestStart = runStart;
        longestEnd = d.date;
      }
    } else {
      runCount = 0;
      runStart = null;
    }
  }

  let currentCount = 0;
  let currentStart = null;
  let currentEnd = allDays[allDays.length - 1]?.date || null;
  for (let i = allDays.length - 1; i >= 0 && allDays[i].contributionCount > 0; i--) {
    currentCount += 1;
    currentStart = allDays[i].date;
  }

  return {
    isSample: true,
    username,
    fetchedAt: null,
    stats: {
      commits: 412,
      prs: 28,
      issues: 19,
      stars: 46,
      repos: 18,
      followers: 24
    },
    languages: [
      { name: 'Python', color: '#3572A5', size: 580000 },
      { name: 'C++', color: '#f34b7d', size: 190000 },
      { name: 'TypeScript', color: '#3178c6', size: 120000 },
      { name: 'Shell', color: '#89e051', size: 60000 },
      { name: 'CMake', color: '#DA3434', size: 50000 }
    ],
    calendar: {
      totalContributions,
      weeks,
      currentStreak: { count: currentCount, start: currentStart, end: currentEnd },
      longestStreak: { count: longestCount, start: longestStart, end: longestEnd }
    }
  };
}
