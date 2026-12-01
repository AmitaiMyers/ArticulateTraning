// The "speak now" component used by every practice mode:
// mic button + timer + your words (with power words / fillers highlighted).
//
// Two ways to capture your words:
//   'speech'    — browser speech recognition, live transcript.
//   'dictation' — a text box; on iPhone, tap the 🎙 on the keyboard and speak (or type).
// Dictation is used when chosen in Settings, when the browser has no speech recognition,
// or when iOS blocks recognition (common in Home Screen apps) — then it is remembered.
//
// Extra microphone uses (voice recording, loudness meter) only run where the mic can be
// shared; on iOS they would break recognition (see platform.js).

import { getSettings, updateSettings } from './settings.js';
import {
  recognitionSupported, recordingSupported, createRecognizer, createRecorder,
  openMicrophone, closeMicrophone, meterLevel, unlockAudio,
} from './speech.js';
import { micIsExclusive } from './platform.js';
import { findPowerWords } from './shared/analysis.js';
import { esc, $, toast, formatClock, highlightTranscript } from './ui.js';

const PULSE_MS = 180;

function chooseMethod() {
  if (!recognitionSupported || getSettings().inputMethod === 'dictation') return 'dictation';
  return 'speech';
}

// options:
//   powerWords: string[]      words to light up when you say them
//   targetSec: number | null  soft time goal; the timer turns red past it
//   onLevel: fn(0..1) | null  live voice activity (the duck uses it)
//   onStart: fn()             called when capturing starts
//   onFinish: fn({ transcript, durationSec, audioUrl })
export function mountCapture(container, { powerWords, targetSec, onLevel, onStart, onFinish }) {
  container.innerHTML = `
    <div class="capture">
      <div class="row center power-chips">${powerWords.map((word) => `<span class="chip power" data-word="${esc(word)}">💎 ${esc(word)}</span>`).join('')}</div>
      <button class="mic-btn" type="button" aria-label="Start speaking">🎙️</button>
      <div class="timer"><span class="clock">0:00</span>${targetSec === null ? '' : ` <span class="muted small">/ aim ${formatClock(targetSec)}</span>`}</div>
      <div class="live-transcript" aria-live="polite"><span class="muted">Tap the mic and speak…</span></div>
      <button class="btn ghost small switch-dictation hidden" type="button">Not hearing you? Use keyboard dictation ⌨️</button>
      <div class="dictation hidden stack">
        <p class="small muted">Tap the box, then the <strong>🎙</strong> on your keyboard, and speak. You can also type.</p>
        <textarea rows="5" aria-label="What you said"></textarea>
        <button class="btn primary dictation-done" type="button">✓ Done</button>
      </div>
    </div>`;

  const micButton = $(container, '.mic-btn');
  const timerEl = $(container, '.timer');
  const clockEl = $(container, '.clock');
  const liveEl = $(container, '.live-transcript');
  const switchButton = $(container, '.switch-dictation');
  const dictationEl = $(container, '.dictation');
  const textarea = $(dictationEl, 'textarea');

  let method = chooseMethod();
  let recording = false;
  let destroyed = false;
  let startedAt = 0;
  let timer = 0;
  let pulseTimer = 0;
  let recognizer = null;
  let recorder = null;
  let stream = null;
  let stopMeter = null;
  let micReady = Promise.resolve();

  function lightPowerWords(text) {
    const used = new Set(findPowerWords(text, powerWords));
    container.querySelectorAll('.power-chips .chip').forEach((chip) => {
      chip.classList.toggle('lit', used.has(chip.dataset.word));
    });
  }

  // Without a loudness meter, show voice activity as a short pulse whenever words arrive.
  function pulse() {
    if (onLevel === null || stopMeter !== null) return;
    onLevel(0.7);
    clearTimeout(pulseTimer);
    pulseTimer = setTimeout(() => onLevel(0), PULSE_MS);
  }

  function renderLive(finalText, interimText) {
    liveEl.innerHTML = `${highlightTranscript(finalText, powerWords)} <span class="interim">${esc(interimText)}</span>`;
    lightPowerWords(`${finalText} ${interimText}`);
    pulse();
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
    switchButton.classList.toggle('hidden', !(isRecording && method === 'speech'));
    liveEl.classList.toggle('hidden', isRecording && method === 'dictation');
    dictationEl.classList.toggle('hidden', !(isRecording && method === 'dictation'));
  }

  // Recording / loudness meter, only where the mic can be shared with recognition.
  async function openExtraMic() {
    const settings = getSettings();
    const wantsLevel = onLevel !== null;
    if (micIsExclusive || !recordingSupported || !(settings.recordAudio || wantsLevel)) return undefined;
    stream = await openMicrophone();
    // The user may have left the view while the permission prompt was open.
    if (destroyed) return releaseMicrophone();
    if (settings.recordAudio) recorder = createRecorder(stream);
    if (wantsLevel) stopMeter = meterLevel(stream, onLevel);
    return undefined;
  }

  function releaseMicrophone() {
    if (stopMeter !== null) stopMeter();
    if (stream !== null) closeMicrophone(stream);
    stopMeter = null;
    stream = null;
  }

  function showDictation({ focus }) {
    setRecordingUi(recording);
    if (focus) textarea.focus(); // opens the keyboard only when called inside a tap
  }

  // Switch the current attempt to keyboard dictation, keeping anything already recognized.
  function switchToDictation({ focus }) {
    const heard = recognizer === null ? '' : recognizer.finalText();
    if (recognizer !== null) recognizer.abort();
    recognizer = null;
    method = 'dictation';
    textarea.value = heard;
    showDictation({ focus });
  }

  function onRecognitionError(message, blocked) {
    if (!blocked) {
      toast(message, { error: true });
      controller.stop();
      return;
    }
    updateSettings({ inputMethod: 'dictation' });
    toast('Speech recognition is blocked here — switched to keyboard dictation (see Settings).', { error: true });
    switchToDictation({ focus: false });
  }

  function finish(transcript, durationSec, audioUrl) {
    onFinish({ transcript: transcript.trim(), durationSec: Math.round(durationSec * 10) / 10, audioUrl });
  }

  const controller = {
    isRecording: () => recording,

    // Must be called directly from a tap: iOS only allows recognition, keyboard focus
    // and audio when started by the user's gesture.
    start() {
      if (recording) return;
      recording = true;
      method = chooseMethod();
      unlockAudio();
      if (method === 'speech') {
        recognizer = createRecognizer({ lang: getSettings().lang, onUpdate: renderLive, onError: onRecognitionError });
        recognizer.start(); // first, before anything else touches the microphone
        liveEl.innerHTML = '<span class="muted">Listening…</span>';
      } else {
        textarea.value = '';
      }
      lightPowerWords('');
      setRecordingUi(true);
      if (method === 'dictation') showDictation({ focus: true });
      startedAt = performance.now();
      timer = setInterval(updateTimer, 250);
      micReady = openExtraMic();
      onStart();
    },

    async stop() {
      if (!recording) return;
      recording = false;
      await micReady;
      clearInterval(timer);
      const durationSec = (performance.now() - startedAt) / 1000;
      const [recognized, audioUrl] = await Promise.all([
        recognizer === null ? null : recognizer.stop(),
        recorder === null ? null : recorder.stop(),
      ]);
      recognizer = null;
      recorder = null;
      releaseMicrophone();
      const transcript = method === 'speech' ? recognized : textarea.value;
      if (method === 'dictation') liveEl.innerHTML = highlightTranscript(transcript, powerWords);
      method = chooseMethod();
      setRecordingUi(false);
      textarea.blur();
      finish(transcript, durationSec, audioUrl);
    },

    // Called when leaving the view: stop everything without reporting a result.
    destroy() {
      destroyed = true;
      recording = false;
      clearInterval(timer);
      clearTimeout(pulseTimer);
      if (recognizer !== null) recognizer.abort();
      if (recorder !== null) recorder.stop();
      releaseMicrophone();
    },
  };

  micButton.addEventListener('click', () => (recording ? controller.stop() : controller.start()));
  switchButton.addEventListener('click', () => switchToDictation({ focus: true }));
  $(dictationEl, '.dictation-done').addEventListener('click', () => controller.stop());
  textarea.addEventListener('input', () => {
    lightPowerWords(textarea.value);
    pulse();
  });
  setRecordingUi(false);
  return controller;
}
