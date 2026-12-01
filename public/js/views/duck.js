// Rubber duck: explain a topic out loud to a duck that listens, bobs and asks questions.

import { saveSession } from '../sync.js';
import { getSettings } from '../settings.js';
import { DUCK_TOPICS, DUCK_QUESTIONS } from '../shared/content.js';
import { analyzeSession, findPowerWords } from '../shared/analysis.js';
import { mountCapture } from '../capture.js';
import { quack } from '../speech.js';
import { micIsExclusive } from '../platform.js';
import {
  esc, $, pickRandom, metricTiles, bigWordsAdvice, fillerAdvice, highlightTranscript,
} from '../ui.js';
import {
  openDrills, drillFromRoute, buildSession, drillPicker, drillNote, targetWords,
  selfCheckHtml, readSelfCheck, powerWordsUsedHtml,
} from './common.js';

const QUESTION_EVERY_MS = 25000;
const BUBBLE_MS = 5000;

const DUCK_SVG = `
  <svg class="duck" viewBox="0 0 200 200" aria-hidden="true">
    <ellipse class="water" cx="100" cy="176" rx="92" ry="14"/>
    <path class="body" d="M28 128c0-30 26-46 62-46h36c30 0 52 14 52 42 0 30-30 48-76 48S28 158 28 128z"/>
    <path class="body" d="M28 128c-8-16-6-30 2-38 8 10 14 22 18 34z"/>
    <circle class="body" cx="128" cy="70" r="36"/>
    <path class="beak" d="M158 70c14-4 28 0 34 8-6 8-22 12-36 8z"/>
    <circle class="eye" cx="138" cy="60" r="6"/>
    <circle cx="140" cy="58" r="2" fill="#fff"/>
    <path d="M74 118c14 18 40 22 58 10" fill="none" stroke="rgb(0 0 0 / 18%)" stroke-width="6" stroke-linecap="round"/>
  </svg>`;

function reviewHtml(metrics, transcript, targets) {
  const used = findPowerWords(transcript, targets);
  return `
    <section class="card stack">
      <h2>🦆 The duck heard you</h2>
      <p class="small">${transcript === '' ? '<em class="muted">(nothing recognized)</em>' : highlightTranscript(transcript, targets)}</p>
      ${metricTiles(metrics)}
      ${powerWordsUsedHtml(used, targets)}
      ${bigWordsAdvice(metrics)}
      ${fillerAdvice(metrics)}
      ${selfCheckHtml()}
      <div class="row">
        <button class="btn primary" type="button" data-action="save">💾 Save &amp; see details</button>
        <button class="btn" type="button" data-action="discard">Discard</button>
      </div>
    </section>`;
}

export function render(root, route) {
  const drill = drillFromRoute(route, 'duck');
  const drills = openDrills('duck');
  const targets = targetWords();
  let topic = drill === null ? pickRandom(DUCK_TOPICS, null) : drill.text;
  let questionTimer = 0;
  let bubbleTimer = 0;

  root.innerHTML = `
    <div class="stack">
      <header>
        <h1>🦆 Rubber duck</h1>
        <p class="muted">Explain it out loud. If the duck would get lost, a person would too.</p>
      </header>
      ${drillPicker(drills, drill === null ? null : drill.id, 'duck')}
      <section class="card prompt-card stack">
        <p class="muted small">Explain to the duck:</p>
        <div class="prompt-text"></div>
        ${drillNote(drill)}
        ${drill === null ? `
        <div class="row" style="justify-content: center">
          <button class="btn" type="button" data-action="new">🔀 New topic</button>
        </div>
        <details class="small">
          <summary>Use my own topic</summary>
          <div class="row" style="margin-top: .5rem">
            <input class="inline-input" name="custom" placeholder="e.g. How our deploy process works">
            <button class="btn small" type="button" data-action="custom">Use</button>
          </div>
        </details>` : ''}
      </section>
      <div class="duck-stage idle">
        <div class="bubble" role="status"></div>
        ${DUCK_SVG}
      </div>
      <section class="card capture-slot"></section>
      <div class="result"></div>
    </div>`;

  const promptEl = $(root, '.prompt-text');
  const stageEl = $(root, '.duck-stage');
  const duckEl = $(root, '.duck');
  const bubbleEl = $(root, '.bubble');
  const resultEl = $(root, '.result');

  function say(text) {
    bubbleEl.textContent = text;
    bubbleEl.classList.add('show');
    const listening = capture !== null && capture.isRecording();
    if (getSettings().duckSound && !(micIsExclusive && listening)) quack();
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => bubbleEl.classList.remove('show'), BUBBLE_MS);
  }

  function stopDuck() {
    clearInterval(questionTimer);
    stageEl.classList.add('idle');
    duckEl.style.transform = '';
  }

  function showTopic() {
    promptEl.textContent = topic;
    resultEl.innerHTML = '';
  }

  let capture = null;
  capture = mountCapture($(root, '.capture-slot'), {
    powerWords: targets,
    targetSec: null,
    // The duck leans in and bobs with your voice.
    onLevel: (level) => {
      duckEl.style.transform = `translateY(${-level * 10}px) rotate(${-level * 6}deg) scale(${1 + level * 0.05})`;
    },
    onStart: () => {
      resultEl.innerHTML = '';
      stageEl.classList.remove('idle');
      say("I'm listening! Start with your main point.");
      if (getSettings().duckQuestions) {
        questionTimer = setInterval(() => say(pickRandom(DUCK_QUESTIONS, bubbleEl.textContent)), QUESTION_EVERY_MS);
      }
    },
    onFinish: ({ transcript, durationSec }) => {
      stopDuck();
      say('Quack! Thanks. Let\'s see how that went.');
      const draft = { mode: 'duck', prompt: topic, transcript, durationSec, parts: null, drillId: drill === null ? null : drill.id };
      resultEl.innerHTML = reviewHtml(analyzeSession(draft), transcript, targets);
      $(resultEl, '[data-action="save"]').addEventListener('click', () => {
        const session = buildSession({ ...draft, selfCheck: readSelfCheck(resultEl) });
        saveSession(session);
        location.hash = `#/session/${encodeURIComponent(session.id)}`;
      });
      $(resultEl, '[data-action="discard"]').addEventListener('click', () => { resultEl.innerHTML = ''; });
      resultEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
  });

  if (drill === null) {
    $(root, '[data-action="new"]').addEventListener('click', () => {
      topic = pickRandom(DUCK_TOPICS, topic);
      showTopic();
    });
    $(root, '[data-action="custom"]').addEventListener('click', () => {
      const value = $(root, 'input[name="custom"]').value.trim();
      if (value === '') return;
      topic = value;
      showTopic();
    });
  }

  showTopic();
  return () => {
    stopDuck();
    clearTimeout(bubbleTimer);
    capture.destroy();
  };
}
