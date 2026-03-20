# AI Call Intelligence (MEAN-style)

End-to-end prototype: **upload audio → Whisper transcription → LLM structured analysis → MongoDB → Angular dashboards**.

Stack: **MongoDB**, **Node.js**, **Express**, **Angular** (modern Angular 19 — not AngularJS 1.x).

## Prerequisites

- Node.js 18+ (recommended: 20)
- MongoDB (local or Atlas)
- OpenAI API key with access to **Whisper** and **chat completions** (e.g. `gpt-4o-mini`)

## Security

- Copy `server/.env.example` to `server/.env` and set `OPENAI_API_KEY` and **`JWT_SECRET`** (long random string; e.g. `openssl rand -hex 32`).
- **Never commit real API keys.** If a key was pasted in chat or committed, **rotate it** in the OpenAI dashboard.

## Authentication

- **Register** — `POST /api/auth/register` `{ email, password, name? }` → JWT + user.
- **Login** — `POST /api/auth/login` `{ email, password }` → JWT + user.
- **Session** — `GET /api/auth/me` with `Authorization: Bearer <token>`.
- All **`/api/dashboard/*`** and **`/api/calls/*`** routes require a valid JWT.
- Calls are **scoped per user** (same audio file can exist for two different accounts).
- **UI:** visiting `/dashboard` without a token redirects to **`/login`**; with a token, `/login` and `/register` redirect to the dashboard.

### MongoDB migration note

If you ran an older version without `userId` on calls, drop the old collection or re-create the DB before starting:

```js
use call-intelligence
db.calls.drop()
```
</think>
<｜tool▁calls▁begin｜><｜tool▁call▁begin｜>
Shell

## Quick start

1. **MongoDB**

   ```bash
   docker compose up -d
   ```

   Or use your own `MONGODB_URI`.

2. **Backend**

   ```bash
   cd server
   npm install
   npm start
   ```

   **Auto-reload while editing:** `npm run dev` (uses [nodemon](https://nodemon.io/) to restart when files under `server/src/` or `server/.env` change).

   API: `http://localhost:4000` · Health: `GET /api/health`

   **If login returns `404` or `Cannot POST /api/auth/login`:** an old Node process is still bound to port 4000. Stop it (`pkill -f "server/src/index"` or find PID with `ss -tlnp | grep 4000`) and run `npm start` again from `server/`.

3. **Frontend**

   ```bash
   cd client
   npm install
   npx ng serve --open
   ```

   App: `http://localhost:4200`

   Development build replaces `environment.ts` with `environment.development.ts` so the API base is `http://localhost:4000/api`.

## Workflow

1. **Upload** — `POST /api/calls/upload` (multipart field `audio`, optional `agentName`).
2. **Idempotency** — same file (SHA-256) returns the existing call (`duplicate: true`).
3. **Async processing** — worker picks `pending` jobs: transcribe → analyze → `completed` / `failed`.
4. **Dashboard** — aggregates from completed calls.
5. **Individual call** — summary, sentiment, scores, questionnaire (Q1–Q15), keywords, actions, coaching, evidence quotes.

## Limits

- Whisper API file size **~25 MB** (enforced server-side).

### “Connection error.” when processing

That message comes from the OpenAI SDK when **the Node server cannot open a network connection** to `api.openai.com` (common on locked-down networks, wrong proxy, or no outbound HTTPS). It is **not** the same as an invalid API key (those are usually `401` / authentication errors).

On the machine running `server/`, check:

```bash
curl -sS -o /dev/null -w "%{http_code}" https://api.openai.com/v1/models -H "Authorization: Bearer $OPENAI_API_KEY"
```

If `curl` itself fails, fix network or set `HTTPS_PROXY` / system proxy before retrying the call in the UI (or use **Retry processing**).

Whisper uploads use an in-memory `File` body (not a streaming `ReadStream`) plus extra retries, which reduces **`read ECONNRESET`** drops on flaky links. Tune with `OPENAI_TIMEOUT_MS`, `OPENAI_MAX_RETRIES`, and `WHISPER_TRANSCRIBE_ATTEMPTS` in `server/.env` if needed.
- Talk-time split is **LLM-estimated** unless you add true diarization later.

## API highlights

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/dashboard/summary` | Main dashboard aggregates |
| GET | `/api/calls` | List + `q`, `sentiment`, `agent`, `status` |
| POST | `/api/calls/upload` | Upload audio |
| GET | `/api/calls/:id` | Call detail |
| GET | `/api/calls/:id/audio` | Stream original file |
| GET | `/api/calls/compare?ids=a,b` | Multi-call comparison |
| DELETE | `/api/calls/:id` | Remove call + file |

Audit trail: `AuditLog` collection for processing events.

## Compare view

Open: `/compare?ids=<callId1>,<callId2>` (IDs from the dashboard or call URLs).

## Optional next steps

- Redis + Bull for queues at scale
- Speaker diarization (e.g. pyannote / AssemblyAI) for real talk-time
- SSE/WebSocket for live job status instead of polling
