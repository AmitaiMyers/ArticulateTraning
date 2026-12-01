// Progress statistics derived from the store state. Shared by the browser app and the MCP server.

import { analyzeSession, findPowerWords } from './analysis.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export function localDayKey(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

// Consecutive practice days ending today (or yesterday, so the streak survives until you practice today).
export function streakDays(sessions, now) {
  const practiced = new Set(sessions.map((session) => localDayKey(new Date(session.createdAt))));
  const cursor = new Date(now);
  if (!practiced.has(localDayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (practiced.has(localDayKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

// Each vault word with how often it was used in sessions recorded after it was added.
export function powerWordUsage(state) {
  return state.powerWords.map((entry) => {
    const laterSessions = state.sessions.filter((session) => session.createdAt >= entry.createdAt);
    const usedIn = laterSessions.filter((session) => findPowerWords(session.transcript, [entry.word]).length > 0);
    const lastUsedAt = usedIn.length === 0 ? null : usedIn.map((session) => session.createdAt).sort().at(-1);
    return { ...entry, uses: usedIn.length, lastUsedAt };
  });
}

// The least-used vault words: what to aim for in today's practice.
export function todaysTargets(state, count) {
  return powerWordUsage(state)
    .sort((a, b) => a.uses - b.uses || a.createdAt.localeCompare(b.createdAt))
    .slice(0, count)
    .map((entry) => entry.word);
}

function average(values) {
  if (values.length === 0) return null;
  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10;
}

export function sortedSessions(sessions) {
  return [...sessions].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function summarize(state, now, days) {
  const since = new Date(now.getTime() - days * DAY_MS).toISOString();
  const recent = sortedSessions(state.sessions).filter((session) => session.createdAt >= since);
  const analyzed = recent.map((session) => ({ session, metrics: analyzeSession(session) }));
  const spoken = analyzed.filter((entry) => entry.metrics.wordCount > 0);
  const byMode = { shadow: 0, bluf: 0, duck: 0 };
  recent.forEach((session) => { byMode[session.mode]++; });
  const shadowScores = analyzed.filter((entry) => entry.metrics.shadow !== null).map((entry) => entry.metrics.shadow.score);
  const selfChecked = recent.filter((session) => session.selfCheck !== null);
  const blufFirstRate = selfChecked.length === 0
    ? null
    : Math.round((selfChecked.filter((session) => session.selfCheck.bottomLineFirst).length / selfChecked.length) * 100);

  return {
    days,
    totalSessionsAllTime: state.sessions.length,
    sessionsInPeriod: recent.length,
    byMode,
    streakDays: streakDays(state.sessions, now),
    avgShadowScore: average(shadowScores),
    avgWpm: average(spoken.map((entry) => entry.metrics.wpm)),
    avgFillersPer100: average(spoken.map((entry) => entry.metrics.fillersPer100)),
    bottomLineFirstRate: blufFirstRate,
    bigWordsUsed: spoken.flatMap((entry) => entry.metrics.bigWords.map((big) => big.phrase)),
    unreviewedSessions: state.sessions.filter((session) => session.feedback.length === 0).length,
    openDrills: state.drills.filter((drill) => drill.doneAt === null).length,
    powerWords: powerWordUsage(state).map((entry) => ({ word: entry.word, uses: entry.uses })),
    // Oldest → newest, for trend charts.
    trend: analyzed.slice().reverse().map((entry) => ({
      date: entry.session.createdAt,
      mode: entry.session.mode,
      wpm: entry.metrics.wpm,
      fillersPer100: entry.metrics.fillersPer100,
      shadowScore: entry.metrics.shadow === null ? null : entry.metrics.shadow.score,
    })),
  };
}
