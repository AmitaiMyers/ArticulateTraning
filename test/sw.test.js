// Guards the service worker precache list against drift: every app file must be listed,
// and every listed file must exist, or the app breaks offline.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const PUBLIC_DIR = path.resolve('public');

function appFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? appFiles(full) : [path.relative(PUBLIC_DIR, full)];
  });
}

test('service worker precaches every JS/CSS file and nothing missing', () => {
  const source = fs.readFileSync(path.join(PUBLIC_DIR, 'sw.js'), 'utf8');
  const listed = [...source.match(/const APP_SHELL = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((match) => match[1]);
  const required = appFiles(PUBLIC_DIR).filter((file) => /\.(js|css)$/.test(file) && file !== 'sw.js');
  required.forEach((file) => assert.ok(listed.includes(file), `sw.js APP_SHELL is missing ${file}`));
  listed.filter((file) => file !== './').forEach((file) => {
    assert.ok(fs.existsSync(path.join(PUBLIC_DIR, file)), `sw.js lists a missing file: ${file}`);
  });
});
