// Home: streak, notes and drills from Claude, the rules, today's power words, quick start.

import { getState, deleteCoachNote } from '../sync.js';
import { RULES, PRACTICE_IDEAS, MODES } from '../shared/content.js';
import { summarize, todaysTargets, sortedSessions } from '../shared/stats.js';
import { esc, formatDate, truncate } from '../ui.js';
import { isIOS, isStandalone } from '../platform.js';

export const live = true;

const MODE_BLURBS = {
  shadow: 'Listen and repeat. Copy rhythm and sounds.',
  bluf: 'Bottom line → shape → explain.',
  duck: 'Explain anything out loud to the duck.',
};

function greeting(now) {
  const hour = now.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function coachNotesHtml(notes) {
  return notes.map((note) => `
    <div class="card claude">
      <div class="card-title">
        <span class="chip claude">🤖 Coach note</span>
        <button class="btn ghost small" type="button" data-dismiss="${esc(note.id)}" aria-label="Dismiss note">✕</button>
      </div>
      <p style="white-space: pre-wrap">${esc(note.text)}</p>
      <p class="muted small">${formatDate(note.createdAt)}</p>
    </div>`).join('');
}

function drillsHtml(drills) {
  if (drills.length === 0) return '';
  const items = drills.map((drill) => `
    <li>
      <a class="item" href="#/${drill.mode}?drill=${encodeURIComponent(drill.id)}">
        <span>${MODES[drill.mode].icon} ${esc(drill.text)}${drill.note === '' ? '' : `<br><span class="muted small">${esc(drill.note)}</span>`}</span>
        <span class="chip ${drill.source === 'claude' ? 'claude' : ''}">${drill.source === 'claude' ? 'Claude' : 'You'}</span>
      </a>
    </li>`).join('');
  return `<section class="card"><h2>📋 Your drills</h2><ul class="list">${items}</ul></section>`;
}

function feedbackHtml(sessions) {
  if (sessions.length === 0) return '';
  const items = sessions.map((session) => `
    <li><a class="item" href="#/session/${encodeURIComponent(session.id)}">
      <span>${MODES[session.mode].icon} ${esc(session.prompt)}<br><span class="muted small">${esc(truncate(session.feedback.at(-1).text, 120))}</span></span>
      <span class="chip claude">${session.feedback.length}</span>
    </a></li>`).join('');
  return `<section class="card"><h2>💬 Latest feedback from Claude</h2><ul class="list">${items}</ul></section>`;
}

function askClaudeHtml(unreviewed) {
  if (unreviewed === 0) return '';
  return `
    <section class="card tinted">
      <h2>🤖 ${unreviewed} session${unreviewed === 1 ? '' : 's'} waiting for review</h2>
      <p class="small">In Claude (connected through MCP), say <strong>"Review my speaking practice"</strong>
      or run the <code>review_my_practice</code> prompt. Feedback appears here.</p>
    </section>`;
}

export function render(root) {
  const state = getState();
  const now = new Date();
  const summary = summarize(state, now, 7);
  const targets = todaysTargets(state, 3);
  const notes = [...state.coachNotes].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3);
  const openDrills = state.drills.filter((drill) => drill.doneAt === null);
  const withFeedback = sortedSessions(state.sessions).filter((session) => session.feedback.length > 0).slice(0, 3);

  root.innerHTML = `
    <div class="stack">
      <section class="hero">
        <div>
          <h1>${greeting(now)} 👋</h1>
          <p class="muted">Know your point. Say it simply. Show the shape.</p>
        </div>
        <div class="streak"><div class="value">🔥 ${summary.streakDays}</div><div class="muted small">day streak</div></div>
      </section>

      ${isIOS && !isStandalone ? `
      <section class="card tinted">
        <h2>📲 Install on your iPhone</h2>
        <p class="small">In Safari, tap <strong>Share</strong> <span aria-hidden="true">⬆️</span>, then <strong>Add to Home Screen</strong>.
        Your practice stays on this phone; it is separate from what you saved in the Safari tab.</p>
      </section>` : ''}
      ${coachNotesHtml(notes)}
      ${drillsHtml(openDrills)}

      <section class="mode-grid">
        ${Object.entries(MODES).map(([key, mode]) => `
          <a class="mode-card" href="#/${key}">
            <span class="icon">${mode.icon}</span><strong>${mode.label}</strong>
            <span class="muted small">${MODE_BLURBS[key]}</span>
          </a>`).join('')}
      </section>

      <section class="card">
        <h2>The 3 rules</h2>
        <ol class="rules">
          ${RULES.map((rule) => `<li><div><strong>${esc(rule.title)}</strong><br><span class="muted small">${esc(rule.body)} ${esc(rule.tip)}</span></div></li>`).join('')}
        </ol>
      </section>

      <section class="card">
        <div class="card-title"><h2>💎 Today's power words</h2><a class="small" href="#/vault">Vault →</a></div>
        ${targets.length === 0
          ? '<p class="muted small">Your vault is empty. Add words you know but rarely use.</p>'
          : `<div class="row">${targets.map((word) => `<span class="chip power">${esc(word)}</span>`).join('')}</div>
             <p class="muted small" style="margin-top: .5rem">Use them in a drill today. They light up when you say them.</p>`}
      </section>

      ${askClaudeHtml(summary.unreviewedSessions)}
      ${feedbackHtml(withFeedback)}

      <section class="card">
        <h2>Practice ideas</h2>
        <ul class="checklist">
          ${PRACTICE_IDEAS.map((idea) => `<li><span class="mark">${idea.icon}</span><span><strong>${esc(idea.title)}.</strong> ${esc(idea.body)}</span></li>`).join('')}
        </ul>
      </section>
    </div>`;

  root.querySelectorAll('[data-dismiss]').forEach((button) => {
    button.addEventListener('click', () => deleteCoachNote(button.dataset.dismiss));
  });
  return () => {};
}
