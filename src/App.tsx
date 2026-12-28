import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AudioLines, BookOpen, PictureInPicture2 } from 'lucide-react';
import {
  PASSAGES,
  pickPassage,
  type Audience,
  type Passage,
  type PassageCategory,
  type SessionLength,
} from './data/passages';
import {
  alignTranscriptToTarget,
  normalizeWord,
  scoreFreeSpeech,
  tokenizeTarget,
  type SpokenWordToken,
} from './lib/alignment';
import {
  ageToAudience,
  loadDisplayName,
  loadLocalRuns,
  loadUserAge,
  saveLocalRun,
  saveUserAge,
} from './lib/localHistory';
import {
  openMiniRecorder,
  type MiniRecorderController,
} from './lib/miniRecorder';
import {
  addPipelineBreadcrumb,
  captureSpeakError,
} from './lib/sentry';
import type { SpeakRun } from './types';
import { CustomPassageModal } from './components/CustomPassageModal';
import { LeaderboardModal } from './components/LeaderboardModal';
import { ResultsView } from './components/ResultsView';
import { TopBar } from './components/TopBar';
import { WaveformRecorder } from './components/WaveformRecorder';

export interface ConvexBridge {
  connected: boolean;
  runs: SpeakRun[];
  trickyWords: Array<{ word: string; misses: number }>;
  uploadAndTranscribe: (params: {
    blob: Blob;
    mimeType: string;
    displayName: string;
    audience: Audience;
    category: PassageCategory;
    sessionLength: SessionLength;
    passageTitle: string;
    targetText: string;
    fallbackDurationSec: number;
  }) => Promise<string | null>;
  activeRun: SpeakRun | null;
  setActiveRunId: (id: string | null) => void;
  recordDemoRun: (run: SpeakRun) => Promise<void>;
  saveCustomPassage: (title: string, audience: Audience, text: string) => Promise<void>;
}

const DEFAULT_BRIDGE: ConvexBridge = {
  connected: false,
  runs: [],
  trickyWords: [],
  uploadAndTranscribe: async () => null,
  activeRun: null,
  setActiveRunId: () => {},
  recordDemoRun: async () => {},
  saveCustomPassage: async () => {},
};

const LENGTHS: Array<{ id: SessionLength; label: string }> = [
  { id: '15', label: '15s' },
  { id: '30', label: '30s' },
  { id: '60', label: '60s' },
  { id: 'passage', label: 'full' },
];

const CATEGORIES: Array<{ id: PassageCategory; label: string }> = [
  { id: 'words', label: 'words' },
  { id: 'stories', label: 'stories' },
  { id: 'quotes', label: 'quotes' },
  { id: 'twisters', label: 'twisters' },
  { id: 'speeches', label: 'speeches' },
  { id: 'meet', label: 'meet' },
  { id: 'custom', label: 'custom' },
];

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function App({ convex = DEFAULT_BRIDGE }: { convex?: ConvexBridge }) {
  const [userAge, setUserAge] = useState<number | null>(() => loadUserAge());
  const [ageInput, setAgeInput] = useState<string>(() => {
    const existing = loadUserAge();
    return existing ? String(existing) : '';
  });
  const [editingAge, setEditingAge] = useState(false);

  const audience = ageToAudience(userAge);
  const [category, setCategory] = useState<PassageCategory>('stories');
  const [sessionLength, setSessionLength] = useState<SessionLength>('30');
  const [passage, setPassage] = useState<Passage>(
    () => PASSAGES.find((p) => p.audience === ageToAudience(loadUserAge())) ?? PASSAGES[0]
  );
  const [customTitle, setCustomTitle] = useState<string>('');
  const [customText, setCustomText] = useState<string>('');
  const displayName = loadDisplayName(audience);

  const [isRecording, setIsRecording] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [micStream, setMicStream] = useState<MediaStream | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [liveTranscript, setLiveTranscript] = useState<string>('');

  const [localRuns, setLocalRuns] = useState<SpeakRun[]>(() => loadLocalRuns());
  const [resultRun, setResultRun] = useState<SpeakRun | null>(null);

  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [showCustom, setShowCustom] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const miniRecRef = useRef<MiniRecorderController | null>(null);
  const toggleRecRef = useRef<() => void>(() => {});
  const liveTokensRef = useRef<SpokenWordToken[]>([]);
  const liveTranscriptRef = useRef<string>('');
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);

  useEffect(() => {
    if (convex.connected && convex.activeRun) {
      setResultRun(convex.activeRun);
      if (
        convex.activeRun.status === 'completed' ||
        convex.activeRun.status === 'failed'
      ) {
        setIsBusy(false);
      }
    }
  }, [convex.connected, convex.activeRun]);

  const isMeetMode = category === 'meet';
  const activeTitle = isMeetMode
    ? 'Meeting Check'
    : category === 'custom'
      ? customTitle || 'Custom Passage'
      : passage.title;
  const activeText = isMeetMode
    ? ''
    : category === 'custom'
      ? customText
      : passage.text;
  const targetWords = useMemo(() => tokenizeTarget(activeText), [activeText]);
  const mergedRuns = convex.connected ? convex.runs : localRuns;

  // Compute live word-by-word progress as the user speaks!
  const liveProgress = useMemo(() => {
    if (!isRecording || !liveTranscript.trim()) {
      return { cursorIndex: 0, matchedIndices: new Set<number>(), missedIndices: new Set<number>() };
    }
    const spokenNorms = liveTranscript
      .trim()
      .split(/\s+/)
      .map(normalizeWord)
      .filter(Boolean);

    const matchedIndices = new Set<number>();
    const missedIndices = new Set<number>();
    let targetIdx = 0;

    for (const spoken of spokenNorms) {
      if (targetIdx >= targetWords.length) break;
      const curTarget = normalizeWord(targetWords[targetIdx]);
      if (spoken === curTarget) {
        matchedIndices.add(targetIdx);
        targetIdx++;
      } else {
        // Look ahead slightly in case the speaker skipped a word
        let foundAt = -1;
        for (let k = 1; k <= 3 && targetIdx + k < targetWords.length; k++) {
          if (normalizeWord(targetWords[targetIdx + k]) === spoken) {
            foundAt = targetIdx + k;
            break;
          }
        }
        if (foundAt !== -1) {
          for (let m = targetIdx; m < foundAt; m++) missedIndices.add(m);
          matchedIndices.add(foundAt);
          targetIdx = foundAt + 1;
        } else {
          missedIndices.add(targetIdx);
          targetIdx++;
        }
      }
    }
    return { cursorIndex: targetIdx, matchedIndices, missedIndices };
  }, [isRecording, liveTranscript, targetWords]);

  const trickySummary = useMemo(() => {
    if (convex.connected && convex.trickyWords.length > 0) {
      return convex.trickyWords;
    }
    const counts = new Map<string, number>();
    mergedRuns
      .filter((r) => r.audience === audience)
      .forEach((r) => {
        (r.trickyWords ?? []).forEach((w) => {
          counts.set(w, (counts.get(w) ?? 0) + 1);
        });
      });
    return Array.from(counts.entries())
      .map(([word, misses]) => ({ word, misses }))
      .sort((a, b) => b.misses - a.misses)
      .slice(0, 12);
  }, [convex.connected, convex.trickyWords, mergedRuns, audience]);

  const streakCount = useMemo(
    () => mergedRuns.filter((r) => r.status === 'completed').length,
    [mergedRuns]
  );

  const stopTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const stopRecognition = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
  };

  const cleanupStream = () => {
    if (micStream) {
      micStream.getTracks().forEach((t) => t.stop());
      setMicStream(null);
    }
  };

  const stopRecording = useCallback(() => {
    stopTimer();
    stopRecognition();
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    }
    setIsRecording(false);
  }, []);

  const handleConfirmAge = (ageVal: number) => {
    const clamped = Math.max(4, Math.min(99, Math.round(ageVal)));
    saveUserAge(clamped);
    setUserAge(clamped);
    setAgeInput(String(clamped));
    setEditingAge(false);
    const nextAudience = ageToAudience(clamped);
    setPassage(pickPassage(nextAudience, category === 'custom' ? 'stories' : category));
    if (category === 'custom') setCategory('stories');
    setResultRun(null);
  };

  const startRecording = useCallback(async () => {
    if (isRecording || isBusy) return;
    setMicError(null);
    setResultRun(null);
    setLiveTranscript('');
    liveTranscriptRef.current = '';
    liveTokensRef.current = [];

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMicError('Microphone is not supported in this browser.');
      return;
    }

    try {
      addPipelineBreadcrumb('mic', 'Requesting microphone');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setMicStream(stream);

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      // Start live browser SpeechRecognition for real-time word tracking & honest scoring
      const SpeechCtor = getSpeechRecognitionCtor();
      if (SpeechCtor) {
        try {
          const rec = new SpeechCtor();
          rec.continuous = true;
          rec.interimResults = true;
          rec.lang = 'en-US';
          rec.onresult = (ev) => {
            const parts: string[] = [];
            for (let i = 0; i < ev.results.length; i++) {
              const chunk = ev.results[i]?.[0]?.transcript ?? '';
              if (chunk) parts.push(chunk);
            }
            const full = parts.join(' ').trim();
            liveTranscriptRef.current = full;
            setLiveTranscript(full);

            // Track approximate word timestamps for pace chart + click-to-jump
            const words = full.split(/\s+/).filter(Boolean);
            const nowMs = Math.max(0, Date.now() - startedAtRef.current);
            const existing = liveTokensRef.current;
            while (existing.length < words.length) {
              const w = words[existing.length];
              existing.push({
                text: w,
                start: Math.max(0, nowMs - 220),
                end: nowMs,
              });
            }
            for (let i = 0; i < words.length; i++) {
              existing[i].text = words[i];
            }
          };
          rec.onerror = () => {
            // Keep recording audio cleanly even if live speech API hiccups
          };
          rec.start();
          recognitionRef.current = rec;
        } catch {
          // Non-fatal; audio recording still works
        }
      }

      recorder.onstop = async () => {
        stopRecognition();
        const finalDurationSec = Math.max(
          1,
          Math.round(((Date.now() - startedAtRef.current) / 1000) * 10) / 10
        );
        stream.getTracks().forEach((t) => t.stop());
        setMicStream(null);

        const blob = new Blob(chunksRef.current, {
          type: mimeType || 'audio/webm',
        });
        const localAudioUrl = URL.createObjectURL(blob);

        if (convex.connected) {
          setIsBusy(true);
          setResultRun({
            id: 'pending',
            shareCode: 'pending',
            displayName,
            audience,
            category,
            sessionLength,
            passageTitle: activeTitle,
            targetText: activeText,
            status: 'uploading',
            source: 'live',
            audioUrl: localAudioUrl,
            createdAt: Date.now(),
          });
          try {
            const runId = await convex.uploadAndTranscribe({
              blob,
              mimeType: mimeType || 'audio/webm',
              displayName,
              audience,
              category,
              sessionLength,
              passageTitle: activeTitle,
              targetText: activeText,
              fallbackDurationSec: finalDurationSec,
            });
            if (runId) convex.setActiveRunId(runId);
          } catch (err) {
            captureSpeakError(err, { stage: 'uploadAndTranscribe' });
            setResultRun((prev) =>
              prev
                ? {
                    ...prev,
                    status: 'failed',
                    errorMessage:
                      err instanceof Error ? err.message : 'Upload failed.',
                  }
                : null
            );
            setIsBusy(false);
          }
        } else {
          // Score strictly against what the user actually said (never fake 98%!)
          const realText = liveTranscriptRef.current.trim();
          const spokenTokens: SpokenWordToken[] =
            liveTokensRef.current.length > 0
              ? liveTokensRef.current
              : realText
                  .split(/\s+/)
                  .filter(Boolean)
                  .map((w, idx, arr) => {
                    const stepMs = (finalDurationSec * 1000) / Math.max(1, arr.length);
                    return {
                      text: w,
                      start: Math.round(idx * stepMs),
                      end: Math.round((idx + 1) * stepMs),
                    };
                  });

          const aligned = isMeetMode
            ? scoreFreeSpeech(spokenTokens, finalDurationSec)
            : alignTranscriptToTarget(activeText, spokenTokens, finalDurationSec);
          const run: SpeakRun = {
            id: `local-${Date.now()}`,
            shareCode: Math.random().toString(36).slice(2, 8),
            displayName,
            audience,
            category,
            sessionLength,
            passageTitle: activeTitle,
            targetText: activeText,
            status: 'completed',
            source: 'live',
            audioUrl: localAudioUrl,
            transcriptText: realText,
            words: aligned.words,
            fillers: aligned.fillers,
            paceSeries: aligned.paceSeries,
            trickyWords: aligned.trickyWords,
            wpm: aligned.wpm,
            rawWpm: aligned.rawWpm,
            accuracy: aligned.accuracy,
            consistency: aligned.consistency,
            durationSec: finalDurationSec,
            matchedCount: aligned.matchedCount,
            substitutedCount: aligned.substitutedCount,
            skippedCount: aligned.skippedCount,
            createdAt: Date.now(),
          };
          setResultRun(run);
          setLocalRuns(saveLocalRun(run));
        }
      };

      mediaRecorderRef.current = recorder;
      startedAtRef.current = Date.now();
      setElapsedSec(0);
      setIsRecording(true);
      recorder.start(250);

      const maxSec = sessionLength === 'passage' ? null : Number(sessionLength);
      timerRef.current = window.setInterval(() => {
        const elapsed = (Date.now() - startedAtRef.current) / 1000;
        setElapsedSec(elapsed);
        if (maxSec !== null && elapsed >= maxSec) {
          stopRecording();
        }
      }, 100);
    } catch (err) {
      captureSpeakError(err, { stage: 'mic_access' });
      setMicError('Microphone access denied. Allow mic access in your browser.');
    }
  }, [
    activeText,
    activeTitle,
    audience,
    category,
    convex,
    displayName,
    isBusy,
    isRecording,
    sessionLength,
    stopRecording,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (userAge === null || editingAge) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || showCustom || showLeaderboard || resultRun) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (isRecording) {
          stopRecording();
        } else {
          startRecording();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editingAge, isRecording, resultRun, showCustom, showLeaderboard, startRecording, stopRecording, userAge]);

  const handlePopOutMini = useCallback(async () => {
    if (miniRecRef.current?.isOpen()) {
      miniRecRef.current.close();
      miniRecRef.current = null;
      return;
    }
    const wordCount = liveTranscript.trim()
      ? liveTranscript.trim().split(/\s+/).length
      : 0;
    const ctrl = await openMiniRecorder(
      { isRecording, elapsedSec, wordCount },
      {
        onToggle: () => toggleRecRef.current(),
        onClose: () => {
          miniRecRef.current = null;
        },
      }
    );
    miniRecRef.current = ctrl;
  }, [elapsedSec, isRecording, liveTranscript]);

  useEffect(() => {
    toggleRecRef.current = () => {
      if (isRecording) stopRecording();
      else startRecording();
    };
  }, [isRecording, startRecording, stopRecording]);

  useEffect(() => {
    if (!miniRecRef.current?.isOpen()) return;
    const wordCount = liveTranscript.trim()
      ? liveTranscript.trim().split(/\s+/).length
      : 0;
    miniRecRef.current.update({ isRecording, elapsedSec, wordCount });
  }, [elapsedSec, isRecording, liveTranscript]);

  useEffect(() => {
    return () => {
      stopTimer();
      stopRecognition();
      cleanupStream();
      miniRecRef.current?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCategoryChange = (next: PassageCategory) => {
    setCategory(next);
    setResultRun(null);
    convex.setActiveRunId(null);
    if (next !== 'custom') {
      setPassage(pickPassage(audience, next));
    }
  };

  const handleShuffle = () => {
    setResultRun(null);
    setLiveTranscript('');
    convex.setActiveRunId(null);
    setMicError(null);
    const targetCat = category === 'custom' ? 'stories' : category;
    setCategory(targetCat);
    setPassage(pickPassage(audience, targetCat, passage.id));
  };

  const handleRetrySame = () => {
    setResultRun(null);
    setLiveTranscript('');
    convex.setActiveRunId(null);
    setMicError(null);
    setElapsedSec(0);
  };

  const handleSaveCustom = async (title: string, text: string) => {
    setCustomTitle(title);
    setCustomText(text);
    setCategory('custom');
    setResultRun(null);
    if (convex.connected) {
      try {
        await convex.saveCustomPassage(title, audience, text);
      } catch (err) {
        captureSpeakError(err, { stage: 'saveCustomPassage' });
      }
    }
  };

  // First-time clean age prompt
  if (userAge === null || editingAge) {
    const parsedAge = Number(ageInput);
    const validAge = Number.isInteger(parsedAge) && parsedAge >= 4 && parsedAge <= 99;

    return (
      <div className="h-screen flex flex-col items-center justify-center px-6">
        <div className="w-full max-w-sm flex flex-col items-center gap-6">
          <div className="flex items-center gap-2.5">
            <span
              className="w-9 h-9 rounded-xl flex items-center justify-center"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <AudioLines className="w-5 h-5" />
            </span>
            <span className="font-display text-2xl font-bold tracking-tight" style={{ color: 'var(--text)' }}>
              speakbeat
            </span>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (validAge) handleConfirmAge(parsedAge);
            }}
            className="surface rounded-2xl w-full p-6 flex flex-col gap-4"
          >
            <div className="text-center">
              <h1 className="font-display text-xl font-bold m-0" style={{ color: 'var(--text)' }}>
                How old are you?
              </h1>
              <p className="text-xs mt-1.5 m-0" style={{ color: 'var(--text-muted)' }}>
                We’ll pick passages that fit your reading level.
              </p>
            </div>

            <input
              type="text"
              inputMode="numeric"
              maxLength={2}
              autoFocus
              value={ageInput}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '').slice(0, 2);
                setAgeInput(digits);
              }}
              placeholder="Enter age"
              className="surface-muted rounded-xl px-4 py-3 text-center font-display text-2xl font-bold tabular-nums outline-none w-full"
              style={{ color: 'var(--text)' }}
              aria-label="Age"
            />

            <button
              type="submit"
              disabled={!validAge}
              className="w-full py-2.5 rounded-xl text-sm font-semibold cursor-pointer border-0 transition-opacity hover:opacity-90 disabled:opacity-35 disabled:cursor-not-allowed"
              style={{ background: 'var(--accent)', color: '#0b1015' }}
            >
              Start
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col overflow-hidden">
      <TopBar
        age={userAge}
        streakCount={streakCount}
        disabled={isRecording || isBusy}
        onEditAge={() => setEditingAge(true)}
        onOpenLeaderboard={() => setShowLeaderboard(true)}
        onShuffle={handleShuffle}
      />

      <main className="flex-1 w-full max-w-4xl mx-auto px-6 flex flex-col justify-center overflow-y-auto py-2">
        {resultRun ? (
          <ResultsView
            run={resultRun}
            onRetrySame={handleRetrySame}
            onNextPassage={handleShuffle}
          />
        ) : (
          <div className="flex flex-col items-center w-full">
            {/* Compact inline controls */}
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 mb-5 text-xs">
              <div className="flex items-center gap-1">
                {LENGTHS.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    disabled={isRecording || isBusy}
                    onClick={() => setSessionLength(l.id)}
                    className="px-2 py-0.5 rounded-md cursor-pointer border-0 bg-transparent font-medium tabular-nums transition-colors disabled:opacity-40"
                    style={{
                      color: sessionLength === l.id ? 'var(--accent)' : 'var(--text-muted)',
                      background: sessionLength === l.id ? 'var(--accent-soft)' : 'transparent',
                    }}
                  >
                    {l.label}
                  </button>
                ))}
              </div>

              <span className="w-px h-3.5" style={{ background: 'var(--border)' }} />

              <div className="flex items-center gap-1">
                {CATEGORIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    disabled={isRecording || isBusy}
                    onClick={() => {
                      if (c.id === 'custom') setShowCustom(true);
                      else handleCategoryChange(c.id);
                    }}
                    className="px-2 py-0.5 rounded-md cursor-pointer border-0 bg-transparent font-medium transition-colors flex items-center gap-1 disabled:opacity-40"
                    style={{
                      color: category === c.id ? 'var(--accent)' : 'var(--text-muted)',
                      background: category === c.id ? 'var(--accent-soft)' : 'transparent',
                    }}
                  >
                    {c.id === 'custom' && <BookOpen className="w-3 h-3" />}
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Clean stage: either Meet mode OR live moving word-by-word passage */}
            {isMeetMode ? (
              <div className="flex flex-col items-center text-center max-w-md gap-2 py-4">
                <h1 className="font-display text-2xl font-bold m-0" style={{ color: 'var(--text)' }}>
                  Keep this open during your call
                </h1>
                <p className="text-sm m-0 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  Open Google Meet, Zoom, or Teams in another tab. We record your mic only — then break down your pace, filler words, and clarity.
                </p>
                {isRecording && (
                  <div
                    className="mt-2 px-3 py-1 rounded-full text-xs font-medium tabular-nums surface"
                    style={{ color: 'var(--accent)' }}
                  >
                    {liveTranscript ? `${liveTranscript.split(/\s+/).filter(Boolean).length} words captured` : 'Listening to your mic...'}
                  </div>
                )}
                <button
                  type="button"
                  onClick={handlePopOutMini}
                  className="mt-3 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer surface hover:border-[var(--border-strong)]"
                  style={{ color: 'var(--text)' }}
                >
                  <PictureInPicture2 className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  Pop out mini recorder
                </button>
              </div>
            ) : (
              <p className="font-display text-lg sm:text-[23px] leading-[1.6] tracking-[-0.01em] text-center max-w-3xl max-h-[38vh] overflow-y-auto px-2 py-1 m-0 select-none flex flex-wrap justify-center content-start gap-x-[0.34em] gap-y-1">
                {targetWords.map((word, idx) => {
                  const isCursor =
                    isRecording
                      ? idx === liveProgress.cursorIndex
                      : idx === 0;
                  const isMatched = liveProgress.matchedIndices.has(idx);
                  const isMissed = liveProgress.missedIndices.has(idx);
                  const color = isMatched
                    ? 'var(--ok)'
                    : isMissed
                      ? 'var(--err)'
                      : isRecording && idx < liveProgress.cursorIndex
                        ? 'var(--text-muted)'
                        : isRecording
                          ? 'var(--text)'
                          : '#8c99ab';

                  return (
                    <span key={`${idx}-${word}`} className="inline-flex items-center">
                      {isCursor && (
                        <span
                          className="inline-block w-[3px] h-[0.9em] mr-1 rounded-full caret-blink"
                          style={{ background: 'var(--accent)' }}
                        />
                      )}
                      <span
                        style={{
                          color,
                          textDecoration: isMissed ? 'underline wavy' : 'none',
                          textDecorationColor: isMissed ? 'var(--err)' : undefined,
                          transition: 'color 0.15s ease',
                        }}
                      >
                        {word}
                      </span>
                    </span>
                  );
                })}
              </p>
            )}

            {/* Subtle live heard transcript preview while speaking */}
            {isRecording && liveTranscript && (
              <div
                className="mt-3 text-xs text-center max-w-lg truncate px-3 py-1 rounded-full surface-muted"
                style={{ color: 'var(--text-muted)' }}
              >
                heard: “{liveTranscript.slice(-64)}”
              </div>
            )}

            {/* Hero mic right above the fold */}
            <WaveformRecorder
              isRecording={isRecording}
              isBusy={isBusy}
              elapsedSec={elapsedSec}
              sessionLength={sessionLength}
              stream={micStream}
              micError={micError}
              onStart={startRecording}
              onStop={stopRecording}
            />
          </div>
        )}
      </main>

      <LeaderboardModal
        open={showLeaderboard}
        audience={audience}
        runs={mergedRuns}
        trickyWords={trickySummary}
        onClose={() => setShowLeaderboard(false)}
        onSelectRun={(run) => setResultRun(run)}
      />

      <CustomPassageModal
        open={showCustom}
        onClose={() => setShowCustom(false)}
        onSave={handleSaveCustom}
      />
    </div>
  );
}

export default App;
