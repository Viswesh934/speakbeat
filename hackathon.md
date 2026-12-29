# Hackathon log

- **Project:** speakbeat
- **Event:** Build Break
- **What it does:** Voice reading, dictation, ASL/Morse sign, Chrome on-device translation, quiz, breathing warmup, and mic-only meeting pace studio with live word tracking, punctuation pause checks, and real-time audio scoring.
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
- **Last updated:** 2026-12-29T17:51:00Z

## Partner evidence

- **Convex:** schema, file storage, scheduled transcription action, realtime queries and mutations (`convex/schema.ts`, `convex/runs.ts`, `convex/assemblyai.ts`, `src/main.tsx`)
- **AssemblyAI:** SDK transcription action with `disfluencies: true` and word-level timestamps (`convex/assemblyai.ts`, `package.json`; `ASSEMBLYAI_API_KEY` set on Convex dev deployment `energetic-emu-475`)
- **Sentry:** browser tracing, React `ErrorBoundary`, error capture, and pipeline breadcrumbs (`src/lib/sentry.ts`, `src/main.tsx`, `src/App.tsx`; DSN set locally in `.env.local`, excluded from Git; verification issue `MONKEYSPEAK-1` confirmed)

## Log

### 2026-12-29 - 9533aec
Built `speakbeat` with Vite, React, TypeScript, and Tailwind CSS v4. Added age-based onboarding, live waveform recorder, word-by-word `SpeechRecognition` tracking, unscripted `meet` mode with a floating Document Picture-in-Picture mini recorder, PWA manifest, mutually exclusive audio vs. TTS pronunciation playback, and backend scoring via Convex file storage and a scheduled AssemblyAI Node action (`convex/schema.ts`, `convex/runs.ts`, `convex/assemblyai.ts`, `src/App.tsx`, `src/lib/alignment.ts`, `src/lib/miniRecorder.ts`, `src/components/ResultsView.tsx`). Wired Sentry monitoring (`src/lib/sentry.ts`, `src/main.tsx`).

### 2026-12-29 - 85b548f
Removed hardcoded passages and swapped `txtgen` for `quotesy` (`src/data/passages.ts`). Added real punctuation pause scoring from word timestamps (`src/lib/alignment.ts`, `src/components/ResultsView.tsx`), timed hands-free `dictation`, Chrome on-device `translate`, `quiz`, and `breath` modes (`src/components/DictationView.tsx`, `src/components/TranslateView.tsx`, `src/components/QuizView.tsx`, `src/components/BreathView.tsx`), plus `sign` mode with 26 ASL hand SVGs, Web Audio Morse tones, and an A–Z guide (`public/asl/`, `src/lib/morse.ts`, `src/components/SignView.tsx`). Upgraded the reading stage to a 3-line lyrics view with `activeTextRef` so extended timed rounds score the full text (`src/App.tsx`).

### 2026-12-29 - e2284ff
Added the Open Graph app banner (`public/og-image.jpg`), carbon-amber favicon (`public/speakbeat-icon.svg`), and generic `README.md`. Refined layout to full desktop width with a footer theme selector (`carbon` default, `vicara`, `slate`, `paper`), underlined primary mode tabs with `More` dropdown, compact timer pill, brightened read-ahead line, live-only waveform, and continuous mic + missed-word review + partial bulb hint in `sign`/`morse` (`src/index.css`, `src/components/TopBar.tsx`, `src/components/WaveformRecorder.tsx`, `src/components/SignView.tsx`, `src/App.tsx`). Deployed frontend static assets to Cloudflare Workers at https://speakbeat.sigireddyviswesh.workers.dev.
