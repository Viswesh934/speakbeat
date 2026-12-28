'use node';

import { AssemblyAI } from 'assemblyai';
import { v } from 'convex/values';
import { internal } from './_generated/api';
import { internalAction } from './_generated/server';
import {
  alignTranscriptToTarget,
  scoreFreeSpeech,
  type SpokenWordToken,
} from '../src/lib/alignment';

export const transcribeRun = internalAction({
  args: {
    runId: v.id('runs'),
    storageId: v.id('_storage'),
    targetText: v.string(),
    category: v.optional(v.string()),
    audience: v.union(v.literal('kids'), v.literal('adults')),
    fallbackDurationSec: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const apiKey = process.env.ASSEMBLYAI_API_KEY;
    if (!apiKey) {
      await ctx.runMutation(internal.runs.failRun, {
        runId: args.runId,
        errorMessage:
          'ASSEMBLYAI_API_KEY is not set in Convex environment variables. Run: npx convex env set ASSEMBLYAI_API_KEY <your-key>',
      });
      return;
    }

    try {
      const audioUrl = await ctx.storage.getUrl(args.storageId);
      if (!audioUrl) {
        throw new Error('Could not resolve uploaded audio URL from Convex storage.');
      }

      const client = new AssemblyAI({ apiKey });
      const transcript = await client.transcripts.transcribe({
        audio: audioUrl,
        disfluencies: true,
        punctuate: true,
        format_text: true,
      });

      if (transcript.status === 'error') {
        throw new Error(transcript.error || 'AssemblyAI transcription failed.');
      }

      const tokens: SpokenWordToken[] = (transcript.words ?? []).map((w) => ({
        text: w.text,
        start: w.start,
        end: w.end,
        confidence: w.confidence,
      }));

      const isMeet = args.category === 'meet' || !args.targetText.trim();
      const aligned = isMeet
        ? scoreFreeSpeech(
            tokens,
            args.fallbackDurationSec ?? transcript.audio_duration ?? undefined
          )
        : alignTranscriptToTarget(
            args.targetText,
            tokens,
            args.fallbackDurationSec ?? transcript.audio_duration ?? undefined
          );

      await ctx.runMutation(internal.runs.completeRun, {
        runId: args.runId,
        audience: args.audience,
        assemblyAiId: transcript.id,
        transcriptText: transcript.text ?? '',
        words: aligned.words,
        fillers: aligned.fillers,
        paceSeries: aligned.paceSeries,
        trickyWords: aligned.trickyWords,
        wpm: aligned.wpm,
        rawWpm: aligned.rawWpm,
        accuracy: aligned.accuracy,
        consistency: aligned.consistency,
        durationSec: aligned.durationSec,
        matchedCount: aligned.matchedCount,
        substitutedCount: aligned.substitutedCount,
        skippedCount: aligned.skippedCount,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unexpected transcription error.';
      await ctx.runMutation(internal.runs.failRun, {
        runId: args.runId,
        errorMessage: message,
      });
    }
  },
});
