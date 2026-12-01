// Small rendering helpers shared by all views.

import { segmentTranscript } from './shared/analysis.js';
import { FILLERS, BIG_WORDS, PACE } from './shared/content.js';

export function esc(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function $(root, selector) {
  const element = root.querySelector(selector);
  if (element === null) throw new Error(`Element not found: ${selector}`);
  return element;
}

let toastTimer = 0;
export function toast(message, { error } = { error: false }) {
  const element = document.getElementById('toast');
  element.textContent = message;
  element.classList.toggle('error', error);
  element.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.classList.remove('show'), error ? 6000 : 2500);
}

export function newId() {
  return crypto.randomUUID();
}

export function pickRandom(list, exclude) {
  const options = list.length > 1 ? list.filter((item) => item !== exclude) : list;
  return options[Math.floor(Math.random() * options.length)];
}

export function formatDate(iso) {
  return new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function formatClock(seconds) {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

// Transcript with power words, big words and fillers highlighted.
export function highlightTranscript(text, powerWords) {
  const segments = segmentTranscript(text, [
    { kind: 'power', phrases: powerWords, inflect: true },
    { kind: 'big', phrases: Object.keys(BIG_WORDS), inflect: true },
    { kind: 'filler', phrases: FILLERS, inflect: false },
  ]);
  return segments
    .map((segment) => (segment.kind === null ? esc(segment.text) : `<mark class="hl-${segment.kind}">${esc(segment.text)}</mark>`))
    .join('');
}

function paceVerdict(metrics) {
  if (metrics.wordCount === 0) return { tone: '', note: 'no speech' };
  if (metrics.wpm === 0) return { tone: '', note: 'too short to measure' };
  if (metrics.wpm < PACE.min) return { tone: 'warn', note: 'a bit slow' };
  if (metrics.wpm > PACE.max) return { tone: 'warn', note: 'slow down' };
  return { tone: 'good', note: 'good pace' };
}

export function metricTiles(metrics) {
  const pace = paceVerdict(metrics);
  const fillerTone = metrics.fillersPer100 <= 2 ? 'good' : 'warn';
  return `
    <div class="tiles">
      <div class="tile ${pace.tone}"><div class="value">${metrics.wpm}</div><div class="label">words/min · ${pace.note}</div></div>
      <div class="tile ${fillerTone}"><div class="value">${metrics.fillerCount}</div><div class="label">fillers (${metrics.fillersPer100}/100 words)</div></div>
      <div class="tile ${metrics.bigWords.length === 0 ? 'good' : 'warn'}"><div class="value">${metrics.bigWords.length}</div><div class="label">big words</div></div>
      <div class="tile"><div class="value">${metrics.wordCount}</div><div class="label">words</div></div>
    </div>`;
}

export function bigWordsAdvice(metrics) {
  if (metrics.bigWords.length === 0) return '<p class="muted small">✅ No big words — nice and simple.</p>';
  const items = metrics.bigWords
    .map((entry) => `<li><span class="chip bad">${esc(entry.phrase)}</span> → <span class="chip good">${esc(entry.simpler)}</span></li>`)
    .join('');
  return `<p class="small"><strong>Try simpler words</strong> (rule 2):</p><ul class="checklist">${items}</ul>`;
}

export function fillerAdvice(metrics) {
  if (metrics.fillerCount === 0) return '';
  const chips = metrics.fillers.map((entry) => `<span class="chip warn">${esc(entry.phrase)} ×${entry.count}</span>`).join(' ');
  return `<p class="small"><strong>Fillers:</strong> ${chips}<br><span class="muted">Replace them with a short pause. Pauses sound confident.</span></p>`;
}

export function checkItem(ok, text) {
  return `<li><span class="mark">${ok ? '✅' : '⚠️'}</span><span>${text}</span></li>`;
}

export function feedbackCards(feedback) {
  return feedback
    .map((entry) => `
      <div class="card claude">
        <div class="card-title"><span class="chip claude">🤖 Claude</span><span class="muted small">${formatDate(entry.createdAt)}</span></div>
        <p style="white-space: pre-wrap">${esc(entry.text)}</p>
      </div>`)
    .join('');
}

// Small inline SVG line chart; values oldest → newest.
export function sparkline(values) {
  if (values.length < 2) return '<p class="muted small">Practice a few more times to see a trend.</p>';
  const width = 300;
  const height = 64;
  const pad = 6;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max === min ? 1 : max - min;
  const points = values.map((value, index) => [
    pad + (index / (values.length - 1)) * (width - 2 * pad),
    height - pad - ((value - min) / span) * (height - 2 * pad),
  ]);
  const line = points.map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = `${line} L${points.at(-1)[0].toFixed(1)},${height} L${points[0][0].toFixed(1)},${height} Z`;
  const [lastX, lastY] = points.at(-1);
  return `<svg class="spark" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="Trend from ${values[0]} to ${values.at(-1)}">
    <path class="area" d="${area}"/><path class="line" d="${line}"/><circle cx="${lastX}" cy="${lastY}" r="3.5"/></svg>`;
}

export function truncate(text, maxLength) {
  return text.length <= maxLength ? text : `${text.slice(0, maxLength).trimEnd()}…`;
}
