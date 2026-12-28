import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

const alignedWordValidator = v.object({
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
});

const fillerValidator = v.object({
  word: v.string(),
  startMs: v.number(),
  endMs: v.number(),
});

const pacePointValidator = v.object({
  second: v.number(),
  wpm: v.number(),
});

export default defineSchema({
  runs: defineTable({
    shareCode: v.string(),
    displayName: v.string(),
    audience: v.union(v.literal('kids'), v.literal('adults')),
    category: v.string(),
    sessionLength: v.string(),
    passageTitle: v.string(),
    targetText: v.string(),
    status: v.union(
      v.literal('uploading'),
      v.literal('transcribing'),
      v.literal('completed'),
      v.literal('failed')
    ),
    source: v.union(v.literal('live'), v.literal('demo')),
    audioStorageId: v.optional(v.id('_storage')),
    audioMimeType: v.optional(v.string()),
    transcriptText: v.optional(v.string()),
    assemblyAiId: v.optional(v.string()),
    words: v.optional(v.array(alignedWordValidator)),
    fillers: v.optional(v.array(fillerValidator)),
    paceSeries: v.optional(v.array(pacePointValidator)),
    trickyWords: v.optional(v.array(v.string())),
    wpm: v.optional(v.number()),
    rawWpm: v.optional(v.number()),
    accuracy: v.optional(v.number()),
    consistency: v.optional(v.number()),
    durationSec: v.optional(v.number()),
    matchedCount: v.optional(v.number()),
    substitutedCount: v.optional(v.number()),
    skippedCount: v.optional(v.number()),
    errorMessage: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index('by_shareCode', ['shareCode'])
    .index('by_createdAt', ['createdAt'])
    .index('by_audience_wpm', ['audience', 'wpm']),

  trickyWords: defineTable({
    normalized: v.string(),
    display: v.string(),
    audience: v.union(v.literal('kids'), v.literal('adults')),
    misses: v.number(),
    lastMissedAt: v.number(),
  })
    .index('by_audience_word', ['audience', 'normalized'])
    .index('by_audience_misses', ['audience', 'misses']),

  customPassages: defineTable({
    title: v.string(),
    audience: v.union(v.literal('kids'), v.literal('adults')),
    text: v.string(),
    createdAt: v.number(),
  }).index('by_createdAt', ['createdAt']),
});
