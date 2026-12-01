// Settings: voice & accent, recording, sync server, Claude connection, data export.

import { getState, getSyncStatus, subscribe, sync, discardFirstPending } from '../sync.js';
import { SAME_ORIGIN_API } from '../config.js';
import { normalizeSyncUrl } from '../shared/sync-url.js';
import { getSettings, updateSettings, ACCENTS } from '../settings.js';
import {
  loadVoices, englishVoices, speak, synthesisSupported, recognitionSupported, recordingSupported,
} from '../speech.js';
import { esc, $, toast } from '../ui.js';
import { isIOS, micIsExclusive } from '../platform.js';

const VOICE_TEST = 'Hi! My main point is simple: practice a little every day.';

function supportRow(supported, label, fallback) {
  return `<li><span class="mark">${supported ? '✅' : '⚠️'}</span><span>${label}${supported ? '' : ` — ${fallback}`}</span></li>`;
}

function toggle(name, label, checked) {
  return `<label class="switch"><span>${label}</span><input type="checkbox" name="${name}" ${checked ? 'checked' : ''}></label>`;
}

export function render(root) {
  const settings = getSettings();

  root.innerHTML = `
    <div class="stack">
      <h1>⚙️ Settings</h1>

      <section class="card stack">
        <h2>Voice &amp; accent</h2>
        <label class="field">Accent (voice + speech recognition)
          <select name="lang">${Object.entries(ACCENTS).map(([code, name]) => `<option value="${code}" ${code === settings.lang ? 'selected' : ''}>${name} (${code})</option>`).join('')}</select>
        </label>
        <label class="field">Voice
          <select name="voice" ${synthesisSupported ? '' : 'disabled'}><option value="">Loading voices…</option></select>
        </label>
        <label class="field">Speed: <span class="rate-value">${settings.rate.toFixed(2)}×</span>
          <input type="range" name="rate" min="0.5" max="1.3" step="0.05" value="${settings.rate}">
        </label>
        <button class="btn" type="button" data-action="test-voice" ${synthesisSupported ? '' : 'disabled'}>🔊 Test voice</button>
      </section>

      <section class="card">
        <h2>Practice</h2>
        <label class="field">How to capture your words
          <select name="inputMethod">
            <option value="auto" ${settings.inputMethod === 'auto' ? 'selected' : ''}>Speech recognition (switches to dictation if blocked)</option>
            <option value="dictation" ${settings.inputMethod === 'dictation' ? 'selected' : ''}>Keyboard dictation (🎙 on the keyboard, or type)</option>
          </select>
        </label>
        ${isIOS ? '<p class="muted small">iPhone: Safari speech recognition is often blocked in Home Screen apps. Keyboard dictation always works. Turn it on in iOS Settings → General → Keyboard → Enable Dictation.</p>' : ''}
        ${micIsExclusive
          ? '<p class="muted small">🎙 Voice recording for playback isn\'t available on iPhone: iOS lets only one thing use the microphone at a time.</p>'
          : toggle('recordAudio', 'Record my voice for playback (kept on this device only, never uploaded)', settings.recordAudio)}
        ${toggle('duckQuestions', 'Duck asks questions while I talk', settings.duckQuestions)}
        ${toggle('duckSound', 'Duck quacks', settings.duckSound)}
      </section>

      <section class="card stack">
        <h2>Sync &amp; Claude</h2>
        <p class="sync-status small"></p>
        <div class="row">
          <button class="btn" type="button" data-action="sync">🔄 Sync now</button>
          <button class="btn ghost hidden" type="button" data-action="discard">Discard the failed change</button>
        </div>
        <label class="field">Sync server URL ${SAME_ORIGIN_API ? '(leave empty: this server)' : '(your computer running <code>npm start</code>)'}
          <input type="url" name="syncUrl" value="${esc(settings.syncUrl)}" autocomplete="off"
            placeholder="${SAME_ORIGIN_API ? 'empty = same server' : 'http://localhost:5173 or https://…'}">
        </label>
        ${SAME_ORIGIN_API ? '' : `<p class="muted small">This copy of the app is hosted online. Your practice is saved on this device.
          To let Claude see it, run the sync server on your computer and enter its address:
          <code>http://localhost:5173</code> on the same computer (Chrome/Edge), or an https tunnel URL from your phone.</p>`}
        <label class="field">Sync token (only if the server sets ARTICULATE_TOKEN)
          <input type="password" name="token" value="${esc(settings.syncToken)}" autocomplete="off">
        </label>
        <details class="small">
          <summary><strong>How Claude connects</strong></summary>
          <p>Your sessions are saved to <code>data/store.json</code> by the sync server. The
          <code>articulate-training</code> MCP server reads and writes the same file, so Claude can review your
          practice and send drills, power words and notes back here.</p>
          <p>In Claude Code, open this project folder; <code>.mcp.json</code> connects it automatically. Then say
          <em>"Review my speaking practice"</em>. See the README for Claude Desktop.</p>
        </details>
      </section>

      <section class="card">
        <h2>This browser</h2>
        <ul class="checklist small">
          ${supportRow(recognitionSupported, 'Speech recognition', 'you can type what you said instead (Chrome, Edge or Safari work best)')}
          ${supportRow(synthesisSupported, 'Text-to-speech voice', 'shadowing audio is unavailable')}
          ${supportRow(recordingSupported, 'Voice recording', 'playback of your voice is unavailable')}
        </ul>
      </section>

      <section class="card stack">
        <h2>Your data</h2>
        <button class="btn" type="button" data-action="export">⬇️ Export all data (JSON)</button>
      </section>
    </div>`;

  const statusEl = $(root, '.sync-status');
  const discardButton = $(root, '[data-action="discard"]');
  function renderStatus() {
    const status = getSyncStatus();
    statusEl.textContent = `${status.message}. ${status.pending} change(s) waiting to sync.`;
    discardButton.classList.toggle('hidden', !(status.kind === 'error' && status.pending > 0));
  }

  async function fillVoices() {
    const select = $(root, 'select[name="voice"]');
    const { lang, voiceURI } = getSettings();
    const voices = englishVoices(await loadVoices());
    const forAccent = voices.filter((voice) => voice.lang.replace('_', '-') === lang);
    const shown = forAccent.length > 0 ? forAccent : voices;
    select.innerHTML = `<option value="">Automatic (best for accent)</option>${shown
      .map((voice) => `<option value="${esc(voice.voiceURI)}" ${voice.voiceURI === voiceURI ? 'selected' : ''}>${esc(voice.name)} (${esc(voice.lang)})</option>`)
      .join('')}`;
  }

  $(root, 'select[name="lang"]').addEventListener('change', (event) => {
    updateSettings({ lang: event.target.value, voiceURI: '' });
    fillVoices();
  });
  $(root, 'select[name="voice"]').addEventListener('change', (event) => updateSettings({ voiceURI: event.target.value }));
  $(root, 'input[name="rate"]').addEventListener('input', (event) => {
    const rate = Number(event.target.value);
    updateSettings({ rate });
    $(root, '.rate-value').textContent = `${rate.toFixed(2)}×`;
  });
  $(root, '[data-action="test-voice"]').addEventListener('click', () => {
    const { lang, voiceURI, rate } = getSettings();
    speak(VOICE_TEST, { lang, voiceURI, rate });
  });
  $(root, 'select[name="inputMethod"]').addEventListener('change', (event) => updateSettings({ inputMethod: event.target.value }));
  [...(micIsExclusive ? [] : ['recordAudio']), 'duckQuestions', 'duckSound'].forEach((name) => {
    $(root, `input[name="${name}"]`).addEventListener('change', (event) => updateSettings({ [name]: event.target.checked }));
  });
  $(root, 'input[name="syncUrl"]').addEventListener('change', (event) => {
    const result = normalizeSyncUrl(event.target.value);
    if ('error' in result) {
      toast(result.error, { error: true });
      return;
    }
    event.target.value = result.url;
    updateSettings({ syncUrl: result.url });
    sync();
  });
  $(root, 'input[name="token"]').addEventListener('change', (event) => {
    updateSettings({ syncToken: event.target.value.trim() });
    sync();
  });
  $(root, '[data-action="sync"]').addEventListener('click', () => sync());
  discardButton.addEventListener('click', () => {
    discardFirstPending();
    toast('Discarded. Syncing the rest…');
    sync();
  });
  $(root, '[data-action="export"]').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(getState(), null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `articulate-training-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
  });

  renderStatus();
  if (synthesisSupported) fillVoices();
  return subscribe(renderStatus);
}
