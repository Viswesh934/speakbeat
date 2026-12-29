# Hackathon log

- **Project:** speakbeat
- **Event:** Build Break
- **What it does:** Clean voice reading and meeting pace studio for all ages, with live word-by-word tracking, AssemblyAI filler-word detection, pace charts, click-to-jump audio playback, pronunciation hints, and a floating mini recorder for desktop/browser calls.
- **Live app:** https://speakbeat.sigireddyviswesh.workers.dev
- **Repo:** https://github.com/Viswesh934/speakbeat
- **Frontend:** Other (Cloudflare Workers Static Assets)
- **Convex deployment:** https://energetic-emu-475.eu-west-1.convex.cloud
- **Components:** none
- **Partner stack:** convex, assemblyai, sentry
- **Convex features:** schema, tables, indexes, queries, mutations, internal mutations, internal actions, scheduled functions, file storage, realtime queries
- **Auth:** none
- **AI models:** none
- **Started:** 2026-12-28T17:27:00Z
- **Last updated:** 2026-12-29T17:25:00Z

## Partner evidence

- **Convex:** schema, file storage, scheduled transcription action, realtime queries and mutations (`convex/schema.ts`, `convex/runs.ts`, `convex/assemblyai.ts`, `src/main.tsx`)
- **AssemblyAI:** SDK transcription action with `disfluencies: true` and word-level timestamps (`convex/assemblyai.ts`, `package.json`; `ASSEMBLYAI_API_KEY` set on Convex dev deployment `energetic-emu-475`)
- **Sentry:** browser tracing, React `ErrorBoundary`, error capture and pipeline breadcrumbs (`src/lib/sentry.ts`, `src/main.tsx`, `src/App.tsx`; project `wysbryx-technologies-private-l/monkeyspeak`, DSN set locally in `.env.local` and excluded from Git; verification issue `MONKEYSPEAK-1` confirmed)

## Log

### 2026-12-28 - initial build
Built `speakbeat` with Vite, React, TypeScript, and Tailwind CSS v4. Added an age-based entry prompt, dark studio UI, default 30s session timer, live word-by-word SpeechRecognition tracking, offline exercise generators (`random-words` and `txtgen` with capped length), custom passage modal (single paragraph, max 80 words), unscripted `meet` mode recording mic-only audio, an always-on-top Document Picture-in-Picture mini recorder pill, PWA manifest/icon, mutually exclusive audio playback vs. TTS pronunciation coaching, and selective icon polish (`src/App.tsx`, `src/data/passages.ts`, `src/lib/alignment.ts`, `src/lib/miniRecorder.ts`, `src/lib/pronunciation.ts`, `src/components/ResultsView.tsx`, `src/components/TopBar.tsx`, `src/components/WaveformRecorder.tsx`, `src/components/CustomPassageModal.tsx`, `src/components/LeaderboardModal.tsx`). Wired Convex storage/scheduler (`convex/schema.ts`, `convex/runs.ts`), AssemblyAI Node action (`convex/assemblyai.ts`), and Sentry React monitoring (`src/lib/sentry.ts`, `src/main.tsx`). Confirmed live AssemblyAI meeting scoring on dev deployment `energetic-emu-475` and verified Sentry issue `MONKEYSPEAK-1`.
