import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openStore, StoreError } from '../server/store.js';
import { summarize, streakDays, todaysTargets } from '../public/js/shared/stats.js';
import { tempStorePath, makeSession, makePowerWord } from './helpers.js';

test('session upsert keeps Claude feedback and completes its drill', () => {
  const store = openStore(tempStorePath());
  const drill = {
    id: 'd1', mode: 'duck', text: 'Explain sleep', note: '', source: 'claude',
    createdAt: '2020-01-01T00:00:00.000Z', doneAt: null,
  };
  store.upsertDrill(drill);
  const session = makeSession({ drillId: 'd1' });
  store.upsertSession(session);
  store.addFeedback(session.id, { id: 'f1', text: 'Nice bottom line', createdAt: new Date().toISOString() });
  store.upsertSession({ ...session, transcript: 'edited' });

  const state = store.read();
  assert.equal(state.sessions.length, 1);
  assert.equal(state.sessions[0].transcript, 'edited');
  assert.equal(state.sessions[0].feedback.length, 1);
  assert.equal(state.drills[0].doneAt, session.createdAt);
});

test('duplicate power words and unknown sessions raise StoreError', () => {
  const store = openStore(tempStorePath());
  store.upsertPowerWord(makePowerWord({}));
  assert.throws(() => store.upsertPowerWord(makePowerWord({ word: 'Crucial' })), StoreError);
  assert.throws(() => store.addFeedback('missing', { id: 'x', text: 'y', createdAt: new Date().toISOString() }), StoreError);
});

test('deletes are idempotent', () => {
  const store = openStore(tempStorePath());
  store.deletePowerWord('nope');
  store.deleteCoachNote('nope');
  assert.equal(store.read().powerWords.length, 0);
});

test('stats: streak, power-word usage, targets and summary', () => {
  const store = openStore(tempStorePath());
  const now = new Date('2026-03-10T12:00:00');
  const daysAgo = (days) => new Date(now.getTime() - days * 86400000).toISOString();
  store.upsertPowerWord(makePowerWord({}));
  store.upsertPowerWord(makePowerWord({ word: 'nuance' }));
  store.upsertSession(makeSession({ createdAt: daysAgo(0) }));
  store.upsertSession(makeSession({ createdAt: daysAgo(1), mode: 'shadow', prompt: 'I think so', transcript: 'I think so', selfCheck: null }));
  store.upsertSession(makeSession({ createdAt: daysAgo(3) }));

  const state = store.read();
  assert.equal(streakDays(state.sessions, now), 2);
  assert.deepEqual(todaysTargets(state, 1), ['nuance']);
  const summary = summarize(state, now, 7);
  assert.equal(summary.sessionsInPeriod, 3);
  assert.deepEqual(summary.byMode, { shadow: 1, bluf: 0, duck: 2 });
  assert.equal(summary.avgShadowScore, 100);
  assert.equal(summary.bottomLineFirstRate, 100);
  assert.deepEqual(summary.powerWords, [{ word: 'crucial', uses: 2 }, { word: 'nuance', uses: 0 }]);
});
