// Progress: stats, trends and the full session history.

import { getState } from '../sync.js';
import { MODES, PACE } from '../shared/content.js';
import { summarize, sortedSessions } from '../shared/stats.js';
import { analyzeSession } from '../shared/analysis.js';
import { esc, formatDate, sparkline, truncate } from '../ui.js';

export const live = true;

const PERIODS = [7, 30, 90];
let periodDays = 30;

function tile(value, label, tone) {
  return `<div class="tile ${tone}"><div class="value">${value === null ? '–' : value}</div><div class="label">${label}</div></div>`;
}

function trendCard(title, hint, values) {
  return `<div class="card"><h3>${title}</h3><p class="muted small">${hint}</p>${sparkline(values)}</div>`;
}

function sessionRow(session) {
  const metrics = analyzeSession(session);
  const detail = metrics.shadow === null ? `${metrics.wpm} wpm · ${metrics.fillerCount} fillers` : `${metrics.shadow.score}% match`;
  return `
    <li><a class="item" href="#/session/${encodeURIComponent(session.id)}">
      <span>${MODES[session.mode].icon} ${esc(truncate(session.prompt, 70))}<br>
        <span class="muted small">${formatDate(session.createdAt)} · ${detail}</span></span>
      ${session.feedback.length > 0 ? `<span class="chip claude">🤖 ${session.feedback.length}</span>` : ''}
    </a></li>`;
}

export function render(root) {
  const state = getState();
  const summary = summarize(state, new Date(), periodDays);
  const spoken = summary.trend.filter((point) => point.wpm > 0);
  const paceTone = summary.avgWpm !== null && summary.avgWpm >= PACE.min && summary.avgWpm <= PACE.max ? 'good' : '';
  const sessions = sortedSessions(state.sessions);

  root.innerHTML = `
    <div class="stack">
      <header class="row spread">
        <h1>📈 Progress</h1>
        <div class="row">${PERIODS.map((days) => `<button class="chip" type="button" data-days="${days}" aria-pressed="${days === periodDays}">${days}d</button>`).join('')}</div>
      </header>

      <div class="tiles">
        ${tile(`🔥 ${summary.streakDays}`, 'day streak', '')}
        ${tile(summary.sessionsInPeriod, `sessions in ${periodDays} days`, '')}
        ${tile(summary.avgShadowScore === null ? null : `${summary.avgShadowScore}%`, 'avg shadowing match', '')}
        ${tile(summary.avgWpm, `avg words/min (aim ${PACE.min}–${PACE.max})`, paceTone)}
        ${tile(summary.avgFillersPer100, 'fillers per 100 words', summary.avgFillersPer100 !== null && summary.avgFillersPer100 <= 2 ? 'good' : '')}
        ${tile(summary.bottomLineFirstRate === null ? null : `${summary.bottomLineFirstRate}%`, 'said bottom line first', '')}
      </div>

      <p class="muted small">${Object.entries(summary.byMode).map(([mode, count]) => `${MODES[mode].icon} ${MODES[mode].label}: ${count}`).join(' · ')}</p>

      ${trendCard('Shadowing match', 'Higher is better.', summary.trend.filter((point) => point.shadowScore !== null).map((point) => point.shadowScore))}
      ${trendCard('Fillers per 100 words', 'Lower is better. Pause instead.', spoken.map((point) => point.fillersPer100))}
      ${trendCard('Pace (words/min)', `Aim for ${PACE.min}–${PACE.max}.`, spoken.map((point) => point.wpm))}

      <section class="card">
        <h2>All sessions (${sessions.length})</h2>
        ${sessions.length === 0 ? '<p class="empty">No sessions yet. Pick a mode below and start talking!</p>' : `<ul class="list">${sessions.map(sessionRow).join('')}</ul>`}
      </section>
    </div>`;

  root.querySelectorAll('[data-days]').forEach((button) => {
    button.addEventListener('click', () => {
      periodDays = Number(button.dataset.days);
      render(root);
    });
  });
  return () => {};
}
