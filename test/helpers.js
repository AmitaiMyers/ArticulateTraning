import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

export function tempStorePath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'articulate-test-'));
  return path.join(dir, 'store.json');
}

export function makeSession(overrides) {
  return {
    id: randomUUID(),
    mode: 'duck',
    createdAt: new Date().toISOString(),
    prompt: 'Why sleep matters',
    transcript: 'Sleep is crucial because it restores the brain',
    durationSec: 4,
    parts: null,
    selfCheck: { bottomLineFirst: true, shapeGiven: false, simpleWords: true },
    drillId: null,
    ...overrides,
  };
}

export function makePowerWord(overrides) {
  return {
    id: randomUUID(),
    word: 'crucial',
    meaning: 'extremely important',
    example: 'Testing is crucial.',
    source: 'user',
    createdAt: '2020-01-01T00:00:00.000Z',
    ...overrides,
  };
}
