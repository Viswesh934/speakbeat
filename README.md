<p align="center">
  <img src="./public/og-image.jpg" alt="speakbeat" width="760" />
</p>

# speakbeat

A minimalist voice reading, dictation, and speaking pace studio for all ages. Open the app, enter your age once to tune difficulty, and practice directly in your browser with timed rounds and real audio feedback.

## What It Does

- **`words`** — Timed random word sprints on a 3-line lyrics-style stage (`15s`, `30s`, `60s`, or full). New words append seamlessly so you never run out before the timer ends.
- **`sentences`** — Timed reading sprints using real, naturally punctuated quotes with live word-by-word tracking and punctuation pause scoring.
- **`dictation`** — Hear a word, spell it aloud letter-by-letter (hands-free) or type it before the timer runs out.
- **`translate`** — Uses Chrome's built-in on-device `Translator` API (prompts a one-time local language pack download) to practice speaking translated words in Spanish, French, German, Hindi, Japanese, and Italian.
- **`quiz`** — Timed mix of audio-typed dictation and fill-in-the-blank rounds built dynamically from live words and quotes.
- **`sign`** — Hands-free timed **ASL** fingerspelling (A–Z vector hands) and **Morse** code (visual dots/dashes with Web Audio tones), including a clickable A–Z reference guide.
- **`meet`** — Quietly records **your microphone only** during Google Meet, Zoom, or desktop Teams calls, with an optional always-on-top floating mini recorder pill (Document Picture-in-Picture), and scores WPM, clarity, filler words, and flow.
- **`breath`** — Guided breathing timer (`4-4-4-4`, `4-7-8`, `4-2-6`) to steady pacing and voice projection before speaking.

## How It Works

1. **Live feedback in the browser**
   - Uses Web Audio API for the live waveform and Morse code tones.
   - Uses the browser's `SpeechRecognition` for live word tracking, hands-free dictation, sign decoding, and translation matching.
   - Uses `speechSynthesis` for clear pronunciation playback, kept mutually exclusive with recorded audio playback so they never talk over each other.
2. **Backend scoring & real-time sync (Convex + AssemblyAI)**
   - Recorded audio uploads to **Convex** file storage (`convex/runs.ts`).
   - A scheduled Node action (`convex/assemblyai.ts`) transcribes the audio via **AssemblyAI** with `disfluencies: true` and word-level timestamps.
   - Our shared alignment engine (`src/lib/alignment.ts`) computes WPM, accuracy/clarity, pace consistency, filler counts, and punctuation pause checks (expecting pauses after commas and full stops).
   - Results, pace charts, tricky-word banks, and scores sync back to the UI in real time.
3. **Monitoring (Sentry)**
   - Client-side `ErrorBoundary`, browser tracing, and pipeline breadcrumbs (`src/lib/sentry.ts`) activate when `VITE_SENTRY_DSN` is set.
4. **Offline-friendly content**
   - Zero hardcoded passage lists or external quote APIs: exercises are generated locally via `random-words` and `quotesy`, and ASL hand shapes are served statically from `public/asl/`.

## Tech Stack

- **Frontend:** React, TypeScript, Vite, Tailwind CSS v4
- **Backend & Storage:** Convex (schema, file storage, scheduled actions, real-time queries)
- **Speech Transcription:** AssemblyAI Node SDK
- **Observability:** Sentry (`@sentry/react`)
- **Generators & Assets:** `random-words`, `quotesy`, public-domain ASL A–Z SVGs (`jordestay/hello-world-asl`)

## Local Setup

```bash
git clone https://github.com/Viswesh934/speakbeat.git
cd speakbeat
npm install
```

Create `.env.local` from `.env.example`:

```env
VITE_CONVEX_URL=https://<your-deployment>.convex.cloud
VITE_SENTRY_DSN=
```

Initialize Convex and set your AssemblyAI key on the Convex backend (never in frontend env vars):

```bash
npx convex dev
npx convex env set ASSEMBLYAI_API_KEY <your_assemblyai_key>
```

Run the app:

```bash
npm run dev
```

## Production Build

```bash
npm run build
```

The static bundle outputs to `dist/` and can be hosted on Cloudflare Workers (Static Assets), Vercel, Netlify, or any static host. Make sure `VITE_CONVEX_URL` (and optionally `VITE_SENTRY_DSN`) are present when running `npm run build`.

## Browser Notes

- **Chrome / Edge (desktop)** are recommended for live `SpeechRecognition`, the floating Document Picture-in-Picture mini recorder, and the on-device `Translator` API used by `translate`.
- `meet` mode captures your microphone track only — it does not capture other participants' system/tab audio.

## License

MIT
