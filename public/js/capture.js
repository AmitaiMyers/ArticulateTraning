// The "speak now" component used by every practice mode:
// mic button + timer + live transcript (with power words / fillers highlighted)
// + optional voice recording. Falls back to typing when speech recognition is unavailable.

import { getSettings } from './settings.js';
import {
  recognitionSupported, recordingSupported, createRecognizer, createRecorder,
  openMicrophone, closeMicrophone, meterLevel,
} from './speech.js';
import { findPowerWords } from './shared/analysis.js';
import { esc, $, toast, formatClock, highlightTranscript } from './ui.js';

const NO_LEVEL = null;

// options:
//   powerWords: string[]      words to light up when you say them
//   targetSec: number | null  soft time goal; the timer turns red past it
//   onLevel: fn(0..1) | null  live microphone loudness (the duck uses it)
//   onStart: fn()             called when recording starts
//   onFinish: fn({ transcript, durationSec, audioUrl })
export function mountCapture(container, { powerWords, targetSec, onLevel, onStart, onFinish }) {
  container.innerHTML = `
    <div class="capture">
      <div class="row center power-chips">${powerWords.map((word) => `<span class="chip power" data-word="${esc(word)}">💎 ${esc(word)}</span>`).join('')}</div>
      <button class="mic-btn" type="button" aria-label="Start speaking">🎙️</button>
      <div class="timer"><span class="clock">0:00</span>${targetSec === null ? '' : ` <span class="muted small">/ aim ${formatClock(targetSec)}</span>`}</div>
      <div class="live-transcript" aria-live="polite"><span class="muted">Tap the mic and speak…</span></div>
      <div class="typed hidden stack" style="width: 100%">
        <label class="field">Speech recognition isn't available in this browser. Type what you said:
          <textarea rows="4"></textarea>
        </label>
        <button class="btn primary typed-done" type="button">Done</button>
      </div>
    </div>`;

  const micButton = $(container, '.mic-btn');
  const timerEl = $(container, '.timer');
  const clockEl = $(container, '.clock');
  const liveEl = $(container, '.live-transcript');
  const typedEl = $(container, '.typed');

  let recording = false;
  let destroyed = false;
  let starting = null;
  let startedAt = 0;
  let timer = 0;
  let recognizer = null;
  let recorder = null;
  let stream = null;
  let stopMeter = null;

  function renderLive(finalText, interimText) {
    const highlighted = highlightTranscript(finalText, powerWords);
    liveEl.innerHTML = `${highlighted} <span class="interim">${esc(interimText)}</span>`;
    const used = new Set(findPowerWords(`${finalText} ${interimText}`, powerWords));
    container.querySelectorAll('.power-chips .chip').forEach((chip) => {
      chip.classList.toggle('lit', used.has(chip.dataset.word));
    });
  }

  function updateTimer() {
    const elapsed = (performance.now() - startedAt) / 1000;
    clockEl.textContent = formatClock(elapsed);
    timerEl.classList.toggle('over', targetSec !== null && elapsed > targetSec);
  }

  function setRecordingUi(isRecording) {
    micButton.classList.toggle('recording', isRecording);
    micButton.textContent = isRecording ? '⏹' : '🎙️';
    micButton.setAttribute('aria-label', isRecording ? 'Stop' : 'Start speaking');
  }

  function releaseMicrophone() {
    if (stopMeter !== null) stopMeter();
    if (stream !== null) closeMicrophone(stream);
    stopMeter = null;
    stream = null;
  }

  async function begin() {
    const settings = getSettings();
    const wantsLevel = onLevel !== NO_LEVEL;
    if (recordingSupported && (settings.recordAudio || wantsLevel)) {
      stream = await openMicrophone();
      // The user may have left the view while the permission prompt was open.
      if (destroyed) return releaseMicrophone();
      if (settings.recordAudio) recorder = createRecorder(stream);
      if (wantsLevel) stopMeter = meterLevel(stream, onLevel);
    }
    if (recognitionSupported) {
      recognizer = createRecognizer({
        lang: settings.lang,
        onUpdate: renderLive,
        onError: (message) => {
          toast(message, { error: true });
          controller.stop();
        },
      });
      recognizer.start();
    }
    return undefined;
  }

  function finish(transcript, durationSec, audioUrl) {
    onFinish({ transcript: transcript.trim(), durationSec: Math.round(durationSec * 10) / 10, audioUrl });
  }

  const controller = {
    isRecording: () => recording,

    async start() {
      if (recording) return;
      recording = true;
      typedEl.classList.add('hidden');
      liveEl.innerHTML = '<span class="muted">Listening…</span>';
      renderLive('', '');
      setRecordingUi(true);
      startedAt = performance.now();
      timer = setInterval(updateTimer, 250);
      onStart();
      starting = begin();
      await starting;
    },

    async stop() {
      if (!recording) return;
      recording = false;
      await starting;
      clearInterval(timer);
      setRecordingUi(false);
      const durationSec = (performance.now() - startedAt) / 1000;
      const [transcript, audioUrl] = await Promise.all([
        recognizer === null ? null : recognizer.stop(),
        recorder === null ? null : recorder.stop(),
      ]);
      recognizer = null;
      recorder = null;
      releaseMicrophone();
      if (transcript !== null) return finish(transcript, durationSec, audioUrl);
      // No speech recognition: ask the user to type what they said.
      typedEl.classList.remove('hidden');
      const textarea = $(typedEl, 'textarea');
      textarea.focus();
      $(typedEl, '.typed-done').onclick = () => {
        typedEl.classList.add('hidden');
        liveEl.textContent = textarea.value;
        finish(textarea.value, durationSec, audioUrl);
      };
      return undefined;
    },

    // Called when leaving the view: stop everything without reporting a result.
    destroy() {
      destroyed = true;
      recording = false;
      clearInterval(timer);
      if (recognizer !== null) recognizer.abort();
      if (recorder !== null) recorder.stop();
      releaseMicrophone();
    },
  };

  micButton.addEventListener('click', () => (recording ? controller.stop() : controller.start()));
  return controller;
}
