// Browser speech: text-to-speech (the model voice), speech-to-text (your transcript),
// and microphone recording/level metering. Thin wrappers over Web Speech + MediaRecorder.

const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;

export const recognitionSupported = Recognition !== undefined;
export const synthesisSupported = 'speechSynthesis' in window;
export const recordingSupported = 'MediaRecorder' in window && navigator.mediaDevices !== undefined;

// ---------- Text-to-speech ----------

// Voices load asynchronously in Chrome; resolve once the list is non-empty (or after a short wait).
export function loadVoices() {
  return new Promise((resolve) => {
    const voices = speechSynthesis.getVoices();
    if (voices.length > 0) return resolve(voices);
    const done = () => resolve(speechSynthesis.getVoices());
    speechSynthesis.addEventListener('voiceschanged', done, { once: true });
    setTimeout(done, 1500);
    return undefined;
  });
}

export function englishVoices(voices) {
  return voices.filter((voice) => voice.lang.replace('_', '-').startsWith('en'));
}

function pickVoice(voices, lang, voiceURI) {
  if (voiceURI !== '') {
    const chosen = voices.find((voice) => voice.voiceURI === voiceURI);
    if (chosen !== undefined) return chosen;
  }
  const sameAccent = voices.filter((voice) => voice.lang.replace('_', '-') === lang);
  // Prefer higher-quality network/"natural" voices when the browser offers them.
  return sameAccent.find((voice) => /natural|google|premium|enhanced/i.test(voice.name)) ?? sameAccent[0] ?? null;
}

// Speaks text; resolves with how long it took, so your pace can be compared with the model's.
export async function speak(text, { lang, voiceURI, rate }) {
  if (!synthesisSupported) throw new Error('Text-to-speech is not available in this browser');
  speechSynthesis.cancel();
  const voices = await loadVoices();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang;
  utterance.rate = rate;
  const voice = pickVoice(voices, lang, voiceURI);
  if (voice !== null) utterance.voice = voice;
  return new Promise((resolve) => {
    const startedAt = performance.now();
    utterance.onend = () => resolve({ durationSec: (performance.now() - startedAt) / 1000, completed: true });
    // 'interrupted'/'canceled' happen when the user stops or replays; treat as a normal end.
    utterance.onerror = () => resolve({ durationSec: (performance.now() - startedAt) / 1000, completed: false });
    speechSynthesis.speak(utterance);
  });
}

export function stopSpeaking() {
  if (synthesisSupported) speechSynthesis.cancel();
}

// ---------- Speech-to-text ----------

const IGNORED_RECOGNITION_ERRORS = new Set(['no-speech', 'aborted']);
const RECOGNITION_ERROR_HELP = {
  'not-allowed': 'Microphone permission was denied. Allow it in your browser settings.',
  'service-not-allowed': 'Speech recognition is blocked in this browser.',
  'audio-capture': 'No microphone found, or it is busy. Try turning off "Record my voice" in Settings.',
  network: 'Speech recognition needs an internet connection in this browser.',
};

// Continuous recognition that restarts itself after pauses until stop() is called.
// onUpdate(finalText, interimText) fires as words come in.
export function createRecognizer({ lang, onUpdate, onError }) {
  if (!recognitionSupported) throw new Error('Speech recognition is not available in this browser');
  const recognition = new Recognition();
  recognition.lang = lang;
  recognition.continuous = true;
  recognition.interimResults = true;

  let finalText = '';
  let active = false;   // the user wants to keep listening
  let running = false;  // the engine is currently running
  let resolveStop = null;

  recognition.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      if (result.isFinal) finalText = `${finalText} ${result[0].transcript}`.trim();
      else interim += result[0].transcript;
    }
    onUpdate(finalText, interim.trim());
  };
  recognition.onerror = (event) => {
    if (IGNORED_RECOGNITION_ERRORS.has(event.error)) return;
    active = false;
    onError(RECOGNITION_ERROR_HELP[event.error] ?? `Speech recognition error: ${event.error}`);
  };
  recognition.onend = () => {
    if (active) return recognition.start();
    running = false;
    if (resolveStop !== null) resolveStop(finalText);
    return undefined;
  };

  return {
    start() {
      finalText = '';
      active = true;
      running = true;
      recognition.start();
    },
    // Resolves with the final transcript once the engine has flushed its last result.
    stop() {
      active = false;
      if (!running) return Promise.resolve(finalText); // already ended, e.g. after an error
      return new Promise((resolve) => {
        resolveStop = resolve;
        recognition.stop();
      });
    },
    abort() {
      active = false;
      recognition.abort();
    },
  };
}

// ---------- Microphone ----------

export function openMicrophone() {
  return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
}

export function closeMicrophone(stream) {
  stream.getTracks().forEach((track) => track.stop());
}

// Records the stream; stop() resolves with an object URL for playback.
export function createRecorder(stream) {
  const recorder = new MediaRecorder(stream);
  const chunks = [];
  recorder.ondataavailable = (event) => chunks.push(event.data);
  recorder.start();
  return {
    stop() {
      return new Promise((resolve) => {
        recorder.onstop = () => resolve(URL.createObjectURL(new Blob(chunks, { type: recorder.mimeType })));
        recorder.stop();
      });
    },
  };
}

// Calls onLevel(0..1) every animation frame with the microphone loudness. Returns a stop function.
export function meterLevel(stream, onLevel) {
  const context = new AudioContext();
  const analyser = context.createAnalyser();
  analyser.fftSize = 512;
  context.createMediaStreamSource(stream).connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  let frame = 0;
  const tick = () => {
    analyser.getFloatTimeDomainData(samples);
    const rms = Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);
    onLevel(Math.min(1, rms * 6));
    frame = requestAnimationFrame(tick);
  };
  tick();
  return () => {
    cancelAnimationFrame(frame);
    context.close();
  };
}

// A tiny synthesized quack: two quick downward chirps.
export function quack() {
  const context = new AudioContext();
  [0, 0.16].forEach((offset) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'sawtooth';
    const start = context.currentTime + offset;
    oscillator.frequency.setValueAtTime(520, start);
    oscillator.frequency.exponentialRampToValueAtTime(260, start + 0.12);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.13);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.14);
  });
  setTimeout(() => context.close(), 600);
}
