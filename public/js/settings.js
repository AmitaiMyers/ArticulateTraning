// Per-device preferences (voice, speed, sync token). Kept in localStorage, not synced.

const KEY = 'articulate.settings';

export const ACCENTS = {
  'en-US': 'American',
  'en-GB': 'British',
  'en-AU': 'Australian',
  'en-CA': 'Canadian',
  'en-IN': 'Indian',
};

const DEFAULTS = {
  lang: 'en-US',      // accent for the shadowing voice and speech recognition
  voiceURI: '',       // '' = best available voice for `lang`
  rate: 0.9,          // text-to-speech speed
  shadowLevel: 1,
  shadowAlong: false, // speak at the same time as the voice instead of after it
  hideText: false,    // blind shadowing
  inputMethod: 'auto', // 'auto' = speech recognition (falls back to dictation) | 'dictation' = keyboard dictation
  recordAudio: true,  // keep a recording for playback (in memory only; not on iPhone)
  duckSound: true,
  duckQuestions: true,
  syncUrl: '',        // '' = same origin (or local-only on static hosting)
  syncToken: '',
};

function load() {
  const raw = localStorage.getItem(KEY);
  // Spread defaults first so settings added in newer versions get their default value.
  return raw === null ? { ...DEFAULTS } : { ...DEFAULTS, ...JSON.parse(raw) };
}

let settings = load();

export function getSettings() {
  return settings;
}

export function updateSettings(changes) {
  Object.keys(changes).forEach((key) => {
    if (!(key in DEFAULTS)) throw new Error(`Unknown setting: ${key}`);
  });
  settings = { ...settings, ...changes };
  localStorage.setItem(KEY, JSON.stringify(settings));
  return settings;
}
