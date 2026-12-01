// Pure state mutations. Shared by the server store (writes the JSON file) and the
// browser app (applies the same change locally right away, then syncs it).

export const STORE_VERSION = 1;

// Expected, user-facing failures (unknown id, duplicate word, oversized request).
export class StoreError extends Error {
  constructor(message, kind) {
    super(message);
    this.name = 'StoreError';
    this.kind = kind; // 'not_found' | 'conflict' | 'too_large'
  }
}

export function emptyState() {
  return { version: STORE_VERSION, sessions: [], drills: [], powerWords: [], coachNotes: [] };
}

function findById(list, itemId, kind) {
  const item = list.find((entry) => entry.id === itemId);
  if (item === undefined) throw new StoreError(`${kind} not found: ${itemId}`, 'not_found');
  return item;
}

function upsert(list, item) {
  const index = list.findIndex((entry) => entry.id === item.id);
  if (index === -1) list.push(item);
  else list[index] = item;
}

// Removing something already gone is a no-op, so offline retries stay safe.
function removeById(list, itemId) {
  const index = list.findIndex((entry) => entry.id === itemId);
  if (index !== -1) list.splice(index, 1);
}

export function findDuplicateWord(state, word) {
  return state.powerWords.find(
    (entry) => entry.id !== word.id && entry.word.toLowerCase() === word.word.toLowerCase(),
  );
}

// Sessions come from the app; feedback on them comes from Claude and survives re-syncs.
// Saving a session for a drill marks that drill done.
export function upsertSession(state, session) {
  const existing = state.sessions.find((entry) => entry.id === session.id);
  const stored = { ...session, feedback: existing === undefined ? [] : existing.feedback };
  upsert(state.sessions, stored);
  if (session.drillId !== null) {
    const drill = state.drills.find((entry) => entry.id === session.drillId);
    // The drill may have been deleted while the session was in progress; nothing to mark then.
    if (drill !== undefined && drill.doneAt === null) drill.doneAt = session.createdAt;
  }
  return stored;
}

export function addFeedback(state, sessionId, feedback) {
  findById(state.sessions, sessionId, 'Session').feedback.push(feedback);
  return feedback;
}

export function upsertPowerWord(state, word) {
  if (findDuplicateWord(state, word) !== undefined) {
    throw new StoreError(`"${word.word}" is already in the vault`, 'conflict');
  }
  upsert(state.powerWords, word);
  return word;
}

export function deletePowerWord(state, wordId) {
  removeById(state.powerWords, wordId);
}

export function upsertDrill(state, drill) {
  upsert(state.drills, drill);
  return drill;
}

export function deleteDrill(state, drillId) {
  removeById(state.drills, drillId);
}

export function addCoachNote(state, note) {
  state.coachNotes.push(note);
  return note;
}

export function deleteCoachNote(state, noteId) {
  removeById(state.coachNotes, noteId);
}
