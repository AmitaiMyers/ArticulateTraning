// Point first: answer a question in three spoken steps that follow the rules —
// 1) bottom line, 2) the shape of what's coming, 3) the explanation — then review.

import { saveSession } from '../sync.js';
import { BLUF_PROMPTS } from '../shared/content.js';
import { analyzeSession, blufTranscript, findPowerWords } from '../shared/analysis.js';
import { mountCapture } from '../capture.js';
import {
  esc, $, pickRandom, metricTiles, bigWordsAdvice, fillerAdvice, checkItem, highlightTranscript,
} from '../ui.js';
import {
  openDrills, drillFromRoute, buildSession, drillPicker, drillNote, targetWords,
  selfCheckHtml, readSelfCheck, powerWordsUsedHtml,
} from './common.js';

const THINK_SECONDS = 15;

const STEPS = [
  {
    key: 'bottomLine',
    label: '1 · Bottom line',
    title: 'Say your point in ONE sentence',
    tip: 'Start with "My answer is…", "I recommend…" or "In short…". No warm-up.',
    targetSec: 15,
  },
  {
    key: 'shape',
    label: '2 · Shape',
    title: 'Tell them what is coming',
    tip: '"I\'ll give you two reasons…", "There are three steps…", "First the problem, then the fix."',
    targetSec: 15,
  },
  {
    key: 'explanation',
    label: '3 · Explain',
    title: 'Now follow your shape',
    tip: 'Simple words. Pause instead of "um". Try to use your power words.',
    targetSec: 90,
  },
];

function stepperHtml(activeIndex) {
  const labels = [...STEPS.map((step) => step.label), '4 · Review'];
  return labels.map((label, index) => {
    const state = index < activeIndex ? 'done' : index === activeIndex ? 'active' : '';
    return `<div class="step ${state}">${label}</div>`;
  }).join('');
}

function reviewHtml(question, parts, metrics, targets) {
  const { bluf } = metrics;
  const transcript = blufTranscript(parts);
  const used = findPowerWords(transcript, targets);
  return `
    <section class="card stack">
      <h2>Review</h2>
      <ul class="checklist">
        ${checkItem(bluf.bottomLineOk, `Bottom line in one short sentence (${bluf.bottomLineWords} words${bluf.bottomLineOk ? '' : ' — aim for 3–30'})`)}
        ${checkItem(bluf.signposts.length > 0, bluf.signposts.length > 0
          ? `Shape given (${bluf.signposts.map((word) => `“${esc(word)}”`).join(', ')})`
          : 'No shape words found — try "two reasons…", "first… then…"')}
        ${checkItem(metrics.bigWords.length === 0, 'Simple words only')}
      </ul>
      ${powerWordsUsedHtml(used, targets)}
      ${metricTiles(metrics)}
      ${bigWordsAdvice(metrics)}
      ${fillerAdvice(metrics)}
      <details>
        <summary class="small"><strong>Your full answer</strong></summary>
        <p class="small muted">Q: ${esc(question)}</p>
        ${STEPS.map((step) => `<p class="small"><strong>${step.label}:</strong> ${highlightTranscript(parts[step.key], targets)}</p>`).join('')}
      </details>
      ${selfCheckHtml()}
      <div class="row">
        <button class="btn primary" type="button" data-action="save">💾 Save &amp; see details</button>
        <button class="btn" type="button" data-action="restart">🔁 Start over</button>
      </div>
    </section>`;
}

export function render(root, route) {
  const drill = drillFromRoute(route, 'bluf');
  const drills = openDrills('bluf');
  const targets = targetWords();
  let question = drill === null ? pickRandom(BLUF_PROMPTS, null) : drill.text;
  let stepIndex = 0;
  let parts = { bottomLine: '', shape: '', explanation: '' };
  let durations = [0, 0, 0];
  let capture = null;
  let thinkTimer = 0;

  root.innerHTML = `
    <div class="stack">
      <header>
        <h1>🎯 Point first</h1>
        <p class="muted">Bottom line → shape → explain. Know your point <em>before</em> you speak.</p>
      </header>
      ${drillPicker(drills, drill === null ? null : drill.id, 'bluf')}
      <section class="card prompt-card stack">
        <div class="prompt-text"></div>
        ${drillNote(drill)}
        <div class="row" style="justify-content: center">
          <button class="btn" type="button" data-action="think">🧠 ${THINK_SECONDS}s think time</button>
          ${drill === null ? '<button class="btn" type="button" data-action="new">🔀 New question</button>' : ''}
        </div>
        ${drill === null ? `
        <details class="small">
          <summary>Use my own question</summary>
          <div class="row" style="margin-top: .5rem">
            <input class="inline-input" name="custom" placeholder="e.g. Why should we hire a designer?">
            <button class="btn small" type="button" data-action="custom">Use</button>
          </div>
        </details>` : ''}
      </section>
      <div class="stepper"></div>
      <div class="step-area"></div>
    </div>`;

  const promptEl = $(root, '.prompt-text');
  const stepperEl = $(root, '.stepper');
  const areaEl = $(root, '.step-area');

  function destroyCapture() {
    if (capture !== null) capture.destroy();
    capture = null;
  }

  function showStep() {
    destroyCapture();
    stepperEl.innerHTML = stepperHtml(stepIndex);
    if (stepIndex === STEPS.length) return showReview();
    const step = STEPS[stepIndex];
    areaEl.innerHTML = `
      <section class="card stack">
        <div><h2>${step.title}</h2><p class="muted small">${esc(step.tip)}</p></div>
        <div class="capture-slot"></div>
        <div class="step-done hidden stack">
          <p class="small"><strong>You said:</strong> <span class="said"></span></p>
          <div class="row">
            <button class="btn primary" type="button" data-action="next">Next →</button>
            <button class="btn" type="button" data-action="redo">🔁 Redo this step</button>
          </div>
        </div>
      </section>`;
    capture = mountCapture($(areaEl, '.capture-slot'), {
      powerWords: step.key === 'explanation' ? targets : [],
      targetSec: step.targetSec,
      onLevel: null,
      onStart: () => $(areaEl, '.step-done').classList.add('hidden'),
      onFinish: ({ transcript, durationSec }) => {
        parts = { ...parts, [step.key]: transcript };
        durations = durations.map((value, index) => (index === stepIndex ? durationSec : value));
        $(areaEl, '.said').innerHTML = transcript === '' ? '<em class="muted">(nothing recognized)</em>' : highlightTranscript(transcript, targets);
        $(areaEl, '.step-done').classList.remove('hidden');
      },
    });
    $(areaEl, '[data-action="next"]').addEventListener('click', () => {
      stepIndex++;
      showStep();
    });
    $(areaEl, '[data-action="redo"]').addEventListener('click', showStep);
    return undefined;
  }

  function buildBlufSession(selfCheck) {
    return buildSession({
      mode: 'bluf',
      prompt: question,
      transcript: blufTranscript(parts),
      durationSec: Math.round(durations.reduce((sum, value) => sum + value, 0) * 10) / 10,
      parts,
      selfCheck,
      drillId: drill === null ? null : drill.id,
    });
  }

  function showReview() {
    const draft = buildBlufSession(null);
    areaEl.innerHTML = reviewHtml(question, parts, analyzeSession(draft), targets);
    $(areaEl, '[data-action="save"]').addEventListener('click', () => {
      const session = buildBlufSession(readSelfCheck(areaEl));
      saveSession(session);
      location.hash = `#/session/${encodeURIComponent(session.id)}`;
    });
    $(areaEl, '[data-action="restart"]').addEventListener('click', restart);
  }

  function restart() {
    stepIndex = 0;
    parts = { bottomLine: '', shape: '', explanation: '' };
    durations = [0, 0, 0];
    promptEl.textContent = question;
    showStep();
  }

  function think(button) {
    clearInterval(thinkTimer);
    let remaining = THINK_SECONDS;
    const tick = () => {
      button.textContent = remaining > 0 ? `🧠 Think… ${remaining}s` : '🎙️ Go! Say your bottom line';
      if (remaining === 0) clearInterval(thinkTimer);
      remaining--;
    };
    tick();
    thinkTimer = setInterval(tick, 1000);
  }

  $(root, '[data-action="think"]').addEventListener('click', (event) => think(event.currentTarget));
  if (drill === null) {
    $(root, '[data-action="new"]').addEventListener('click', () => {
      question = pickRandom(BLUF_PROMPTS, question);
      restart();
    });
    $(root, '[data-action="custom"]').addEventListener('click', () => {
      const value = $(root, 'input[name="custom"]').value.trim();
      if (value === '') return;
      question = value;
      restart();
    });
  }

  restart();
  return () => {
    clearInterval(thinkTimer);
    destroyCapture();
  };
}
