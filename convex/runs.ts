import { v } from 'convex/values';
import { internal } from './_generated/api';
import { internalMutation, mutation, query } from './_generated/server';

function makeShareCode(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    return await ctx.storage.generateUploadUrl();
  },
});

export const createRunAndTranscribe = mutation({
  args: {
    displayName: v.string(),
    audience: v.union(v.literal('kids'), v.literal('adults')),
    category: v.string(),
    sessionLength: v.string(),
    passageTitle: v.string(),
    targetText: v.string(),
    audioStorageId: v.id('_storage'),
    audioMimeType: v.optional(v.string()),
    fallbackDurationSec: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const shareCode = makeShareCode();
    const runId = await ctx.db.insert('runs', {
      shareCode,
      displayName: args.displayName.trim() || (args.audience === 'kids' ? 'Super Reader' : 'Speaker'),
      audience: args.audience,
      category: args.category,
      sessionLength: args.sessionLength,
      passageTitle: args.passageTitle,
      targetText: args.targetText,
      status: 'transcribing',
      source: 'live',
      audioStorageId: args.audioStorageId,
      audioMimeType: args.audioMimeType,
      durationSec: args.fallbackDurationSec,
      createdAt: Date.now(),
    });

    await ctx.scheduler.runAfter(0, internal.assemblyai.transcribeRun, {
      runId,
      storageId: args.audioStorageId,
      targetText: args.targetText,
      category: args.category,
      audience: args.audience,
      fallbackDurationSec: args.fallbackDurationSec,
    });

    return { runId, shareCode };
  },
});

export const recordDemoRun = mutation({
  args: {
    displayName: v.string(),
    audience: v.union(v.literal('kids'), v.literal('adults')),
    category: v.string(),
    sessionLength: v.string(),
    passageTitle: v.string(),
    targetText: v.string(),
    transcriptText: v.string(),
    words: v.array(
      v.object({
        index: v.number(),
        target: v.string(),
        normalized: v.string(),
        status: v.union(
          v.literal('matched'),
          v.literal('substituted'),
          v.literal('skipped')
        ),
        spoken: v.optional(v.string()),
        startMs: v.optional(v.number()),
        endMs: v.optional(v.number()),
        confidence: v.optional(v.number()),
      })
    ),
    fillers: v.array(
      v.object({
        word: v.string(),
        startMs: v.number(),
        endMs: v.number(),
      })
    ),
    paceSeries: v.array(
      v.object({
        second: v.number(),
        wpm: v.number(),
      })
    ),
    trickyWords: v.array(v.string()),
    wpm: v.number(),
    rawWpm: v.number(),
    accuracy: v.number(),
    consistency: v.number(),
    durationSec: v.number(),
    matchedCount: v.number(),
    substitutedCount: v.number(),
    skippedCount: v.number(),
  },
  handler: async (ctx, args) => {
    const shareCode = makeShareCode();
    const runId = await ctx.db.insert('runs', {
      shareCode,
      ...args,
      status: 'completed',
      source: 'demo',
      createdAt: Date.now(),
    });
    return { runId, shareCode };
  },
});

export const getRun = query({
  args: { runId: v.id('runs') },
  handler: async (ctx, args) => {
    const run = await ctx.db.get(args.runId);
    if (!run) return null;
    const audioUrl = run.audioStorageId
      ? await ctx.storage.getUrl(run.audioStorageId)
      : null;
    return { ...run, audioUrl };
  },
});

export const getRunByShareCode = query({
  args: { shareCode: v.string() },
  handler: async (ctx, args) => {
    const run = await ctx.db
      .query('runs')
      .withIndex('by_shareCode', (q) => q.eq('shareCode', args.shareCode))
      .unique();
    if (!run) return null;
    const audioUrl = run.audioStorageId
      ? await ctx.storage.getUrl(run.audioStorageId)
      : null;
    return { ...run, audioUrl };
  },
});

export const listRecentRuns = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const limit = Math.min(50, Math.max(1, args.limit ?? 20));
    return await ctx.db
      .query('runs')
      .withIndex('by_createdAt')
      .order('desc')
      .take(limit);
  },
});

export const getLeaderboard = query({
  args: {
    audience: v.union(v.literal('kids'), v.literal('adults')),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = Math.min(25, Math.max(1, args.limit ?? 10));
    const runs = await ctx.db
      .query('runs')
      .withIndex('by_createdAt')
      .order('desc')
      .take(100);
    return runs
      .filter(
        (r) =>
          r.audience === args.audience &&
          r.status === 'completed' &&
          typeof r.wpm === 'number'
      )
      .sort((a, b) => (b.wpm ?? 0) - (a.wpm ?? 0))
      .slice(0, limit);
  },
});

export const listTrickyWords = query({
  args: {
    audience: v.union(v.literal('kids'), v.literal('adults')),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = Math.min(30, Math.max(1, args.limit ?? 12));
    return await ctx.db
      .query('trickyWords')
      .withIndex('by_audience_misses', (q) => q.eq('audience', args.audience))
      .order('desc')
      .take(limit);
  },
});

export const saveCustomPassage = mutation({
  args: {
    title: v.string(),
    audience: v.union(v.literal('kids'), v.literal('adults')),
    text: v.string(),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert('customPassages', {
      title: args.title.trim() || 'Custom Passage',
      audience: args.audience,
      text: args.text.trim(),
      createdAt: Date.now(),
    });
  },
});

export const listCustomPassages = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query('customPassages')
      .withIndex('by_createdAt')
      .order('desc')
      .take(10);
  },
});

export const completeRun = internalMutation({
  args: {
    runId: v.id('runs'),
    audience: v.union(v.literal('kids'), v.literal('adults')),
    assemblyAiId: v.optional(v.string()),
    transcriptText: v.string(),
    words: v.array(
      v.object({
        index: v.number(),
        target: v.string(),
        normalized: v.string(),
        status: v.union(
          v.literal('matched'),
          v.literal('substituted'),
          v.literal('skipped')
        ),
        spoken: v.optional(v.string()),
        startMs: v.optional(v.number()),
        endMs: v.optional(v.number()),
        confidence: v.optional(v.number()),
      })
    ),
    fillers: v.array(
      v.object({
        word: v.string(),
        startMs: v.number(),
        endMs: v.number(),
      })
    ),
    paceSeries: v.array(
      v.object({
        second: v.number(),
        wpm: v.number(),
      })
    ),
    trickyWords: v.array(v.string()),
    wpm: v.number(),
    rawWpm: v.number(),
    accuracy: v.number(),
    consistency: v.number(),
    durationSec: v.number(),
    matchedCount: v.number(),
    substitutedCount: v.number(),
    skippedCount: v.number(),
  },
  handler: async (ctx, args) => {
    const { runId, audience, ...metrics } = args;
    await ctx.db.patch(runId, {
      ...metrics,
      status: 'completed',
    });

    const now = Date.now();
    for (const word of metrics.trickyWords) {
      const existing = await ctx.db
        .query('trickyWords')
        .withIndex('by_audience_word', (q) =>
          q.eq('audience', audience).eq('normalized', word)
        )
        .unique();
      if (existing) {
        await ctx.db.patch(existing._id, {
          misses: existing.misses + 1,
          lastMissedAt: now,
        });
      } else {
        await ctx.db.insert('trickyWords', {
          normalized: word,
          display: word,
          audience,
          misses: 1,
          lastMissedAt: now,
        });
      }
    }
  },
});

export const failRun = internalMutation({
  args: {
    runId: v.id('runs'),
    errorMessage: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.runId, {
      status: 'failed',
      errorMessage: args.errorMessage,
    });
  },
});
