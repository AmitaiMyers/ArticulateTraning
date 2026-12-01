// Helpers shared by the three practice views (shadow, bluf, duck).

import { getState } from '../sync.js';
import { todaysTargets } from '../shared/stats.js';
import { esc, newId, toast, checkItem, truncate } from '../ui.js';

export const TARGET_WORD_COUNT = 3;

export function openDrills(mode) {
  return getState().drills.filter((drill) => drill.mode === mode && drill.doneAt === null);
}

// The drill named in the URL (#/shadow?drill=<id>), or null.
export function drillFromRoute(route, mode) {
  const drillId = route.query.get('drill');
  if (drillId === null) return null;
  const drill = getState().drills.find((entry) => entry.id === drillId && entry.mode === mode);
  if (drill === undefined) {
    toast('That drill no longer exists.', { error: true });
    return null;
  }
  return drill;
}

export function targetWords() {
  return todaysTargets(getState(), TARGET_WORD_COUNT);
}

export function buildSession({ mode, prompt, transcript, durationSec, parts, selfCheck, drillId }) {
  return {
    id: newId(),
    mode,
    createdAt: new Date().toISOString(),
    prompt,
    transcript,
    durationSec,
    parts,
    selfCheck,
    drillId,
  };
}

export function drillPicker(drills, activeDrillId, mode) {
  if (drills.length === 0) return '';
  const chips = drills.map((drill) => `
    <a class="chip claude" href="#/${mode}?drill=${encodeURIComponent(drill.id)}"
       ${drill.id === activeDrillId ? 'aria-current="true" style="outline: 2px solid var(--power)"' : ''}>
      ${drill.source === 'claude' ? '🤖' : '📋'} ${esc(truncate(drill.text, 32))}
    </a>`).join('');
  return `<div class="row"><span class="muted small">Drills:</span>${chips}</div>`;
}

export function drillNote(drill) {
  if (drill === null || drill.note === '') return '';
  return `<p class="focus-hint">🤖 ${esc(drill.note)}</p>`;
}

// Honest self-assessment against the three rules (speech recognition can't judge all of it).
const SELF_CHECKS = [
  { key: 'bottomLineFirst', label: 'My first sentence stated my main point' },
  { key: 'shapeGiven', label: 'I told the listener the shape (e.g. "three reasons…")' },
  { key: 'simpleWords', label: 'I used simple, clear words' },
];

export function selfCheckHtml() {
  return `
    <fieldset class="card" style="border: 1px solid var(--line)">
      <legend class="small"><strong>Be honest — did you…</strong></legend>
      ${SELF_CHECKS.map((check) => `
        <label class="switch"><span>${check.label}</span><input type="checkbox" name="${check.key}"></label>`).join('')}
    </fieldset>`;
}

export function readSelfCheck(root) {
  return Object.fromEntries(SELF_CHECKS.map((check) => [
    check.key, root.querySelector(`input[name="${check.key}"]`).checked,
  ]));
}

export function powerWordsUsedHtml(used, targets) {
  if (targets.length === 0) return '';
  const items = targets.map((word) => checkItem(used.includes(word), `Power word <strong>${esc(word)}</strong>${used.includes(word) ? ' used' : ' not used yet'}`));
  return `<ul class="checklist">${items.join('')}</ul>`;
}
