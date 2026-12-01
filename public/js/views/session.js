// One saved session: what you said, the metrics, your self-check, and Claude's feedback.

import { getState } from '../sync.js';
import { MODES } from '../shared/content.js';
import { analyzeSession } from '../shared/analysis.js';
import {
  esc, toast, formatDate, metricTiles, bigWordsAdvice, fillerAdvice, feedbackCards, checkItem, highlightTranscript,
} from '../ui.js';

export const live = true;

const PART_LABELS = { bottomLine: '1 · Bottom line', shape: '2 · Shape', explanation: '3 · Explain' };
const SELF_CHECK_LABELS = {
  bottomLineFirst: 'First sentence stated the main point',
  shapeGiven: 'Told the listener the shape',
  simpleWords: 'Used simple, clear words',
};

function spokenHtml(session, powerWords) {
  if (session.mode === 'bluf') {
    return Object.entries(PART_LABELS)
      .map(([key, label]) => `<p><strong class="small">${label}</strong><br>${highlightTranscript(session.parts[key], powerWords)}</p>`)
      .join('');
  }
  return `<p>${highlightTranscript(session.transcript, powerWords)}</p>`;
}

function shadowHtml(shadow) {
  const diff = shadow.words.map((entry) => `<span class="${entry.hit ? 'hit' : 'miss'}">${esc(entry.word)}</span>`).join(' ');
  return `
    <div class="row spread">
      <div class="word-diff">${diff}</div>
      <div class="score-ring" style="--pct: ${shadow.score}"><span>${shadow.score}%</span></div>
    </div>`;
}

function selfCheckList(selfCheck) {
  if (selfCheck === null) return '';
  const items = Object.entries(SELF_CHECK_LABELS).map(([key, label]) => checkItem(selfCheck[key], label)).join('');
  return `<section class="card"><h2>Your self-check</h2><ul class="checklist">${items}</ul></section>`;
}

function reviewRequest(session) {
  return `Review my ${MODES[session.mode].label.toLowerCase()} session ${session.id} ("${session.prompt}") and add feedback.`;
}

export function render(root, route) {
  const state = getState();
  const session = state.sessions.find((entry) => entry.id === route.param);
  if (session === undefined) {
    root.innerHTML = '<p class="empty">Session not found. <a href="#/progress">See all sessions</a></p>';
    return () => {};
  }
  const metrics = analyzeSession(session);
  const powerWords = state.powerWords.map((entry) => entry.word);
  const mode = MODES[session.mode];

  root.innerHTML = `
    <div class="stack">
      <header>
        <p class="muted small"><a href="#/progress">← All sessions</a> · ${formatDate(session.createdAt)}</p>
        <h1>${mode.icon} ${esc(mode.label)}</h1>
        <p class="prompt-text" style="font-size: 1.2rem">${esc(session.prompt)}</p>
      </header>

      <section class="card">
        <h2>What you said</h2>
        ${metrics.shadow === null ? '' : shadowHtml(metrics.shadow)}
        ${spokenHtml(session, powerWords)}
        <p class="muted small">
          <mark class="hl-power">power word</mark> <mark class="hl-big">big word</mark> <mark class="hl-filler">filler</mark>
        </p>
      </section>

      ${metricTiles(metrics)}
      <section class="card">${bigWordsAdvice(metrics)}${fillerAdvice(metrics)}</section>
      ${selfCheckList(session.selfCheck)}

      <section class="stack">
        <h2>🤖 Feedback from Claude</h2>
        ${session.feedback.length > 0 ? feedbackCards(session.feedback) : `
          <div class="card tinted">
            <p class="small">No feedback yet. In Claude (connected via MCP), ask:</p>
            <p class="small"><em>“${esc(reviewRequest(session))}”</em></p>
            <button class="btn small" type="button" data-action="copy">📋 Copy request</button>
          </div>`}
      </section>

      <a class="btn primary" href="#/${session.mode}">Practice ${esc(mode.label.toLowerCase())} again</a>
    </div>`;

  const copyButton = root.querySelector('[data-action="copy"]');
  if (copyButton !== null) {
    copyButton.addEventListener('click', async () => {
      await navigator.clipboard.writeText(reviewRequest(session));
      toast('Copied — paste it into Claude');
    });
  }
  return () => {};
}
