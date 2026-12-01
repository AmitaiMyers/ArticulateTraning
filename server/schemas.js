// Validation schemas for everything written to the store.
// Used by the HTTP sync API (app → store) and the MCP server (Claude → store).

import { z } from 'zod';

export const id = z.string().min(1).max(100);
export const timestamp = z.iso.datetime();
export const mode = z.enum(['shadow', 'bluf', 'duck']);
const source = z.enum(['user', 'claude', 'suggested']);

export const sessionInput = z.strictObject({
  id,
  mode,
  createdAt: timestamp,
  prompt: z.string().max(2000),
  transcript: z.string().max(20000),
  durationSec: z.number().min(0).max(3600),
  parts: z.strictObject({
    bottomLine: z.string().max(5000),
    shape: z.string().max(5000),
    explanation: z.string().max(15000),
  }).nullable(),
  selfCheck: z.strictObject({
    bottomLineFirst: z.boolean(),
    shapeGiven: z.boolean(),
    simpleWords: z.boolean(),
  }).nullable(),
  drillId: id.nullable(),
}).refine((session) => (session.mode === 'bluf') === (session.parts !== null), {
  message: 'parts is required for bluf sessions and must be null otherwise',
});

export const powerWordInput = z.strictObject({
  id,
  word: z.string().trim().min(1).max(60),
  meaning: z.string().max(300),
  example: z.string().max(300),
  source,
  createdAt: timestamp,
});

export const drillInput = z.strictObject({
  id,
  mode,
  text: z.string().trim().min(1).max(2000),
  note: z.string().max(2000),
  source,
  createdAt: timestamp,
  doneAt: timestamp.nullable(),
});

export const coachNoteInput = z.strictObject({
  id,
  text: z.string().trim().min(1).max(4000),
  createdAt: timestamp,
});

export const feedbackInput = coachNoteInput;
