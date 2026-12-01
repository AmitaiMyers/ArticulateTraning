// Serves the PWA from ./public and a small JSON sync API backed by the shared store.
//
// Env vars:
//   PORT              (default 5173)
//   HOST              (default 127.0.0.1 — set 0.0.0.0 to reach it from other devices)
//   ARTICULATE_DATA   store file path (default ./data/store.json)
//   ARTICULATE_TOKEN  optional; when set, every /api request needs "Authorization: Bearer <token>"

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openStore, DEFAULT_STORE_PATH, StoreError } from './store.js';
import { sessionInput, powerWordInput, drillInput } from './schemas.js';

const PUBLIC_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const MAX_BODY_BYTES = 256 * 1024;
const STATUS_BY_STORE_ERROR = { not_found: 404, conflict: 409, too_large: 413 };
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

const store = openStore(process.env.ARTICULATE_DATA ?? DEFAULT_STORE_PATH);
const token = process.env.ARTICULATE_TOKEN ?? '';

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': MIME_TYPES['.json'], 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) reject(new StoreError('Request body too large', 'too_large'));
      chunks.push(chunk);
    });
    req.on('end', () => resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))));
    req.on('error', reject);
  });
}

// PUT /api/<collection>/<id>: validate the body, check the id matches the URL, then upsert.
function putHandler(schema, save) {
  return async (req, res, itemId) => {
    const parsed = schema.safeParse(await readJsonBody(req));
    if (!parsed.success) return sendJson(res, 400, { error: parsed.error.message });
    if (parsed.data.id !== itemId) return sendJson(res, 400, { error: 'Body id does not match URL id' });
    return sendJson(res, 200, save(parsed.data));
  };
}

function deleteHandler(remove) {
  return (req, res, itemId) => {
    remove(itemId);
    return sendJson(res, 200, { ok: true });
  };
}

const ROUTES = {
  'PUT sessions': putHandler(sessionInput, (session) => store.upsertSession(session)),
  'PUT power-words': putHandler(powerWordInput, (word) => store.upsertPowerWord(word)),
  'DELETE power-words': deleteHandler((wordId) => store.deletePowerWord(wordId)),
  'PUT drills': putHandler(drillInput, (drill) => store.upsertDrill(drill)),
  'DELETE drills': deleteHandler((drillId) => store.deleteDrill(drillId)),
  'DELETE coach-notes': deleteHandler((noteId) => store.deleteCoachNote(noteId)),
};

async function handleApi(req, res, pathname) {
  if (token !== '' && req.headers.authorization !== `Bearer ${token}`) {
    return sendJson(res, 401, { error: 'Missing or wrong sync token (set it in the app under Settings)' });
  }
  if (req.method === 'GET' && pathname === '/api/state') return sendJson(res, 200, store.read());

  const match = pathname.match(/^\/api\/([a-z-]+)\/([^/]+)$/);
  const handler = match === null ? undefined : ROUTES[`${req.method} ${match[1]}`];
  if (handler === undefined) return sendJson(res, 404, { error: `No route for ${req.method} ${pathname}` });
  return handler(req, res, decodeURIComponent(match[2]));
}

function serveStatic(res, pathname) {
  const relative = pathname === '/' ? 'index.html' : pathname.slice(1);
  const filePath = path.resolve(PUBLIC_DIR, relative);
  const insidePublic = filePath.startsWith(PUBLIC_DIR + path.sep);
  if (!insidePublic || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    return res.end('Not found');
  }
  const mime = MIME_TYPES[path.extname(filePath)];
  if (mime === undefined) throw new Error(`No MIME type configured for ${filePath}`);
  // The service worker controls caching; always let it see fresh files.
  res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-cache' });
  return fs.createReadStream(filePath).pipe(res);
}

// Expected failures (bad JSON, unknown id, duplicate word) become 4xx responses.
// Anything else is a bug: rethrow so the process crashes loudly.
function respondToExpectedError(res, error) {
  if (error instanceof SyntaxError) return sendJson(res, 400, { error: `Invalid JSON: ${error.message}` });
  if (error instanceof StoreError) {
    const status = STATUS_BY_STORE_ERROR[error.kind];
    if (status === undefined) throw new Error(`No HTTP status mapped for StoreError kind "${error.kind}"`);
    return sendJson(res, status, { error: error.message });
  }
  throw error;
}

const server = http.createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  if (!pathname.startsWith('/api/')) return serveStatic(res, pathname);
  return handleApi(req, res, pathname).catch((error) => respondToExpectedError(res, error));
});

const port = Number(process.env.PORT ?? 5173);
const host = process.env.HOST ?? '127.0.0.1';
server.listen(port, host, () => {
  const shownHost = host === '0.0.0.0' ? 'localhost' : host;
  console.log(`Articulate Training running at http://${shownHost}:${server.address().port}`);
  console.log(`Store: ${store.filePath}${token === '' ? '' : ' (sync token required)'}`);
});
