// Shadowing: listen to a model sentence, repeat it (or speak along), get a word-by-word match.

import { saveSession } from '../sync.js';
import { getSettings, updateSettings } from '../settings.js';
import { SHADOW_SENTENCES } from '../shared/content.js';
import { analyzeSession } from '../shared/analysis.js';
import { speak, stopSpeaking, synthesisSupported } from '../speech.js';
import { mountCapture } from '../capture.js';
import { micIsExclusive } from '../platform.js';
import { esc, $, pickRandom, metricTiles, fillerAdvice } from '../ui.js';
import { openDrills, drillFromRoute, buildSession, drillPicker, drillNote } from './common.js';

function randomSentence(level, exclude) {
  return pickRandom(SHADOW_SENTENCES.filter((sentence) => sentence.level === level), exclude);
}

function resultHtml(metrics, attempt) {
  const { score, words } = metrics.shadow;
  const diff = words.map((entry) => `<span class="${entry.hit ? 'hit' : 'miss'}">${esc(entry.word)}</span>`).join(' ');
  const verdict = score >= 90 ? 'Excellent! 🎉' : score >= 70 ? 'Good — polish the red words.' : 'Listen again, then try in smaller chunks.';
  const pace = attempt.modelSec === null
    ? ''
    : `<p class="small">⏱ You: <strong>${attempt.durationSec.toFixed(1)}s</strong> · Voice: <strong>${attempt.modelSec.toFixed(1)}s</strong></p>`;
  return `
    <section class="card stack">
      <div class="row spread">
        <div><h2>${verdict}</h2><p class="muted small">Green = matched, red = missed or unclear.</p></div>
        <div class="score-ring" style="--pct: ${score}"><span>${score}%</span></div>
      </div>
      <div class="word-diff">${diff}</div>
      <p class="small muted">You said: “${esc(attempt.transcript)}”</p>
      ${pace}
      ${attempt.audioUrl === null ? '' : `<audio controls src="${esc(attempt.audioUrl)}" style="width: 100%"></audio>`}
      ${metricTiles(metrics)}
      ${fillerAdvice(metrics)}
      <div class="row">
        <button class="btn primary" type="button" data-action="again">🔁 Try again</button>
        <button class="btn" type="button" data-action="next">Next sentence →</button>
      </div>
    </section>`;
}

export function render(root, route) {
  const settings = getSettings();
  const drill = drillFromRoute(route, 'shadow');
  const drills = openDrills('shadow');
  let current = drill === null
    ? randomSentence(settings.shadowLevel, null)
    : { id: drill.id, text: drill.text, focus: '' };
  let modelSec = null;
  let hidden = settings.hideText;

  root.innerHTML = `
    <div class="stack">
      <header>
        <h1>🎧 Shadowing</h1>
        <p class="muted">Listen 2–3 times, then repeat with the same rhythm, stress and speed.</p>
      </header>
      ${drillPicker(drills, drill === null ? null : drill.id, 'shadow')}
      <div class="row level-chips">
        <span class="muted small">Level:</span>
        ${[1, 2, 3].map((level) => `<button class="chip" type="button" data-level="${level}" aria-pressed="${drill === null && settings.shadowLevel === level}">${['Easy', 'Work talk', 'Long'][level - 1]}</button>`).join('')}
      </div>

      <section class="card prompt-card stack">
        <div class="prompt-text"></div>
        <p class="focus-hint"></p>
        ${drillNote(drill)}
        <div class="row" style="justify-content: center">
          <button class="btn primary" type="button" data-action="listen" ${synthesisSupported ? '' : 'disabled'}>▶ Listen</button>
          <button class="btn" type="button" data-action="slow" ${synthesisSupported ? '' : 'disabled'}>🐢 Slow</button>
          <button class="btn" type="button" data-action="toggle-text"></button>
          ${drill === null ? '<button class="btn" type="button" data-action="next">🔀 New</button>' : ''}
        </div>
        <label class="field small">Voice speed: <span class="rate-value">${settings.rate.toFixed(2)}×</span>
          <input type="range" min="0.5" max="1.3" step="0.05" value="${settings.rate}" name="rate">
        </label>
        ${micIsExclusive ? '<p class="muted small">On iPhone, listen first, then tap 🎙️ and repeat. (iOS can\'t play the voice while it listens to you.)</p>' : `
        <label class="switch small"><span>Shadow along — speak <em>with</em> the voice (use headphones)</span>
          <input type="checkbox" name="along" ${settings.shadowAlong ? 'checked' : ''}></label>`}
      </section>

      <section class="card capture-slot"></section>
      <div class="result"></div>
    </div>`;

  const promptEl = $(root, '.prompt-text');
  const focusEl = $(root, '.focus-hint');
  const toggleButton = $(root, '[data-action="toggle-text"]');
  const resultEl = $(root, '.result');

  function showSentence() {
    promptEl.textContent = current.text;
    promptEl.classList.toggle('blurred', hidden);
    toggleButton.textContent = hidden ? '👁 Show text' : '🙈 Hide text';
    focusEl.textContent = current.focus === '' ? '' : `💡 ${current.focus}`;
    resultEl.innerHTML = '';
    modelSec = null;
  }

  async function playModel(rate) {
    const { lang, voiceURI } = getSettings();
    const result = await speak(current.text, { lang, voiceURI, rate });
    if (result.completed && rate === getSettings().rate) modelSec = result.durationSec;
  }

  function nextSentence() {
    if (drill !== null) {
      location.hash = '#/shadow';
      return;
    }
    current = randomSentence(getSettings().shadowLevel, current);
    showSentence();
  }

  const capture = mountCapture($(root, '.capture-slot'), {
    powerWords: [],
    targetSec: null,
    onLevel: null,
    onStart: () => {
      resultEl.innerHTML = '';
      if (!micIsExclusive && getSettings().shadowAlong) playModel(getSettings().rate);
    },
    onFinish: (attempt) => {
      stopSpeaking();
      const session = buildSession({
        mode: 'shadow',
        prompt: current.text,
        transcript: attempt.transcript,
        durationSec: attempt.durationSec,
        parts: null,
        selfCheck: null,
        drillId: drill === null ? null : drill.id,
      });
      saveSession(session);
      resultEl.innerHTML = resultHtml(analyzeSession(session), { ...attempt, modelSec });
      $(resultEl, '[data-action="again"]').addEventListener('click', () => {
        resultEl.innerHTML = '';
        root.querySelector('.capture-slot').scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
      $(resultEl, '[data-action="next"]').addEventListener('click', nextSentence);
      resultEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
  });

  $(root, '[data-action="listen"]').addEventListener('click', () => playModel(getSettings().rate));
  $(root, '[data-action="slow"]').addEventListener('click', () => playModel(0.65));
  toggleButton.addEventListener('click', () => {
    hidden = !hidden;
    updateSettings({ hideText: hidden });
    showSentence();
  });
  if (drill === null) $(root, '[data-action="next"]').addEventListener('click', nextSentence);
  root.querySelectorAll('[data-level]').forEach((chip) => {
    chip.addEventListener('click', () => {
      updateSettings({ shadowLevel: Number(chip.dataset.level) });
      if (drill !== null) {
        location.hash = '#/shadow';
        return;
      }
      root.querySelectorAll('[data-level]').forEach((other) => other.setAttribute('aria-pressed', String(other === chip)));
      nextSentence();
    });
  });
  $(root, 'input[name="rate"]').addEventListener('input', (event) => {
    const rate = Number(event.target.value);
    updateSettings({ rate });
    $(root, '.rate-value').textContent = `${rate.toFixed(2)}×`;
    modelSec = null;
  });
  if (!micIsExclusive) {
    $(root, 'input[name="along"]').addEventListener('change', (event) => updateSettings({ shadowAlong: event.target.checked }));
  }

  showSentence();
  return () => {
    stopSpeaking();
    capture.destroy();
  };
}
