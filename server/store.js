// JSON-file store shared by the HTTP sync server and the MCP server.
// Every operation re-reads the file, applies a shared pure mutation, and writes it back
// atomically (temp file + rename), so both processes always see each other's latest writes.
// Single-user app: the remaining read-modify-write race between processes is accepted as tiny.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as mutations from '../public/js/shared/mutations.js';

export { StoreError } from '../public/js/shared/mutations.js';

export const DEFAULT_STORE_PATH = path.join(
  path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'store.json',
);

export function openStore(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  if (!fs.existsSync(filePath)) fs.writeFileSync(filePath, JSON.stringify(mutations.emptyState(), null, 2));

  function read() {
    const state = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (state.version !== mutations.STORE_VERSION) {
      throw new Error(`Unsupported store version ${state.version} in ${filePath} (expected ${mutations.STORE_VERSION})`);
    }
    return state;
  }

  // Runs mutate(state, ...args) against the latest file contents and saves the result.
  function update(mutate, ...args) {
    const state = read();
    const result = mutate(state, ...args);
    const tempPath = `${filePath}.${process.pid}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(state, null, 2));
    fs.renameSync(tempPath, filePath);
    return result;
  }

  return {
    filePath,
    read,
    upsertSession: (session) => update(mutations.upsertSession, session),
    addFeedback: (sessionId, feedback) => update(mutations.addFeedback, sessionId, feedback),
    upsertPowerWord: (word) => update(mutations.upsertPowerWord, word),
    deletePowerWord: (wordId) => update(mutations.deletePowerWord, wordId),
    upsertDrill: (drill) => update(mutations.upsertDrill, drill),
    deleteDrill: (drillId) => update(mutations.deleteDrill, drillId),
    addCoachNote: (note) => update(mutations.addCoachNote, note),
    deleteCoachNote: (noteId) => update(mutations.deleteCoachNote, noteId),
  };
}
