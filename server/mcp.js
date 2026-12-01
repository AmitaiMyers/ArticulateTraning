#!/usr/bin/env node
// MCP server (stdio) that connects Claude to your Articulate Training practice data.
// Claude can read your sessions and progress, leave feedback, and push new drills,
// power words and coach notes that show up in the app.
//
// It reads/writes the same JSON store as the sync server (ARTICULATE_DATA, default ./data/store.json).
// Never write to stdout here: stdout carries the MCP protocol. Use stderr for logs.

import { randomUUID } from 'node:crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { openStore, DEFAULT_STORE_PATH } from './store.js';
import { mode, powerWordInput, drillInput, coachNoteInput, feedbackInput } from './schemas.js';
import { RULES, PRACTICE_IDEAS, PACE } from '../public/js/shared/content.js';
import { analyzeSession } from '../public/js/shared/analysis.js';
import { summarize, sortedSessions, powerWordUsage } from '../public/js/shared/stats.js';

const store = openStore(process.env.ARTICULATE_DATA ?? DEFAULT_STORE_PATH);

const server = new McpServer({ name: 'articulate-training', version: '1.0.0' });

function jsonResult(value) {
  return { content: [{ type: 'text', text: JSON.stringify(value, null, 2) }] };
}

function now() {
  return new Date().toISOString();
}

function rulesText() {
  const rules = RULES.map((rule, index) => `${index + 1}. ${rule.title}: ${rule.body} (${rule.tip})`).join('\n');
  const ideas = PRACTICE_IDEAS.map((idea) => `- ${idea.icon} ${idea.title}: ${idea.body}`).join('\n');
  return `Articulation rules:\n${rules}\n\nPractice ideas:\n${ideas}\n\nHealthy pace: ${PACE.min}-${PACE.max} words per minute.`;
}

function sessionBrief(session) {
  const metrics = analyzeSession(session);
  return {
    id: session.id,
    mode: session.mode,
    createdAt: session.createdAt,
    prompt: session.prompt,
    words: metrics.wordCount,
    wpm: metrics.wpm,
    fillersPer100: metrics.fillersPer100,
    shadowScore: metrics.shadow === null ? null : metrics.shadow.score,
    feedbackCount: session.feedback.length,
  };
}

// ---------- Resources & prompts ----------

server.registerResource(
  'training-rules',
  'articulate://rules',
  { title: 'Articulation rules', description: 'The training rules the app teaches', mimeType: 'text/plain' },
  (uri) => ({ contents: [{ uri: uri.href, text: rulesText() }] }),
);

server.registerPrompt(
  'review_my_practice',
  {
    title: 'Review my speaking practice',
    description: 'Coach me on my recent sessions using the articulation rules',
    argsSchema: { days: z.string().describe('How many days back to review, e.g. "7"') },
  },
  ({ days }) => ({
    messages: [{
      role: 'user',
      content: {
        type: 'text',
        text: [
          `Be my English speaking coach. Review my practice from the last ${days} days.`,
          '1. Call get_practice_summary, then list_sessions with unreviewed_only=true and get_session for each.',
          '2. For each session, call add_session_feedback with 2–4 short, concrete points, judged on these rules:',
          rulesText(),
          '   Quote my exact words. For each problem, show a better version I could say.',
          '3. Add 2–3 new drills with add_drill that target my weakest area.',
          '4. Suggest 1–2 power words with add_power_word that fit what I talk about.',
          '5. Post one encouraging coach note with post_coach_note (two sentences max).',
          'Then give me a short summary here in chat.',
        ].join('\n'),
      },
    }],
  }),
);

// ---------- Read tools ----------

server.registerTool(
  'get_practice_summary',
  {
    title: 'Practice summary',
    description: 'Streak, session counts per mode, averages (shadowing score, words per minute, fillers per 100 words), bottom-line-first rate, power-word usage and trends.',
    inputSchema: { days: z.number().int().min(1).max(365).describe('Period to summarize, in days (e.g. 14)') },
  },
  ({ days }) => jsonResult(summarize(store.read(), new Date(), days)),
);

server.registerTool(
  'list_sessions',
  {
    title: 'List practice sessions',
    description: 'Newest-first list of practice sessions with key metrics. Modes: shadow (shadowing), bluf (bottom line first), duck (rubber duck explanation).',
    inputSchema: {
      limit: z.number().int().min(1).max(50).describe('Maximum sessions to return'),
      mode: mode.optional().describe('Only this mode'),
      unreviewed_only: z.boolean().describe('Only sessions that have no feedback yet'),
    },
  },
  ({ limit, mode: onlyMode, unreviewed_only: unreviewedOnly }) => {
    const sessions = sortedSessions(store.read().sessions)
      .filter((session) => onlyMode === undefined || session.mode === onlyMode)
      .filter((session) => !unreviewedOnly || session.feedback.length === 0)
      .slice(0, limit);
    return jsonResult(sessions.map(sessionBrief));
  },
);

server.registerTool(
  'get_session',
  {
    title: 'Get session',
    description: 'Full session: prompt, transcript (from speech recognition, may contain recognition errors), bottom-line/shape/explanation parts, self-check, existing feedback, and computed metrics (fillers, big words with simpler alternatives, shadowing word-by-word match).',
    inputSchema: { session_id: z.string().describe('Session id from list_sessions') },
  },
  ({ session_id: sessionId }) => {
    const session = store.read().sessions.find((entry) => entry.id === sessionId);
    if (session === undefined) throw new Error(`Session not found: ${sessionId}`);
    return jsonResult({ ...session, metrics: analyzeSession(session) });
  },
);

server.registerTool(
  'list_drills',
  {
    title: 'List drills',
    description: 'Drills that were assigned in the app (by Claude or by the user).',
    inputSchema: { include_done: z.boolean().describe('Include completed drills') },
  },
  ({ include_done: includeDone }) => jsonResult(
    store.read().drills.filter((drill) => includeDone || drill.doneAt === null),
  ),
);

server.registerTool(
  'list_power_words',
  {
    title: 'List power words',
    description: 'The power-word vault: words the user knows but rarely uses, with how many sessions used each one.',
    inputSchema: {},
  },
  () => jsonResult(powerWordUsage(store.read())),
);

// ---------- Write tools (results appear in the app) ----------

server.registerTool(
  'add_session_feedback',
  {
    title: 'Add feedback to a session',
    description: 'Attach coaching feedback to a session. It shows in the app under that session and on the home screen.',
    inputSchema: {
      session_id: z.string(),
      feedback: z.string().min(1).max(4000).describe('Short, concrete coaching. Plain text; line breaks allowed.'),
    },
  },
  ({ session_id: sessionId, feedback }) => jsonResult(
    store.addFeedback(sessionId, feedbackInput.parse({ id: randomUUID(), text: feedback, createdAt: now() })),
  ),
);

server.registerTool(
  'add_drill',
  {
    title: 'Add a drill',
    description: 'Assign a practice drill. mode=shadow: text is a sentence to shadow (one sentence, natural spoken English). mode=bluf: text is a question to answer bottom-line-first. mode=duck: text is a topic to explain to the rubber duck.',
    inputSchema: {
      mode,
      text: z.string().min(1).max(2000),
      note: z.string().max(2000).describe('Why this drill / what to focus on. Empty string for none.'),
    },
  },
  ({ mode: drillMode, text, note }) => jsonResult(store.upsertDrill(drillInput.parse({
    id: randomUUID(), mode: drillMode, text, note, source: 'claude', createdAt: now(), doneAt: null,
  }))),
);

server.registerTool(
  'add_power_word',
  {
    title: 'Add a power word',
    description: 'Add a precise, useful word to the vault (not a fancy or complex word: rule 2 says keep language simple).',
    inputSchema: {
      word: z.string().min(1).max(60),
      meaning: z.string().max(300).describe('Simple definition'),
      example: z.string().max(300).describe('Natural example sentence'),
    },
  },
  ({ word, meaning, example }) => jsonResult(store.upsertPowerWord(powerWordInput.parse({
    id: randomUUID(), word, meaning, example, source: 'claude', createdAt: now(),
  }))),
);

server.registerTool(
  'post_coach_note',
  {
    title: 'Post a coach note',
    description: 'Post a short note to the top of the app home screen (encouragement, focus for the week).',
    inputSchema: { text: z.string().min(1).max(4000) },
  },
  ({ text }) => jsonResult(store.addCoachNote(coachNoteInput.parse({ id: randomUUID(), text, createdAt: now() }))),
);

await server.connect(new StdioServerTransport());
console.error(`articulate-training MCP server ready (store: ${store.filePath})`);
