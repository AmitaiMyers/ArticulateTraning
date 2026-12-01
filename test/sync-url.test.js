import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSyncUrl } from '../public/js/shared/sync-url.js';

test('normalizeSyncUrl accepts https and local http, strips trailing slashes', () => {
  assert.deepEqual(normalizeSyncUrl(''), { url: '' });
  assert.deepEqual(normalizeSyncUrl(' https://box.tail1.ts.net/ '), { url: 'https://box.tail1.ts.net' });
  assert.deepEqual(normalizeSyncUrl('http://localhost:5173/'), { url: 'http://localhost:5173' });
  assert.deepEqual(normalizeSyncUrl('http://127.0.0.1:5173'), { url: 'http://127.0.0.1:5173' });
  assert.deepEqual(normalizeSyncUrl('https://host.example/sync/'), { url: 'https://host.example/sync' });
});

test('normalizeSyncUrl rejects plain http on the network, junk and query strings', () => {
  assert.ok('error' in normalizeSyncUrl('http://192.168.1.5:5173'));
  assert.ok('error' in normalizeSyncUrl('not a url'));
  assert.ok('error' in normalizeSyncUrl('https://host.example/?x=1'));
});
