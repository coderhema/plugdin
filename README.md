# Plugdin

Ask questions of your own business files. Plugdin shows, on every answer, whether it was worked out **on this device** or **in the cloud**, and lets the owner decide what is allowed to leave the device.

**Live demo:** [https://plugdin-ai.web.app](https://plugdin-ai.web.app)

Built for the [Firebase Hybrid AI Hackathon](https://firebasehybridaihackathon.devpost.com/) (2026). All model inference goes through [Firebase AI Logic](https://firebase.google.com/docs/ai-logic/hybrid-on-device-inference) so the app can run on-device when Gemini Nano is available and fall back to the cloud when it is not.

## Two use cases

On the first screen you pick how you will use Plugdin. The choice is saved in this browser, and you can switch it from the sidebar.

- **Business.** Set up your business, its documents, FAQs and policies. The assistant answers staff or customer questions from those files. Confidential documents stay on this device.
- **Personal.** Keep your own notes and documents, and get private answers on this device when it can run the model. Mark sensitive notes as Confidential so they never go to the cloud.

Both use cases still send every model call through Firebase AI Logic hybrid inference. No other model provider is used.

The fictional Okafor Freight workspace is optional. A low-key **Try a sample** link on the opening screen loads it if you want to look around first. The app works fully without it: your own setup starts with no sample files.

## How hybrid inference works

1. **Add files.** PDF (text), CSV, TXT or Markdown. They are read in the browser (pdf.js for PDFs), split into passages and stored in IndexedDB on this device. Adding a file does not upload it.
2. **Ask.** A BM25 search over those passages picks the relevant text. No embeddings and no network are used for retrieval.
3. **Route.** `src/services/ai/router.ts` decides where the job runs, using your policy:
   - a short question, a few passages, and nothing too large → **on this device** (Gemini Nano through Firebase AI Logic);
   - long documents, many documents, or a browser that cannot run Nano → **cloud** (Gemini Flash Lite through Firebase AI Logic), and Plugdin asks first;
   - **Confidential** files never go to the cloud. If a job would need that, Plugdin stops and says why;
   - **Private mode** and a *device only* policy block anything that would leave the device.
4. **Answer with sources.** The prompt contains only the selected passages. The reply cites the file and page or row. The badge shows where the SDK says the answer actually ran (`response.inferenceSource`), not only where we planned it.

On-device inference needs desktop Chrome 139+ (or a Chromebook Plus) with Gemini Nano available. On a phone the device status shows that on-device AI is unavailable, and non-Confidential jobs go to the cloud after you agree.

`src/services/ai/firebaseBackend.ts` is the only file that imports Firebase. Three model instances share one `getAI` call:

- `InferenceMode.PREFER_ON_DEVICE` with a cloud model, used only when the policy, Private mode and file labels all allow a silent fallback;
- `ONLY_ON_DEVICE` otherwise;
- `ONLY_IN_CLOUD` for jobs the router sent to the cloud after consent.

App Check can be initialised with reCAPTCHA Enterprise before the first model call when a site key (or a localhost debug token) is set. With neither, App Check is skipped and calls go out unattested, which only works while the Firebase project does not enforce App Check.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # router, retrieval, ingest and service tests (no network)
npm run build      # type-checks, then writes ./dist
```

### Modes

| Mode | When | What you get |
|---|---|---|
| **Live** | Firebase variables set in `.env.local` | Real Firebase AI Logic hybrid inference |
| **Demo** | No config, or `?demo=1` | Scripted sample workspace (Okafor Freight). No model is called. |
| **Extractive check** | `?engine=extractive` | Real ingest, retrieval and routing; answers are quoted passages, not a model. For checking the pipeline without Firebase. |

### Firebase setup (live mode)

1. Create a Firebase project, add a Web app, and enable **Firebase AI Logic** (Gemini Developer API).
2. In **App Check**, register the web app with **reCAPTCHA Enterprise**. Enforce it for Firebase AI Logic when you are ready.
3. Copy `.env.example` to `.env.local` and fill the values. `.env.local` is gitignored and must not be committed.
4. For local development, set `VITE_APPCHECK_DEBUG_TOKEN=true`, open the app on `localhost`, copy the debug token the SDK prints in the console, and register it under App Check → Manage debug tokens. The token is only read on `localhost`. Never put one in a deployed build.

The Firebase web `apiKey` in the client config is a public identifier for the project, not a secret, but App Check debug tokens, service account keys and `.env.local` values are secrets and must stay out of the repo.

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
- Firebase JS SDK (AI Logic hybrid inference and optional App Check)
- pdf.js and mammoth for in-browser PDF and Word (.docx) text, BM25 retrieval, IndexedDB for on-device storage
- Firebase Hosting for the static build
- A small zero-dependency Node stdio MCP server you can download from the MCP panel

## What is real and what is not yet

**Real:** short greetings and small talk (answered instantly, no file search), file reading and storage on this device (PDF, Word .docx, CSV, TXT, Markdown), chunking (~500–800 tokens with overlap) into IndexedDB, BM25 retrieval of the top-k chunks into the prompt, on-answer citations (file name and page or part), routing and the Confidential / Private / device-only rules, Firebase AI Logic hybrid calls (verified live: cloud answers, SDK-reported origin badge, citations), per-answer origin badge, and an offline app shell. App Check is wired in code, but has not been verified against a project that enforces it. The Firebase AI Logic web SDK does not yet expose embeddings, so retrieval is local BM25. Confidential file text is never sent off-device for indexing or embedding.

**Not yet:** Excel files (the UI says so and suggests CSV), older `.doc` Word files, images and scanned PDFs (no OCR), Drive / Email / Website connectors (shown as previews), team accounts and hosted API keys (the Team, API key and MCP access-key screens are interface mock-ups), and webhook tools (the test console does not call your URL).

## Local MCP server download

The MCP panel can download `plugdin-mcp-<company>.zip`: a zero-dependency Node 18+ stdio MCP server (`src/mcp/server.mjs`), the workspace's passages and rules as `knowledge.json`, a README, and setup files for Claude Desktop, Cursor and VS Code. Tools include `get_rules`, `list_files`, `search_knowledge` and `read_file`. Confidential files are never written to the bundle, because an MCP app sends tool output to its own model, which is usually in the cloud. A device-only policy disables the download. `npm test` builds the bundle, checks it is a valid zip with no Confidential text, and drives the extracted server over stdio.

## Layout

```
src/services/ai/          router, prompts, HybridAiService, Firebase + extractive backends, demo MockAiService
src/services/knowledge/   ingest (pdf/docx/csv/txt), chunking, BM25, IndexedDB store
src/sample/               text behind the sample workspace
src/mcp/                  downloadable local MCP server
src/__tests__/            vitest
```

## Licence

MIT. See [LICENSE](LICENSE). Copyright © 2026 Tolulope Olugbemi.
