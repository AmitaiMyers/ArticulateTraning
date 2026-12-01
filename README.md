# Articulate Training 🎙️🦆

A Progressive Web App for speaking English clearly. It is connected to Claude through MCP, so Claude can coach you on your real practice sessions.

## The rules it trains

1. **Start with your bottom line.** Know your point before you speak, and say it first.
2. **Use simple, clear language.** No complex language or big words.
3. **Give them the shape of what is coming.** Tell the listener the structure up front.

Practice ideas: explain it to a rubber duck 🦆, and start using important words you know but don't use often 💎.

## Practice modes

| Mode | What you do | What the app checks |
|---|---|---|
| 🎧 **Shadowing** | Listen to a model sentence (adjustable speed, accent and voice), then repeat it, or speak along with it. Hide the text for blind shadowing. | Word-by-word match (0–100%), your pace compared with the voice, playback of your own recording |
| 🎯 **Point first** | Answer a question in 3 recorded steps: bottom line → shape → explanation. Optional 15 s think time. | Bottom line is one short sentence, signpost words ("two reasons", "first…"), big words with simpler alternatives, fillers, pace, power words |
| 🦆 **Rubber duck** | Explain a topic out loud to a duck. It bobs with your voice and interrupts with questions ("What's your main point?"). | Fillers, big words, pace, power words, your honest self-check against the 3 rules |
| 💎 **Power-word vault** | Save words you know but rarely use. Your 3 least-used words become today's targets and light up when you say them. | How often each word was actually used in your sessions |

Plus **Progress** (streak, averages, trends, full history) and **Settings** (accent, voice, speed, recording, sync, export).

## How it fits together

```
 Browser PWA (public/)                     Claude (Claude Code / Claude Desktop)
  ├─ speech recognition, TTS, recording          │  MCP over stdio
  ├─ local cache + offline outbox                │
  │        │ HTTP /api (sync)                    ▼
  ▼        ▼                               server/mcp.js
 server/server.js ──── data/store.json ──── (tools, prompt, resource)
```

- **The app works offline.** Every change is saved on the device first, queued, and synced when the server can be reached. The pill in the header shows the sync status.
- **`data/store.json`** is the single source of truth. It holds sessions, drills, power words and coach notes. It is git-ignored.
- **Metrics are never stored.** They are computed from your transcripts by `public/js/shared/analysis.js`, which both the app and the MCP server use, so the app and Claude always see the same numbers.
- **Audio recordings stay in the browser's memory** and are never uploaded. Only transcripts are synced.

## Run it

Requires Node 20+.

```bash
npm install
npm start          # → http://127.0.0.1:5173
```

Open it in **Chrome, Edge or Safari**, which have built-in speech recognition. In Firefox you type what you said instead. To install it as an app, use the browser's "Install app" or "Add to Home Screen".

| Env var | Default | Purpose |
|---|---|---|
| `PORT` | `5173` | HTTP port |
| `HOST` | `127.0.0.1` | Set `0.0.0.0` to reach it from other devices |
| `ARTICULATE_DATA` | `data/store.json` | Store file (use the same value for the MCP server) |
| `ARTICULATE_TOKEN` | *(none)* | If set, the API requires `Authorization: Bearer <token>`. Enter it in the app under Settings. |
| `ARTICULATE_CORS_ORIGINS` | `https://amitaimyers.github.io` | Comma-separated websites allowed to call the API, such as the GitHub Pages copy of the app. Set `""` to disable. |

### Using it on your phone

Browsers only allow the microphone and service workers over **HTTPS** (or `localhost`), so `http://192.168.x.x:5173` will **not** work for speaking practice. Put HTTPS in front of the server instead, for example:

```bash
ARTICULATE_TOKEN=pick-a-secret npm start
# then, in another terminal, one of:
tailscale serve 5173                              # private to your tailnet
cloudflared tunnel --url http://localhost:5173    # public URL — keep the token set!
```

## Hosted app (GitHub Pages)

Every push to `main` runs the tests and publishes `public/` to **https://amitaimyers.github.io/ArticulateTraning/** through `.github/workflows/deploy-pages.yml`.

**One-time setup:** go to repo **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**. Then re-run the workflow from the Actions tab, or push to `main`.

On its own, the hosted copy is **local-only**: practice is saved in that browser. To connect it to Claude:

1. Run `npm start` on your computer. It already allows requests from the Pages site.
2. In the app, open **Settings → Sync server URL** and enter:
   - `http://localhost:5173` when using the app on the same computer (Chrome or Edge), or
   - an `https://` tunnel URL (Tailscale or Cloudflare, see below) from your phone. Also set `ARTICULATE_TOKEN`.
3. Changes made while offline or before the URL was set stay queued and sync once the server is reachable.

## iPhone

1. Open **https://amitaimyers.github.io/ArticulateTraning/** in **Safari**, tap **Share → Add to Home Screen**, and open it from the new icon.
2. Allow the microphone when asked. iOS may ask again each time you open the app.
3. Turn on keyboard dictation: **iOS Settings → General → Keyboard → Enable Dictation**.

How speech works on iPhone:
- **Speech recognition:** the app tries Safari's speech recognition first. iOS often blocks it inside Home Screen apps. When that happens, the app switches to **keyboard dictation** on its own and remembers it. Tap the box, tap 🎙 on the keyboard, speak, then tap **✓ Done**. If recognition starts but doesn't hear you, tap **"Not hearing you? Use keyboard dictation"**. You can choose either mode in **Settings → How to capture your words**.
- **Turned off on iPhone:** iOS lets only one thing use the microphone (or play sound) while it listens. So voice playback recording, shadow-along, the duck's voice meter, and quacks while listening are all off on iPhone. Shadowing becomes listen first, then repeat.
- **Separate storage:** the Home Screen app keeps its own data, separate from the Safari tab. To sync with Claude, set a sync server URL using an `https://` tunnel. `localhost` doesn't work from a phone.

## Connect Claude (MCP)

`server/mcp.js` is a stdio MCP server that reads and writes the same store.

**Claude Code:** open this folder. `.mcp.json` registers the `articulate-training` server automatically; approve it when asked. Then say:

> Review my speaking practice

or run the prompt `/mcp__articulate-training__review_my_practice 7`.

**Claude Desktop:** add this to `claude_desktop_config.json`, using absolute paths:

```json
{
  "mcpServers": {
    "articulate-training": {
      "command": "node",
      "args": ["/path/to/ArticulateTraning/server/mcp.js"]
    }
  }
}
```

The MCP server reads the file directly, so the HTTP server doesn't need to be running for Claude. The app picks up Claude's changes on its next sync (when it opens, when it comes back into view, or when you tap the sync pill).

### What Claude can do

| Tool | Effect |
|---|---|
| `get_practice_summary` | Streak, sessions per mode, average shadowing score, words per minute, fillers per 100 words, bottom-line-first rate, power-word usage, trends |
| `list_sessions` / `get_session` | Read your sessions: transcripts, bottom-line/shape/explanation parts, self-checks, computed metrics |
| `add_session_feedback` | Coaching appears under that session and on Home |
| `add_drill` | A new shadowing sentence, point-first question or duck topic appears under **Your drills** |
| `add_power_word` | Adds a word to your vault |
| `post_coach_note` | A note pinned to the top of Home |
| `list_drills` / `list_power_words` | Read what's assigned |

Also included: the **prompt** `review_my_practice` (a full coaching pass) and the **resource** `articulate://rules`.

## Develop

```bash
npm test     # unit tests + HTTP/MCP integration tests + service-worker precache check
```

```
public/            the PWA (vanilla JS ES modules, no build step)
  js/shared/       content, analysis, stats, mutations — shared with the server
  js/views/        one module per screen
  sw.js            offline cache (update APP_SHELL when adding files; a test enforces it)
server/
  server.js        static files + sync API
  mcp.js           MCP server for Claude
  store.js         JSON file store (atomic writes)
  schemas.js       zod validation for everything written
test/
```

To add or change rules, sentences, questions, duck topics, the big-word list or suggested power words, edit `public/js/shared/content.js`.
