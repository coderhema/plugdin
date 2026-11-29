# Plugdin

Plugdin is an enterprise assistant that **carries out actions** — schedule a meeting, draft an email, append a row to a sheet, search Drive — and still answers questions from your own files. Every write waits for your approval. Nothing is sent until you press Approve. Emails are drafted only; Plugdin never sends them.

**Live demo:** [https://plugdin-ai.web.app](https://plugdin-ai.web.app)

Built for the [Firebase Hybrid AI Hackathon](https://firebasehybridaihackathon.devpost.com/) (2026). All model inference goes through [Firebase AI Logic](https://firebase.google.com/docs/ai-logic/hybrid-on-device-inference). Tool-calling plans run in the cloud (on-device Gemini Nano does not support function calling). On first visit you continue with Google or as a guest. Each person gets an isolated space on this device. Google action scopes stay optional: without **Connect Google**, actions run as a clearly labelled **Preview, not sent**.

## Agentic actions

1. **Ask for an action.** For example: “Schedule a meeting with the Lagos team Friday 10am and email them the agenda from policy.pdf.” Business and Personal workspaces include action starter chips.
2. **Plan.** Firebase AI Logic in the cloud proposes tool calls (`create_calendar_event`, `draft_email`, `append_sheet_row`, `create_sheet`, `search_drive`, `read_drive_doc`, plus local `create_task`, `create_note` and `summarize_file`). If the cloud planner is unavailable, a local heuristic plans the same tools.
3. **Confirm.** Each write shows a card with what, where and the details, and **Approve**, **Edit** and **Cancel**. Approve runs that step only.
4. **Run or preview.** With **Connect Google** (optional Firebase Auth Google sign-in and incremental OAuth scopes) the approved step calls Google’s REST APIs in the browser, using your access token. Without a connection, the same card runs as **Preview, not sent**. Results include links (Calendar event, Gmail draft, Sheet, Drive file). An Actions panel keeps a history.

Connect Google requests:

- `calendar.events`
- `gmail.compose` (drafts only — never send)
- `spreadsheets`
- `drive.readonly`

The access token is kept in memory only. After a reload you may need to click Reconnect Google before a live write.

**Confidential files** never leave this device for planning, embeddings or Google APIs unless you tick **Include a redacted excerpt** on the confirm card. The cloud planner is given file names only for Confidential documents, never their contents.

The app still works if you never connect Calendar or Gmail, and still answers ordinary questions from files you add.

## Accounts

On first visit, Plugdin offers **Continue with Google** or **Continue as guest** (Firebase Anonymous Authentication). Every account is keyed by its Firebase Auth uid. Chats, settings, scenario choice, the actions history, and uploaded documents (IndexedDB) belong to that uid on this browser. Signing in with Google from a guest **links** the anonymous account (`linkWithPopup`) so the same space carries over. Sign out starts a fresh guest.

Plugdin does **not** write user data to Cloud Firestore or Cloud Storage. Persistence is local to the browser. Confidential files stay on this device.

**Connect Google** is separate and still optional: it requests incremental Calendar, Gmail, Sheets and Drive scopes to run live actions. Disconnecting those scopes does not sign you out of your Plugdin account.

If you fork the project, deploy Authentication with `firebase.json` (`auth.providers.anonymous` and `auth.providers.googleSignIn`) using `firebase deploy --only auth`.

## Two use cases

On the first screen you pick how you will use Plugdin. The choice is saved in this browser, and you can switch it from the sidebar.

- **Business.** An enterprise assistant for your business: schedule meetings, draft email, update sheets, and answer from your files. Confidential documents stay on this device.
- **Personal.** A private assistant for your notes: set reminders, draft messages, keep tasks, and get answers on this device when it can run the model.

The fictional Okafor Freight workspace is optional. A low-key **Try a sample** link on the opening screen loads it if you want to look around first.

## How hybrid inference works

1. **Add files.** PDF (text), Word (.docx), CSV, TXT or Markdown. They are read in the browser (pdf.js, mammoth), split into passages of about 500–800 tokens with overlap, and stored in IndexedDB on this device. Adding a file does not upload it.
2. **Ask.** A BM25 search over those passages picks the relevant text. No embeddings and no network are used for retrieval. Short greetings and small talk skip retrieval and can be answered instantly on this device.
3. **Route.** `src/services/ai/router.ts` decides where a question runs, using your policy:
   - a short question, a few passages, and nothing too large → **on this device** (Gemini Nano through Firebase AI Logic);
   - long documents, many documents, or a browser that cannot run Nano → **cloud** (Gemini Flash Lite through Firebase AI Logic), and Plugdin asks first;
   - **Confidential** files never go to the cloud. If a job would need that, Plugdin stops and says why;
   - **Private mode** and a *device only* policy block anything that would leave the device.
4. **Actions** are planned with cloud function calling (or the local heuristic) and never execute a write without your approval.
5. **Answer with sources.** Question answers cite the file and page or part. The badge shows where the SDK says the answer actually ran (`response.inferenceSource`).

On-device inference needs desktop Chrome 139+ (or a Chromebook Plus) with Gemini Nano available. On a phone, non-Confidential questions go to the cloud after you agree.

`src/services/firebase/app.ts` initialises the shared Firebase app (Auth and AI Logic). App Check can be initialised with reCAPTCHA Enterprise when a site key (or a localhost debug token) is set. With neither, App Check is skipped and calls go out unattested, which only works while the Firebase project does not enforce App Check.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # router, retrieval, ingest, actions and service tests (no network)
npm run build      # type-checks, then writes ./dist
```

### Modes

| Mode | When | What you get |
|---|---|---|
| **Live** | Firebase variables set in `.env.local` | Real Firebase AI Logic hybrid inference, plus live Google actions after Connect Google |
| **Demo** | No config, or `?demo=1` | Scripted sample workspace (Okafor Freight). No model is called. Actions still plan and can be previewed. |
| **Extractive check** | `?engine=extractive` | Real ingest, retrieval and routing; answers are quoted passages, not a model. For checking the pipeline without Firebase. |

### Firebase setup (live mode)

1. Create a Firebase project, add a Web app, and enable **Firebase AI Logic** (Gemini Developer API).
2. In **App Check**, register the web app with **reCAPTCHA Enterprise**. Enforce it for Firebase AI Logic when you are ready.
3. Copy `.env.example` to `.env.local` and fill the values. `.env.local` is gitignored and must not be committed.
4. For local development, set `VITE_APPCHECK_DEBUG_TOKEN=true`, open the app on `localhost`, copy the debug token the SDK prints in the console, and register it under App Check → Manage debug tokens. The token is only read on `localhost`. Never put one in a deployed build.

The Firebase web `apiKey` in the client config is a public identifier for the project, not a secret, but App Check debug tokens, service account keys and `.env.local` values are secrets and must stay out of the repo.

### Connect Google (required for live actions)

Google sign-in and guest accounts use Firebase Authentication. On `plugdin-ai` the Google and Anonymous providers are enabled via `firebase.json`. If a fork is missing a provider, Connect Google or Continue as guest will fail until it is enabled.

1. Open [Firebase Authentication](https://console.firebase.google.com/project/plugdin-ai/authentication) for project `plugdin-ai`.
2. If you see **Get started**, click it to enable Authentication.
3. Open **Sign-in method**, enable **Google**, set a project support email, and save.
4. Under **Settings → Authorized domains**, confirm `plugdin-ai.web.app`, `plugdin-ai.firebaseapp.com` and `localhost` are listed.
5. Open the [OAuth consent screen](https://console.cloud.google.com/apis/credentials/consent?project=plugdin-ai). If the app is in External testing, add the Google account you will sign in with as a test user. Confirm the scopes above are allowed.
6. Reload [https://plugdin-ai.web.app](https://plugdin-ai.web.app), click **Connect Google**, and accept the permissions.

Calendar and Gmail APIs are already enabled on `plugdin-ai` (unauthenticated probes return OAuth-required errors, not `SERVICE_DISABLED`). Sheets and Drive probes returned `PERMISSION_DENIED` / `ACCESS_DENIED` (“Permission denied on the service”) rather than `SERVICE_DISABLED`, which usually means the API is on but the web API key cannot call it. If a live, signed-in call later reports `SERVICE_DISABLED`, enable the API in the library:

- [Calendar API](https://console.developers.google.com/apis/api/calendar-json.googleapis.com/overview?project=plugdin-ai)
- [Gmail API](https://console.developers.google.com/apis/api/gmail.googleapis.com/overview?project=plugdin-ai)
- [Sheets API](https://console.developers.google.com/apis/api/sheets.googleapis.com/overview?project=plugdin-ai)
- [Drive API](https://console.developers.google.com/apis/api/drive.googleapis.com/overview?project=plugdin-ai)

### Deploy to Firebase Hosting

```bash
npm run build
npx firebase-tools login
npx firebase-tools use <your-project-id>
npx firebase-tools deploy --only hosting
```

`firebase.json` serves `dist/` with an SPA rewrite and no-cache on `sw.js`. The service worker caches the app shell so the on-device path keeps working offline.

## Tech stack

- React 19, TypeScript and Vite, with Tailwind CSS 4
- Firebase JS SDK (AI Logic hybrid inference, Auth for guest and Google accounts, and optional App Check)
- Google Calendar, Gmail, Sheets and Drive REST APIs, called in the browser with the user’s OAuth token
- pdf.js and mammoth for in-browser PDF and Word (.docx) text, BM25 retrieval, per-account IndexedDB for on-device storage
- Firebase Hosting for the static build
- A small zero-dependency Node stdio MCP server you can download from the MCP panel

## What is real and what is not yet

**Real:** agentic action planning (cloud function calling with a local heuristic fallback), human-in-the-loop confirm cards, dry-run previews when Google is not connected, live Google writes after Connect Google and Approve (Calendar events, Gmail drafts only, Sheets, Drive search/read), local tasks and notes, short greetings and small talk, file reading and storage on this device (PDF, Word .docx, CSV, TXT, Markdown), chunking (~500–800 tokens with overlap) into IndexedDB, BM25 retrieval, citations, routing and the Confidential / Private / device-only rules, Firebase AI Logic hybrid calls, per-answer origin badge, and an offline app shell. App Check is wired in code, but has not been verified against a project that enforces it. The Firebase AI Logic web SDK does not yet expose embeddings, so retrieval is local BM25. Confidential file text is never sent off-device for indexing, embedding or Google APIs unless you explicitly approve a redacted excerpt.

**Not yet:** auto-sending email (by design), Excel files (the UI says so and suggests CSV), older `.doc` Word files, images and scanned PDFs (no OCR), shared cloud workspaces and hosted API keys (the Team, API key and MCP access-key screens are interface mock-ups; each signed-in user still has a private local space), and webhook tools (the test console does not call your URL). The older Connections list may still show preview tiles; use **Connect Google** for live Calendar, Gmail, Sheets and Drive.

## Local MCP server download

The MCP panel can download `plugdin-mcp-<company>.zip`: a zero-dependency Node 18+ stdio MCP server (`src/mcp/server.mjs`), the workspace’s passages and rules as `knowledge.json`, a README, and setup files for Claude Desktop, Cursor and VS Code. Tools include `get_rules`, `list_files`, `search_knowledge` and `read_file`. Confidential files are never written to the bundle, because an MCP app sends tool output to its own model, which is usually in the cloud. A device-only policy disables the download. `npm test` builds the bundle, checks it is a valid zip with no Confidential text, and drives the extracted server over stdio.

## Layout

```
src/services/firebase/    shared Firebase app init (Auth + AI Logic + App Check)
src/services/google/      optional Google sign-in and REST helpers
src/services/actions/     tool declarations, planner, redaction, executor
src/services/ai/          router, prompts, HybridAiService, Firebase + extractive backends, demo MockAiService
src/services/knowledge/   ingest (pdf/docx/csv/txt), chunking, BM25, IndexedDB store
src/sample/               text behind the sample workspace
src/mcp/                  downloadable local MCP server
src/__tests__/            vitest
```

## Licence

MIT. See [LICENSE](LICENSE). Copyright © 2026 Tolulope Olugbemi.
