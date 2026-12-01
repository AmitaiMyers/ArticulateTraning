// End-to-end: the app's HTTP sync API and Claude's MCP tools share one store.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { tempStorePath, makeSession, makePowerWord } from './helpers.js';

const storePath = tempStorePath();
const TOKEN = 'test-token';
const ALLOWED_ORIGIN = 'https://example.github.io';

async function startHttpServer() {
  const child = spawn(process.execPath, ['server/server.js'], {
    env: { ...process.env, PORT: '0', ARTICULATE_DATA: storePath, ARTICULATE_TOKEN: TOKEN, ARTICULATE_CORS_ORIGINS: ALLOWED_ORIGIN },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const [firstLine] = await once(child.stdout, 'data');
  const port = firstLine.toString().match(/:(\d+)/)[1];
  return { child, baseUrl: `http://127.0.0.1:${port}` };
}

const http = await startHttpServer();
const mcp = new Client({ name: 'test-client', version: '1.0.0' });
await mcp.connect(new StdioClientTransport({
  command: process.execPath,
  args: ['server/mcp.js'],
  env: { ...process.env, ARTICULATE_DATA: storePath },
  stderr: 'ignore',
}));

after(async () => {
  http.child.kill();
  await mcp.close();
});

function api(method, path, body, token = TOKEN) {
  return fetch(`${http.baseUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function callTool(name, args) {
  const result = await mcp.callTool({ name, arguments: args });
  assert.equal(result.isError, undefined, result.content[0].text);
  return JSON.parse(result.content[0].text);
}

test('static app shell is served', async () => {
  const response = await fetch(`${http.baseUrl}/`);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /<title>/);
  assert.equal((await fetch(`${http.baseUrl}/../package.json`)).status, 404);
});

test('API rejects wrong token, bad bodies and mismatched ids', async () => {
  assert.equal((await api('GET', '/api/state', undefined, 'wrong')).status, 401);
  const session = makeSession({});
  assert.equal((await api('PUT', `/api/sessions/${session.id}`, { ...session, extra: 1 })).status, 400);
  assert.equal((await api('PUT', '/api/sessions/other-id', session)).status, 400);
  assert.equal((await api('PUT', `/api/sessions/${session.id}`, { ...session, mode: 'bluf' })).status, 400);
});

test('app session → Claude reviews via MCP → feedback visible to the app', async () => {
  const session = makeSession({ transcript: 'Um basically sleep is crucial' });
  assert.equal((await api('PUT', `/api/sessions/${session.id}`, session)).status, 200);

  const tools = await mcp.listTools();
  assert.ok(tools.tools.some((tool) => tool.name === 'add_session_feedback'));

  const listed = await callTool('list_sessions', { limit: 5, unreviewed_only: true });
  assert.equal(listed[0].id, session.id);
  const detail = await callTool('get_session', { session_id: session.id });
  assert.equal(detail.metrics.fillerCount, 2);

  await callTool('add_session_feedback', { session_id: session.id, feedback: 'Drop "basically".' });
  await callTool('add_drill', { mode: 'shadow', text: 'Sleep is crucial.', note: 'Stress "crucial".' });
  await callTool('post_coach_note', { text: 'Great week!' });

  const state = await (await api('GET', '/api/state')).json();
  assert.equal(state.sessions[0].feedback[0].text, 'Drop "basically".');
  assert.equal(state.drills[0].source, 'claude');
  assert.equal(state.coachNotes[0].text, 'Great week!');

  const summary = await callTool('get_practice_summary', { days: 7 });
  assert.equal(summary.unreviewedSessions, 0);
});

test('power words: duplicates are 409 over HTTP and an error over MCP', async () => {
  const word = makePowerWord({ word: 'nuance' });
  assert.equal((await api('PUT', `/api/power-words/${word.id}`, word)).status, 200);
  assert.equal((await api('PUT', '/api/power-words/x2', { ...word, id: 'x2' })).status, 409);
  const result = await mcp.callTool({ name: 'add_power_word', arguments: { word: 'Nuance', meaning: '', example: '' } });
  assert.equal(result.isError, true);
  assert.equal((await api('DELETE', `/api/power-words/${word.id}`)).status, 200);
  assert.equal((await api('DELETE', `/api/power-words/${word.id}`)).status, 200);
});

test('MCP exposes the rules resource and the review prompt', async () => {
  const resource = await mcp.readResource({ uri: 'articulate://rules' });
  assert.match(resource.contents[0].text, /Start with your bottom line/);
  const prompt = await mcp.getPrompt({ name: 'review_my_practice', arguments: { days: '7' } });
  assert.match(prompt.messages[0].content.text, /last 7 days/);
});

test('CORS: allowed origin gets headers and preflight passes; others get none', async () => {
  const preflight = await fetch(`${http.baseUrl}/api/state`, {
    method: 'OPTIONS',
    headers: {
      Origin: ALLOWED_ORIGIN,
      'Access-Control-Request-Method': 'PUT',
      'Access-Control-Request-Private-Network': 'true',
    },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), ALLOWED_ORIGIN);
  assert.match(preflight.headers.get('access-control-allow-headers'), /Authorization/);
  assert.equal(preflight.headers.get('access-control-allow-private-network'), 'true');

  const allowed = await fetch(`${http.baseUrl}/api/state`, { headers: { Origin: ALLOWED_ORIGIN, Authorization: `Bearer ${TOKEN}` } });
  assert.equal(allowed.headers.get('access-control-allow-origin'), ALLOWED_ORIGIN);
  const other = await fetch(`${http.baseUrl}/api/state`, { headers: { Origin: 'https://evil.example', Authorization: `Bearer ${TOKEN}` } });
  assert.equal(other.headers.get('access-control-allow-origin'), null);
});
