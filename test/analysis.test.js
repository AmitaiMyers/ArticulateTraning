import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalize, tokenize, findFillers, findBigWords, findPowerWords,
  shadowScore, blufChecks, segmentTranscript, wordsPerMinute, analyzeSession,
} from '../public/js/shared/analysis.js';

test('normalize lowercases, unifies apostrophes and strips punctuation', () => {
  assert.equal(normalize("It’s a Trade-Off, isn't it?"), "it's a trade off isn't it");
  assert.deepEqual(tokenize('  '), []);
});

test('findFillers counts multi-word fillers and ignores substrings', () => {
  const fillers = findFillers('Um, you know, I mean the umbrella is, um, basically fine');
  const counts = Object.fromEntries(fillers.map((entry) => [entry.phrase, entry.count]));
  assert.deepEqual(counts, { um: 2, 'you know': 1, 'i mean': 1, basically: 1 });
});

test('findBigWords matches inflections and phrases, with simpler alternatives', () => {
  const big = findBigWords('We utilized it in order to facilitate the launch');
  assert.deepEqual(big.map((entry) => [entry.phrase, entry.simpler]), [
    ['utilize', 'use'], ['facilitate', 'help'], ['in order to', 'to'],
  ]);
});

test('findPowerWords handles y→ied and hyphenated words', () => {
  assert.deepEqual(findPowerWords('I clarified the trade-offs', ['clarify', 'trade-off', 'nuance']), ['clarify', 'trade-off']);
});

test('shadowScore aligns words in order', () => {
  const result = shadowScore('I think we should start', 'I think we start now');
  assert.equal(result.score, 80);
  assert.deepEqual(result.words.map((entry) => entry.hit), [true, true, true, false, true]);
  assert.equal(shadowScore('', 'anything').score, 0);
});

test('blufChecks validates bottom-line length and finds signposts', () => {
  const checks = blufChecks({ bottomLine: 'We should ship on Friday', shape: "I'll cover two reasons", explanation: '' });
  assert.equal(checks.bottomLineOk, true);
  assert.deepEqual(checks.signposts, ['two', 'reasons', "i'll cover"]);
  assert.equal(blufChecks({ bottomLine: 'yes', shape: '', explanation: '' }).bottomLineOk, false);
});

test('segmentTranscript marks non-overlapping ranges in order', () => {
  const segments = segmentTranscript('Um this is crucial you know', [
    { kind: 'power', phrases: ['crucial'], inflect: true },
    { kind: 'filler', phrases: ['um', 'you know'], inflect: false },
  ]);
  assert.deepEqual(segments, [
    { text: 'um', kind: 'filler' },
    { text: ' this is ', kind: null },
    { text: 'crucial', kind: 'power' },
    { text: ' ', kind: null },
    { text: 'you know', kind: 'filler' },
  ]);
});

test('wordsPerMinute and analyzeSession', () => {
  assert.equal(wordsPerMinute(150, 60), 150);
  assert.equal(wordsPerMinute(10, 0), 0);
  const metrics = analyzeSession({
    mode: 'duck', prompt: 'x', transcript: 'um the fridge moves heat out', durationSec: 3, parts: null,
  });
  assert.equal(metrics.wordCount, 6);
  assert.equal(metrics.fillerCount, 1);
  assert.equal(metrics.fillersPer100, 16.7);
  assert.equal(metrics.shadow, null);
});
