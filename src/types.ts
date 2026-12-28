import type { Audience, PassageCategory, SessionLength } from './data/passages';
import type { AlignedWord, FillerOccurrence, PacePoint } from './lib/alignment';

export type RunStatus = 'uploading' | 'transcribing' | 'completed' | 'failed';

export interface SpeakRun {
  id: string;
  shareCode: string;
  displayName: string;
  audience: Audience;
  category: PassageCategory | string;
  sessionLength: SessionLength | string;
  passageTitle: string;
  targetText: string;
  status: RunStatus;
  source: 'live' | 'demo';
  audioUrl?: string | null;
  transcriptText?: string;
  words?: AlignedWord[];
  fillers?: FillerOccurrence[];
  paceSeries?: PacePoint[];
  trickyWords?: string[];
  wpm?: number;
  rawWpm?: number;
  accuracy?: number;
  consistency?: number;
  durationSec?: number;
  matchedCount?: number;
  substitutedCount?: number;
  skippedCount?: number;
  errorMessage?: string;
  createdAt: number;
}
