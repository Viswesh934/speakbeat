import * as Sentry from '@sentry/react';
import { ConvexProvider, ConvexReactClient, useMutation, useQuery } from 'convex/react';
import { anyApi } from 'convex/server';
import { StrictMode, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App, { type ConvexBridge } from './App';
import './index.css';
import { initSentry } from './lib/sentry';
import type { SpeakRun } from './types';

initSentry();

const convexUrl = import.meta.env.VITE_CONVEX_URL as string | undefined;
const api = anyApi;

function mapDocToRun(doc: Record<string, unknown>): SpeakRun {
  return {
    id: String(doc._id),
    shareCode: String(doc.shareCode),
    displayName: String(doc.displayName),
    audience: doc.audience as 'kids' | 'adults',
    category: String(doc.category),
    sessionLength: String(doc.sessionLength),
    passageTitle: String(doc.passageTitle),
    targetText: String(doc.targetText),
    status: doc.status as SpeakRun['status'],
    source: doc.source as 'live' | 'demo',
    audioUrl: (doc.audioUrl as string | null | undefined) ?? null,
    transcriptText: doc.transcriptText as string | undefined,
    words: doc.words as SpeakRun['words'],
    fillers: doc.fillers as SpeakRun['fillers'],
    paceSeries: doc.paceSeries as SpeakRun['paceSeries'],
    trickyWords: doc.trickyWords as string[] | undefined,
    wpm: doc.wpm as number | undefined,
    rawWpm: doc.rawWpm as number | undefined,
    accuracy: doc.accuracy as number | undefined,
    consistency: doc.consistency as number | undefined,
    durationSec: doc.durationSec as number | undefined,
    matchedCount: doc.matchedCount as number | undefined,
    substitutedCount: doc.substitutedCount as number | undefined,
    skippedCount: doc.skippedCount as number | undefined,
    errorMessage: doc.errorMessage as string | undefined,
    createdAt: Number(doc.createdAt ?? Date.now()),
  };
}

function ConvexConnectedApp() {
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const recentRuns = useQuery(api.runs.listRecentRuns, { limit: 30 }) ?? [];
  const trickyKids = useQuery(api.runs.listTrickyWords, { audience: 'kids', limit: 12 }) ?? [];
  const trickyAdults = useQuery(api.runs.listTrickyWords, { audience: 'adults', limit: 12 }) ?? [];
  const activeRunDoc = useQuery(
    api.runs.getRun,
    activeRunId ? { runId: activeRunId } : 'skip'
  );

  const generateUploadUrl = useMutation(api.runs.generateUploadUrl);
  const createRunAndTranscribe = useMutation(api.runs.createRunAndTranscribe);
  const recordDemoRun = useMutation(api.runs.recordDemoRun);
  const saveCustomPassage = useMutation(api.runs.saveCustomPassage);

  const bridge = useMemo<ConvexBridge>(
    () => ({
      connected: true,
      runs: recentRuns.map((d: Record<string, unknown>) => mapDocToRun(d)),
      trickyWords: [...trickyAdults, ...trickyKids].map((w: { display: string; misses: number }) => ({
        word: w.display,
        misses: w.misses,
      })),
      activeRun: activeRunDoc
        ? mapDocToRun(activeRunDoc as unknown as Record<string, unknown>)
        : null,
      setActiveRunId,
      uploadAndTranscribe: async (params) => {
        const uploadUrl = await generateUploadUrl();
        const res = await fetch(uploadUrl, {
          method: 'POST',
          headers: { 'Content-Type': params.mimeType },
          body: params.blob,
        });
        if (!res.ok) {
          throw new Error('Failed to upload audio recording to Convex storage.');
        }
        const { storageId } = (await res.json()) as { storageId: string };
        const result = await createRunAndTranscribe({
          displayName: params.displayName,
          audience: params.audience,
          category: params.category,
          sessionLength: params.sessionLength,
          passageTitle: params.passageTitle,
          targetText: params.targetText,
          audioStorageId: storageId,
          audioMimeType: params.mimeType,
          fallbackDurationSec: params.fallbackDurationSec,
        });
        return result.runId;
      },
      recordDemoRun: async (run) => {
        await recordDemoRun({
          displayName: run.displayName,
          audience: run.audience,
          category: run.category,
          sessionLength: run.sessionLength,
          passageTitle: run.passageTitle,
          targetText: run.targetText,
          transcriptText: run.transcriptText ?? '',
          words: run.words ?? [],
          fillers: run.fillers ?? [],
          paceSeries: run.paceSeries ?? [],
          trickyWords: run.trickyWords ?? [],
          wpm: run.wpm ?? 0,
          rawWpm: run.rawWpm ?? 0,
          accuracy: run.accuracy ?? 0,
          consistency: run.consistency ?? 0,
          durationSec: run.durationSec ?? 1,
          matchedCount: run.matchedCount ?? 0,
          substitutedCount: run.substitutedCount ?? 0,
          skippedCount: run.skippedCount ?? 0,
        });
      },
      saveCustomPassage: async (title, audience, text) => {
        await saveCustomPassage({ title, audience, text });
      },
    }),
    [
      activeRunDoc,
      createRunAndTranscribe,
      generateUploadUrl,
      recentRuns,
      recordDemoRun,
      saveCustomPassage,
      trickyAdults,
      trickyKids,
    ]
  );

  return <App convex={bridge} />;
}

const convexClient = convexUrl ? new ConvexReactClient(convexUrl) : null;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Sentry.ErrorBoundary
      fallback={
        <div
          className="min-h-screen flex items-center justify-center p-6 text-center"
          style={{ background: '#0e1116', color: '#e6edf3' }}
        >
          <div className="max-w-md">
            <h1 className="text-xl font-bold mb-2">speakbeat hit a snag</h1>
            <p className="text-sm opacity-75">
              This error was reported to Sentry. Refresh the page to jump back in.
            </p>
          </div>
        </div>
      }
    >
      {convexClient ? (
        <ConvexProvider client={convexClient}>
          <ConvexConnectedApp />
        </ConvexProvider>
      ) : (
        <App />
      )}
    </Sentry.ErrorBoundary>
  </StrictMode>
);
