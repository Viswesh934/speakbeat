export type WordStatus = 'matched' | 'substituted' | 'skipped';

export interface SpokenWordToken {
  text: string;
  start: number; // milliseconds
  end: number; // milliseconds
  confidence?: number;
}

export interface AlignedWord {
  index: number;
  target: string;
  normalized: string;
  status: WordStatus;
  spoken?: string;
  startMs?: number;
  endMs?: number;
  confidence?: number;
}

export interface PacePoint {
  second: number;
  wpm: number;
}

export interface FillerOccurrence {
  word: string;
  startMs: number;
  endMs: number;
}

export interface PunctuationCheck {
  word: string;
  mark: ',' | '.' | '!' | '?' | ';' | ':';
  pauseMs: number;
  expectedMs: number;
  ok: boolean;
}

export interface AlignmentResult {
  words: AlignedWord[];
  fillers: FillerOccurrence[];
  wpm: number;
  rawWpm: number;
  accuracy: number;
  consistency: number;
  durationSec: number;
  matchedCount: number;
  substitutedCount: number;
  skippedCount: number;
  trickyWords: string[];
  paceSeries: PacePoint[];
  punctuationChecks?: PunctuationCheck[];
}

export const FILLER_WORDS = new Set([
  'um',
  'uh',
  'er',
  'ah',
  'hmm',
  'hm',
  'umm',
  'uhh',
  'erm',
]);

export function normalizeWord(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9']/g, '')
    .replace(/^'+|'+$/g, '');
}

export function tokenizeTarget(text: string): string[] {
  return text
    .trim()
    .split(/\s+/)
    .filter((w) => normalizeWord(w).length > 0);
}

/**
 * Computes longest-common-subsequence alignment between target passage words
 * and spoken tokens (with filler tokens separated out first).
 */
export function alignTranscriptToTarget(
  targetText: string,
  spokenTokens: SpokenWordToken[],
  fallbackDurationSec?: number
): AlignmentResult {
  const targetRaw = tokenizeTarget(targetText);
  const targetNorm = targetRaw.map(normalizeWord);

  const fillers: FillerOccurrence[] = [];
  const cleanSpoken: Array<SpokenWordToken & { norm: string }> = [];

  for (const tok of spokenTokens) {
    const norm = normalizeWord(tok.text);
    if (!norm) continue;
    if (FILLER_WORDS.has(norm)) {
      fillers.push({ word: norm, startMs: tok.start, endMs: tok.end });
      continue;
    }
    cleanSpoken.push({ ...tok, norm });
  }

  const m = targetNorm.length;
  const n = cleanSpoken.length;

  // Classic DP LCS table for clean, deterministic word matching
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0)
  );
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (targetNorm[i] === cleanSpoken[j].norm) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const words: AlignedWord[] = [];
  let i = 0;
  let j = 0;
  let matchedCount = 0;
  let substitutedCount = 0;
  let skippedCount = 0;

  while (i < m && j < n) {
    if (targetNorm[i] === cleanSpoken[j].norm) {
      words.push({
        index: i,
        target: targetRaw[i],
        normalized: targetNorm[i],
        status: 'matched',
        spoken: cleanSpoken[j].text,
        startMs: cleanSpoken[j].start,
        endMs: cleanSpoken[j].end,
        confidence: cleanSpoken[j].confidence,
      });
      matchedCount++;
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      // Peek if a spoken word sits right here as a substitution instead of a skip
      if (
        j < n &&
        i + 1 < m &&
        targetNorm[i + 1] === cleanSpoken[j + 1]?.norm
      ) {
        words.push({
          index: i,
          target: targetRaw[i],
          normalized: targetNorm[i],
          status: 'substituted',
          spoken: cleanSpoken[j].text,
          startMs: cleanSpoken[j].start,
          endMs: cleanSpoken[j].end,
          confidence: cleanSpoken[j].confidence,
        });
        substitutedCount++;
        i++;
        j++;
      } else {
        words.push({
          index: i,
          target: targetRaw[i],
          normalized: targetNorm[i],
          status: 'skipped',
        });
        skippedCount++;
        i++;
      }
    } else {
      // Extra spoken word not in target — skip token gracefully
      j++;
    }
  }

  while (i < m) {
    words.push({
      index: i,
      target: targetRaw[i],
      normalized: targetNorm[i],
      status: 'skipped',
    });
    skippedCount++;
    i++;
  }

  // Compute duration from token timestamps or fallback
  const lastEndMs =
    spokenTokens.length > 0
      ? Math.max(...spokenTokens.map((t) => t.end))
      : 0;
  const firstStartMs =
    spokenTokens.length > 0
      ? Math.min(...spokenTokens.map((t) => t.start))
      : 0;
  const inferredSec =
    lastEndMs > firstStartMs ? (lastEndMs - firstStartMs) / 1000 : 0;
  const durationSec = Math.max(
    1,
    Math.round((inferredSec || fallbackDurationSec || 1) * 10) / 10
  );

  const minutes = durationSec / 60;
  const wpm = Math.round(matchedCount / minutes);
  const rawWpm = Math.round(cleanSpoken.length / minutes);
  const accuracy =
    m > 0 ? Math.round((matchedCount / m) * 1000) / 10 : 0;

  // Build pace-over-time series in ~2-second buckets
  const totalBuckets = Math.max(3, Math.min(20, Math.ceil(durationSec / 2)));
  const bucketSizeSec = durationSec / totalBuckets;
  const paceSeries: PacePoint[] = [];

  for (let b = 0; b < totalBuckets; b++) {
    const startMs = firstStartMs + b * bucketSizeSec * 1000;
    const endMs = firstStartMs + (b + 1) * bucketSizeSec * 1000;
    const count = cleanSpoken.filter(
      (tok) => tok.start >= startMs && tok.start < endMs
    ).length;
    paceSeries.push({
      second: Math.round((b + 1) * bucketSizeSec),
      wpm: Math.round(count / (bucketSizeSec / 60)),
    });
  }

  // Consistency = 100 - CV% (clamped 0..100)
  const wpmVals = paceSeries.map((p) => p.wpm);
  const mean =
    wpmVals.reduce((sum, v) => sum + v, 0) / Math.max(1, wpmVals.length);
  const variance =
    wpmVals.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) /
    Math.max(1, wpmVals.length);
  const stdDev = Math.sqrt(variance);
  const consistency =
    mean > 0 ? Math.max(0, Math.min(100, Math.round(100 - (stdDev / mean) * 50))) : 0;

  const trickyWords = Array.from(
    new Set(
      words
        .filter((w) => w.status !== 'matched')
        .map((w) => w.normalized)
        .filter((w) => w.length >= 2)
    )
  ).slice(0, 12);

  // Check real breath/stop pauses after punctuation marks using word timestamps
  const punctuationChecks: PunctuationCheck[] = [];
  for (let idx = 0; idx < words.length - 1; idx++) {
    const cur = words[idx];
    const next = words[idx + 1];
    const match = cur.target.match(/([,.!?;:])$/);
    if (!match) continue;
    const mark = match[1] as PunctuationCheck['mark'];
    if (
      cur.status !== 'matched' ||
      next.status !== 'matched' ||
      typeof cur.endMs !== 'number' ||
      typeof next.startMs !== 'number'
    ) {
      continue;
    }
    const pauseMs = Math.max(0, Math.round(next.startMs - cur.endMs));
    const isFullStop = mark === '.' || mark === '!' || mark === '?';
    const expectedMs = isFullStop ? 280 : 140;
    punctuationChecks.push({
      word: cur.target,
      mark,
      pauseMs,
      expectedMs,
      ok: pauseMs >= expectedMs,
    });
  }

  return {
    words,
    fillers,
    wpm,
    rawWpm,
    accuracy,
    consistency,
    durationSec,
    matchedCount,
    substitutedCount,
    skippedCount,
    trickyWords,
    paceSeries,
    punctuationChecks,
  };
}

/**
 * Generates realistic word-level tokens for a sample/demo run so users without
 * a mic (or before adding an API key) can immediately test the full experience.
 */
/**
 * Scores unscripted / meeting speech (no target passage):
 * tracks speaking pace (WPM), filler words, pacing consistency,
 * and builds word tokens for click-to-jump audio review.
 */
export function scoreFreeSpeech(
  spokenTokens: SpokenWordToken[],
  fallbackDurationSec?: number
): AlignmentResult {
  const fillers: FillerOccurrence[] = [];
  const words: AlignedWord[] = [];
  const cleanTokens: SpokenWordToken[] = [];

  spokenTokens.forEach((tok, idx) => {
    const norm = normalizeWord(tok.text);
    if (!norm) return;
    if (FILLER_WORDS.has(norm)) {
      fillers.push({ word: norm, startMs: tok.start, endMs: tok.end });
      words.push({
        index: idx,
        target: tok.text,
        normalized: norm,
        status: 'substituted',
        spoken: tok.text,
        startMs: tok.start,
        endMs: tok.end,
        confidence: tok.confidence,
      });
      return;
    }
    cleanTokens.push(tok);
    words.push({
      index: idx,
      target: tok.text,
      normalized: norm,
      status: 'matched',
      spoken: tok.text,
      startMs: tok.start,
      endMs: tok.end,
      confidence: tok.confidence,
    });
  });

  const lastEndMs =
    spokenTokens.length > 0 ? Math.max(...spokenTokens.map((t) => t.end)) : 0;
  const firstStartMs =
    spokenTokens.length > 0 ? Math.min(...spokenTokens.map((t) => t.start)) : 0;
  const inferredSec =
    lastEndMs > firstStartMs ? (lastEndMs - firstStartMs) / 1000 : 0;
  const durationSec = Math.max(
    1,
    Math.round((inferredSec || fallbackDurationSec || 1) * 10) / 10
  );

  const minutes = durationSec / 60;
  const wpm = Math.round(cleanTokens.length / minutes);
  const rawWpm = Math.round((cleanTokens.length + fillers.length) / minutes);
  const total = cleanTokens.length + fillers.length;
  const accuracy =
    total > 0 ? Math.round((cleanTokens.length / total) * 1000) / 10 : 0;

  const totalBuckets = Math.max(3, Math.min(20, Math.ceil(durationSec / 2)));
  const bucketSizeSec = durationSec / totalBuckets;
  const paceSeries: PacePoint[] = [];

  for (let b = 0; b < totalBuckets; b++) {
    const startMs = firstStartMs + b * bucketSizeSec * 1000;
    const endMs = firstStartMs + (b + 1) * bucketSizeSec * 1000;
    const count = cleanTokens.filter(
      (tok) => tok.start >= startMs && tok.start < endMs
    ).length;
    paceSeries.push({
      second: Math.round((b + 1) * bucketSizeSec),
      wpm: Math.round(count / (bucketSizeSec / 60)),
    });
  }

  const wpmVals = paceSeries.map((p) => p.wpm);
  const mean =
    wpmVals.reduce((sum, v) => sum + v, 0) / Math.max(1, wpmVals.length);
  const variance =
    wpmVals.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) /
    Math.max(1, wpmVals.length);
  const stdDev = Math.sqrt(variance);
  const consistency =
    mean > 0 ? Math.max(0, Math.min(100, Math.round(100 - (stdDev / mean) * 50))) : 0;

  return {
    words,
    fillers,
    wpm,
    rawWpm,
    accuracy,
    consistency,
    durationSec,
    matchedCount: cleanTokens.length,
    substitutedCount: fillers.length,
    skippedCount: 0,
    trickyWords: [],
    paceSeries,
  };
}

export function buildSimulatedTokens(
  targetText: string,
  paceWpm = 128
): SpokenWordToken[] {
  const words = tokenizeTarget(targetText);
  const msPerWord = Math.round(60000 / paceWpm);
  const tokens: SpokenWordToken[] = [];
  let cursor = 250;

  words.forEach((word, idx) => {
    // Inject an occasional realistic filler word
    if (idx === 6 || idx === 22) {
      tokens.push({
        text: idx === 6 ? 'um' : 'uh',
        start: cursor,
        end: cursor + 260,
        confidence: 0.94,
      });
      cursor += 320;
    }

    // Skip one word & slightly alter one word for an honest demo diff
    if (idx === 14) {
      cursor += msPerWord * 0.4;
      return;
    }
    const text =
      idx === 9 ? word.replace(/s$/i, '') || 'there' : word.replace(/[.,!?]/g, '');

    const dur = Math.max(180, msPerWord - 60);
    tokens.push({
      text,
      start: cursor,
      end: cursor + dur,
      confidence: idx === 9 ? 0.62 : 0.97,
    });
    cursor += msPerWord;
  });

  return tokens;
}
