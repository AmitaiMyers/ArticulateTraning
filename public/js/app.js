// App entry: hash router, sync status pill, global error reporting, service worker.

import * as home from './views/home.js';
import * as shadow from './views/shadow.js';
import * as bluf from './views/bluf.js';
import * as duck from './views/duck.js';
import * as vault from './views/vault.js';
import * as progress from './views/progress.js';
import * as session from './views/session.js';
import * as settings from './views/settings.js';
import { subscribe, sync, getSyncStatus } from './sync.js';
import { toast } from './ui.js';

// Each view exports render(root, route) → cleanup function.
// Views with `live = true` re-render when synced data changes (e.g. new feedback from Claude).
const VIEWS = { home, shadow, bluf, duck, vault, progress, session, settings };

const root = document.getElementById('view');
const syncPill = document.getElementById('sync-pill');
let cleanup = () => {};
let currentView = null;
let currentRoute = null;

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [pathPart, queryPart] = (raw === '' ? 'home' : raw).split('?');
  const [name, param] = pathPart.split('/');
  return { name, param: param ?? null, query: new URLSearchParams(queryPart ?? '') };
}

function mount(view, route) {
  cleanup();
  currentView = view;
  currentRoute = route;
  const result = view.render(root, route);
  if (typeof result !== 'function') throw new Error(`View "${route.name}" must return a cleanup function`);
  cleanup = result;
}

function navigate() {
  const route = parseHash();
  const view = VIEWS[route.name];
  if (view === undefined) {
    location.hash = '#/home';
    return;
  }
  document.querySelectorAll('.tabbar a').forEach((tab) => {
    if (tab.dataset.tab === route.name) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  });
  mount(view, route);
  window.scrollTo(0, 0);
}

function renderSyncPill() {
  const status = getSyncStatus();
  const labels = {
    idle: 'Not synced', local: 'Local only', syncing: 'Syncing', synced: 'Synced', offline: 'Offline', error: 'Sync error',
  };
  syncPill.dataset.status = status.kind;
  syncPill.textContent = status.pending > 0 ? `${labels[status.kind]} · ${status.pending}` : labels[status.kind];
  syncPill.title = `${status.message}${status.pending > 0 ? ` (${status.pending} change(s) waiting)` : ''}. Tap to sync.`;
}

subscribe(() => {
  renderSyncPill();
  if (currentView !== null && currentView.live === true) mount(currentView, currentRoute);
});

syncPill.addEventListener('click', () => sync());
window.addEventListener('hashchange', navigate);

// Surface every unexpected error to the user instead of failing silently.
window.addEventListener('error', (event) => toast(event.message, { error: true }));
window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason;
  toast(reason instanceof Error ? reason.message : String(reason), { error: true });
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

renderSyncPill();
navigate();
sync();
