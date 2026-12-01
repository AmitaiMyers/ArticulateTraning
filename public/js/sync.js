// Offline-first client store.
// Every change is applied locally at once (same shared mutation as the server),
// queued in an outbox, and sent to the sync server when it is reachable.
// Claude's changes (via MCP) arrive when the app pulls the latest state.

import * as mutations from './shared/mutations.js';
import { getSettings } from './settings.js';
import { SAME_ORIGIN_API } from './config.js';

const STATE_KEY = 'articulate.state';
const OUTBOX_KEY = 'articulate.outbox';

function loadJson(key, fallback) {
  const raw = localStorage.getItem(key);
  return raw === null ? fallback : JSON.parse(raw);
}

let state = loadJson(STATE_KEY, mutations.emptyState());
let outbox = loadJson(OUTBOX_KEY, []);
let status = { kind: 'idle', message: 'Not synced yet' };
let running = null;
let rerun = false;
const listeners = new Set();

function persist() {
  localStorage.setItem(STATE_KEY, JSON.stringify(state));
  localStorage.setItem(OUTBOX_KEY, JSON.stringify(outbox));
}

function notify() {
  listeners.forEach((listener) => listener());
}

function setStatus(kind, message) {
  status = { kind, message };
  notify();
}

export function getState() {
  return state;
}

export function getSyncStatus() {
  return { ...status, pending: outbox.length };
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Where the sync API lives: the URL from Settings, else the same origin when the app is
// served by server/server.js, else null (static hosting with no server configured: local-only).
export function syncBaseUrl() {
  const { syncUrl } = getSettings();
  if (syncUrl !== '') return syncUrl;
  return SAME_ORIGIN_API ? '' : null;
}

// Returns the Response, or null when the server can't be reached (offline, server not running).
// A missing server is an expected state for an offline-first app; HTTP errors are not swallowed.
async function request(base, method, path, body) {
  const headers = { 'Content-Type': 'application/json' };
  const { syncToken } = getSettings();
  if (syncToken !== '') headers.Authorization = `Bearer ${syncToken}`;
  const init = { method, headers, body: body === undefined ? undefined : JSON.stringify(body) };
  return fetch(`${base}${path}`, init).catch((error) => {
    if (error instanceof TypeError) return null;
    throw error;
  });
}

async function errorMessage(response) {
  const body = await response.json();
  return `Sync failed (${response.status}): ${body.error}`;
}

async function syncOnce() {
  const base = syncBaseUrl();
  if (base === null) {
    return setStatus('local', 'Local only — add a sync server URL in Settings to connect Claude');
  }
  while (outbox.length > 0) {
    const [op] = outbox;
    const response = await request(base, op.method, op.path, op.body);
    if (response === null) return setStatus('offline', 'Sync server unreachable — changes are saved on this device');
    if (!response.ok) return setStatus('error', await errorMessage(response));
    outbox.shift();
    persist();
  }
  const response = await request(base, 'GET', '/api/state');
  if (response === null) return setStatus('offline', 'Sync server unreachable — showing saved data');
  if (!response.ok) return setStatus('error', await errorMessage(response));
  const serverState = await response.json();
  // A change made while we were fetching would be overwritten; sync again instead.
  if (outbox.length > 0) {
    rerun = true;
    return undefined;
  }
  state = serverState;
  persist();
  return setStatus('synced', `Synced ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`);
}

export function sync() {
  if (running !== null) {
    rerun = true;
    return running;
  }
  setStatus('syncing', 'Syncing…');
  running = (async () => {
    do {
      rerun = false;
      await syncOnce();
    } while (rerun);
    running = null;
  })();
  return running;
}

// Drops the first queued change. Used when the server permanently rejects it (shown in Settings).
export function discardFirstPending() {
  if (outbox.length === 0) throw new Error('Nothing pending to discard');
  outbox.shift();
  persist();
  notify();
}

function change(apply, method, path, body) {
  const result = apply(state);
  outbox.push({ method, path, body });
  persist();
  notify();
  sync();
  return result;
}

const url = (collection, itemId) => `/api/${collection}/${encodeURIComponent(itemId)}`;

export function saveSession(session) {
  return change((s) => mutations.upsertSession(s, session), 'PUT', url('sessions', session.id), session);
}

export function savePowerWord(word) {
  return change((s) => mutations.upsertPowerWord(s, word), 'PUT', url('power-words', word.id), word);
}

export function deletePowerWord(wordId) {
  return change((s) => mutations.deletePowerWord(s, wordId), 'DELETE', url('power-words', wordId));
}

export function saveDrill(drill) {
  return change((s) => mutations.upsertDrill(s, drill), 'PUT', url('drills', drill.id), drill);
}

export function deleteDrill(drillId) {
  return change((s) => mutations.deleteDrill(s, drillId), 'DELETE', url('drills', drillId));
}

export function deleteCoachNote(noteId) {
  return change((s) => mutations.deleteCoachNote(s, noteId), 'DELETE', url('coach-notes', noteId));
}

export function isDuplicateWord(word) {
  return mutations.findDuplicateWord(state, word) !== undefined;
}

// Pull Claude's latest changes when the app comes back into view or online.
window.addEventListener('online', () => sync());
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') sync();
});
