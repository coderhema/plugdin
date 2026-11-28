# Plugdin

Ask questions of your own business files. Plugdin shows, on every answer, whether it was worked out **on this device** or **in the cloud**, and lets the owner decide what is allowed to leave the device.

Built for the Firebase Hybrid AI Hackathon 2026. Chrome web app: React + TypeScript + Vite, static build, Firebase Hosting.

## How it works

1. **Add files.** PDF (text), CSV, TXT, Markdown. They are read in the browser (pdf.js for PDFs), split into passages and stored in IndexedDB on this device. Nothing is uploaded when you add a file.
2. **Ask.** A BM25 search over those passages picks the relevant text (no embeddings, no network).
3. **Route.** `src/services/ai/router.ts` decides where the job runs, using your policy:
   - short question, few passages, nothing too big → **on device** (Gemini Nano through Firebase AI Logic);
   - long documents, many documents, or a device that can't run the model → **cloud** (Gemini Flash through Firebase AI Logic), and Plugdin asks first;
   - **Confidential** files never go to the cloud. If a job would need it, Plugdin stops and says why;
   - **Private mode** and a *device only* policy block anything that would leave the device.
4. **Answer with sources.** The prompt contains only the selected passages. The reply cites file and page/row. The badge shows where the SDK says the answer really ran (`response.inferenceSource`), not where we planned it.

## Firebase AI Logic and App Check

- `src/services/ai/firebaseBackend.ts` is the only file that imports Firebase. Three models share one `getAI` instance:
  - `InferenceMode.PREFER_ON_DEVICE` with a cloud model, used only when the policy, Private mode and file labels all allow a silent fallback;
  - `ONLY_ON_DEVICE` otherwise;
  - `ONLY_IN_CLOUD` for jobs the router sent to the cloud after consent.
- App Check is initialised with `ReCaptchaEnterpriseProvider` before the first model call when a site key (or a localhost debug token) is set. With neither, App Check is skipped and calls go out unattested, which only works while the project does not enforce App Check. Set a key before you submit: the hackathon requires App Check.
- On-device inference needs desktop Chrome 139+ (or a Chromebook Plus) with Gemini Nano available. On a phone the device status shows "unavailable" and non-Confidential jobs go to the cloud after you agree.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # router, retrieval, ingest, service tests (no network)
npm run build      # type-checks, then writes ./dist
```

### Modes

| Mode | When | What you get |
|---|---|---|
| **Live** | Firebase variables set in `.env.local` | Real Firebase AI Logic hybrid inference |
| **Demo** | No config, or `?demo=1` | Scripted sample workspace (Okafor Freight). No model is called. Footer says "Demo data". |
| **Extractive check** | `?engine=extractive` | Real ingest, retrieval and routing; answers are quoted passages, not a model. For checking the pipeline without Firebase. |

### Firebase setup (live mode)

1. Create a Firebase project, add a Web app, and enable **Firebase AI Logic** (Gemini Developer API).
2. In **App Check**, register the web app with **reCAPTCHA Enterprise** and enforce it for Firebase AI Logic.
3. Copy `.env.example` to `.env.local` and fill the values.
4. For local development, set `VITE_APPCHECK_DEBUG_TOKEN=true`, open the app on `localhost`, copy the debug token the SDK prints in the console, and register it under App Check → Manage debug tokens. The token is only read on `localhost`. Never put one in a deployed build. Never commit `.env*`.

### Deploy to Firebase Hosting

```bash
npm run build
npx firebase-tools login
npx firebase-tools use <your-project-id>
npx firebase-tools deploy --only hosting
```

`firebase.json` serves `dist/` with an SPA rewrite and no-cache on `sw.js`. The service worker caches the app shell so the on-device path keeps working offline.

## What is real and what is not yet

Real: file reading and storage on device, BM25 retrieval, routing and the Confidential/Private/device-only rules, Firebase AI Logic hybrid calls (verified live against a real project on localhost: cloud answer, SDK-reported origin badge, citations) and App Check wiring (not yet verified against an enforced project), per-answer origin badge, offline app shell.

Not yet: Excel and Word files (the UI says so and suggests CSV or PDF), scanned PDFs (no OCR), Drive/Email/Website connectors (shown as previews), team accounts and API keys (the Team, API key and MCP screens are interface mock-ups), webhook tools (the test console does not call your URL).

## Layout

```
src/services/ai/          router, prompts, HybridAiService, Firebase + extractive backends, demo MockAiService
src/services/knowledge/   ingest (pdf/csv/txt), chunking, BM25, IndexedDB store
src/sample/               text behind the sample workspace
src/__tests__/            vitest
```

Licence: Apache-2.0 (see LICENSE).

## Local MCP server download

The MCP panel's last section downloads `plugdin-mcp-<company>.zip`: a zero-dependency Node 18+ stdio MCP server
(`src/mcp/server.mjs`), the workspace's passages and rules as `knowledge.json`, a README, and setup files for
Claude Desktop, Cursor and VS Code. Tools: `get_rules`, `list_files`, `search_knowledge`, `read_file`, plus any
knowledge-handler custom tools. Confidential files are never written to the bundle (an MCP app sends tool output to
its own, usually cloud, model); `PLUGDIN_MAX_SENSITIVITY=open` limits it to Open files. A device-only policy disables the
download. Tests (`npm test`) build the bundle, check it is a valid zip with no Confidential text, and drive the
extracted server over stdio.
