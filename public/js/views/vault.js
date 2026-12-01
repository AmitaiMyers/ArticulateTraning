// Power-word vault: words you know but rarely use. Practice views light them up when you say them.

import { getState, savePowerWord, deletePowerWord, isDuplicateWord } from '../sync.js';
import { getSettings } from '../settings.js';
import { SUGGESTED_POWER_WORDS } from '../shared/content.js';
import { powerWordUsage } from '../shared/stats.js';
import { speak, synthesisSupported } from '../speech.js';
import { esc, $, toast, newId, formatDate } from '../ui.js';

const SOURCE_LABELS = { user: 'You', claude: '🤖 Claude', suggested: 'Suggested' };

function wordCard(entry) {
  return `
    <li>
      <div class="row spread">
        <strong style="font-size: 1.1rem">💎 ${esc(entry.word)}</strong>
        <span class="row">
          <span class="chip ${entry.uses > 0 ? 'good' : ''}">used ${entry.uses}×</span>
          <span class="chip ${entry.source === 'claude' ? 'claude' : ''}">${SOURCE_LABELS[entry.source]}</span>
        </span>
      </div>
      ${entry.meaning === '' ? '' : `<p class="small muted" style="margin: .25rem 0 0">${esc(entry.meaning)}</p>`}
      ${entry.example === '' ? '' : `<p class="small" style="margin: .25rem 0 0"><em>“${esc(entry.example)}”</em></p>`}
      <div class="row" style="margin-top: .4rem">
        ${entry.example !== '' && synthesisSupported ? `<button class="btn small" type="button" data-speak="${esc(entry.id)}">🔊 Hear it</button>` : ''}
        <button class="btn small ghost" type="button" data-delete="${esc(entry.id)}">Remove</button>
        <span class="muted small">${entry.lastUsedAt === null ? 'Not used yet' : `Last used ${formatDate(entry.lastUsedAt)}`}</span>
      </div>
    </li>`;
}

export function render(root) {
  const state = getState();
  const words = powerWordUsage(state).sort((a, b) => a.uses - b.uses || a.word.localeCompare(b.word));
  const inVault = new Set(state.powerWords.map((entry) => entry.word.toLowerCase()));
  const suggestions = SUGGESTED_POWER_WORDS.filter((entry) => !inVault.has(entry.word.toLowerCase()));

  root.innerHTML = `
    <div class="stack">
      <header>
        <h1>💎 Power-word vault</h1>
        <p class="muted">Important words you know but rarely say. Precise, not fancy — rule 2 still applies.
        Your 3 least-used words become today's targets.</p>
      </header>

      <form class="card stack" autocomplete="off">
        <h2>Add a word</h2>
        <label class="field">Word or phrase<input name="word" required maxlength="60" placeholder="e.g. trade-off"></label>
        <label class="field">Simple meaning<input name="meaning" maxlength="300" placeholder="what you give up to get something else"></label>
        <label class="field">Example sentence<input name="example" maxlength="300" placeholder="The trade-off is speed versus quality."></label>
        <button class="btn primary" type="submit">Add to vault</button>
      </form>

      <section class="card">
        <h2>Your words (${words.length})</h2>
        ${words.length === 0 ? '<p class="empty">No words yet. Add your own or pick a suggestion below.</p>' : `<ul class="list">${words.map(wordCard).join('')}</ul>`}
      </section>

      ${suggestions.length === 0 ? '' : `
      <section class="card">
        <h2>Suggestions</h2>
        <p class="muted small">Tap to add. Ask Claude for words that fit your work, too.</p>
        <div class="row">${suggestions.map((entry) => `<button class="chip power" type="button" data-suggest="${esc(entry.word)}" title="${esc(entry.meaning)}">+ ${esc(entry.word)}</button>`).join('')}</div>
      </section>`}
    </div>`;

  function add(fields, source) {
    const word = { id: newId(), source, createdAt: new Date().toISOString(), ...fields };
    if (isDuplicateWord(word)) {
      toast(`"${word.word}" is already in your vault`, { error: true });
      return;
    }
    savePowerWord(word);
    toast(`Added "${word.word}"`);
    render(root);
  }

  $(root, 'form').addEventListener('submit', (event) => {
    event.preventDefault();
    const form = new FormData(event.target);
    add({
      word: String(form.get('word')).trim(),
      meaning: String(form.get('meaning')).trim(),
      example: String(form.get('example')).trim(),
    }, 'user');
  });
  root.querySelectorAll('[data-suggest]').forEach((button) => {
    button.addEventListener('click', () => {
      const suggestion = SUGGESTED_POWER_WORDS.find((entry) => entry.word === button.dataset.suggest);
      add({ word: suggestion.word, meaning: suggestion.meaning, example: suggestion.example }, 'suggested');
    });
  });
  root.querySelectorAll('[data-delete]').forEach((button) => {
    button.addEventListener('click', () => {
      deletePowerWord(button.dataset.delete);
      render(root);
    });
  });
  root.querySelectorAll('[data-speak]').forEach((button) => {
    button.addEventListener('click', () => {
      const entry = state.powerWords.find((word) => word.id === button.dataset.speak);
      const { lang, voiceURI, rate } = getSettings();
      speak(entry.example, { lang, voiceURI, rate });
    });
  });
  return () => {};
}
