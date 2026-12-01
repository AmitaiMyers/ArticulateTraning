// Text analysis for spoken transcripts. Shared by the browser app and the MCP server.
// Sessions store only raw input (prompt, transcript, duration, parts); every metric
// is derived here so the app and Claude always see the same numbers.

import { BIG_WORDS, FILLERS, SIGNPOSTS } from './content.js';

export function normalize(text) {
  return text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[-–—]/g, ' ')
    .replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenize(text) {
  const normalized = normalize(text);
  return normalized === '' ? [] : normalized.split(' ');
}

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Regex for the inflected forms of a single word: clarify → clarifies/clarified,
// approach → approaches, use → used/using.
function inflectedWordPattern(word) {
  if (word.endsWith('y')) return `${escapeRegex(word.slice(0, -1))}(?:y|ies|ied|ying)`;
  if (word.endsWith('e')) return `${escapeRegex(word.slice(0, -1))}(?:e|es|ed|ing|ely)`;
  return `${escapeRegex(word)}(?:s|es|ed|ing|ly)?`;
}

function phraseRegex(phrase, { inflect }) {
  const words = normalize(phrase).split(' ');
  const last = words.pop();
  const lastPattern = inflect ? inflectedWordPattern(last) : escapeRegex(last);
  const body = [...words.map(escapeRegex), lastPattern].join(' ');
  return new RegExp(`(?:^| )${body}(?= |$)`, 'g');
}

// Counts occurrences of a phrase in already-normalized text.
function countPhrase(normalizedText, phrase, options) {
  return (normalizedText.match(phraseRegex(phrase, options)) ?? []).length;
}

function countPhrases(text, phrases, options) {
  const normalized = normalize(text);
  return phrases
    .map((phrase) => ({ phrase, count: countPhrase(normalized, phrase, options) }))
    .filter((entry) => entry.count > 0);
}

export function findFillers(text) {
  return countPhrases(text, FILLERS, { inflect: false });
}

export function findBigWords(text) {
  return countPhrases(text, Object.keys(BIG_WORDS), { inflect: true }).map((entry) => ({
    ...entry,
    simpler: BIG_WORDS[entry.phrase],
  }));
}

// Returns the vault words (strings) that appear in the text, including inflected forms.
export function findPowerWords(text, words) {
  return countPhrases(text, words, { inflect: true }).map((entry) => entry.phrase);
}

// Splits normalized text into plain and highlighted segments for display.
// groups: [{ kind, phrases, inflect }]; earlier groups win when matches overlap.
export function segmentTranscript(text, groups) {
  const normalized = normalize(text);
  const ranges = groups.flatMap((group) => group.phrases.flatMap((phrase) => (
    [...normalized.matchAll(phraseRegex(phrase, { inflect: group.inflect }))].map((match) => {
      const start = match.index + (match[0].startsWith(' ') ? 1 : 0);
      return { start, end: match.index + match[0].length, kind: group.kind };
    })
  )));
  const accepted = [];
  ranges.forEach((range) => {
    const overlaps = accepted.some((other) => range.start < other.end && other.start < range.end);
    if (!overlaps) accepted.push(range);
  });
  accepted.sort((a, b) => a.start - b.start);

  const segments = [];
  let cursor = 0;
  accepted.forEach((range) => {
    if (range.start > cursor) segments.push({ text: normalized.slice(cursor, range.start), kind: null });
    segments.push({ text: normalized.slice(range.start, range.end), kind: range.kind });
    cursor = range.end;
  });
  if (cursor < normalized.length) segments.push({ text: normalized.slice(cursor), kind: null });
  return segments;
}

export function wordsPerMinute(wordCount, durationSec) {
  if (durationSec < 1) return 0;
  return Math.round(wordCount / (durationSec / 60));
}

// Longest-common-subsequence alignment of the target sentence against what was said.
// Returns a 0–100 score and each target word marked as hit or missed.
export function shadowScore(target, spoken) {
  const targetWords = tokenize(target);
  const spokenWords = tokenize(spoken);
  const rows = targetWords.length + 1;
  const cols = spokenWords.length + 1;
  const table = Array.from({ length: rows }, () => new Array(cols).fill(0));
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      table[i][j] = targetWords[i - 1] === spokenWords[j - 1]
        ? table[i - 1][j - 1] + 1
        : Math.max(table[i - 1][j], table[i][j - 1]);
    }
  }
  const hits = new Array(targetWords.length).fill(false);
  let i = targetWords.length;
  let j = spokenWords.length;
  while (i > 0 && j > 0) {
    if (targetWords[i - 1] === spokenWords[j - 1]) {
      hits[i - 1] = true;
      i--;
      j--;
    } else if (table[i - 1][j] >= table[i][j - 1]) {
      i--;
    } else {
      j--;
    }
  }
  const matched = table[targetWords.length][spokenWords.length];
  const score = targetWords.length === 0 ? 0 : Math.round((matched / targetWords.length) * 100);
  return { score, words: targetWords.map((word, index) => ({ word, hit: hits[index] })) };
}

// Rule 1 + rule 3 checks for a bottom-line-first answer.
export function blufChecks(parts) {
  const bottomLineWords = tokenize(parts.bottomLine).length;
  return {
    bottomLineWords,
    bottomLineOk: bottomLineWords >= 3 && bottomLineWords <= 30,
    signposts: countPhrases(parts.shape, SIGNPOSTS, { inflect: false }).map((entry) => entry.phrase),
  };
}

export function blufTranscript(parts) {
  return [parts.bottomLine, parts.shape, parts.explanation].filter((part) => part !== '').join(' ');
}

export function analyzeSession(session) {
  const wordCount = tokenize(session.transcript).length;
  const fillers = findFillers(session.transcript);
  const fillerCount = fillers.reduce((sum, entry) => sum + entry.count, 0);
  return {
    wordCount,
    wpm: wordsPerMinute(wordCount, session.durationSec),
    fillers,
    fillerCount,
    fillersPer100: wordCount === 0 ? 0 : Math.round((fillerCount / wordCount) * 1000) / 10,
    bigWords: findBigWords(session.transcript),
    shadow: session.mode === 'shadow' ? shadowScore(session.prompt, session.transcript) : null,
    bluf: session.mode === 'bluf' ? blufChecks(session.parts) : null,
  };
}
