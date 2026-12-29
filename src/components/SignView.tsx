import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, ChevronsRight, Lightbulb, Mic, RotateCcw, Square, Volume2, X } from 'lucide-react';
import { generate as generateWords } from 'random-words';
import type { Audience } from '../data/passages';
import { MORSE_MAP, playMorseWord, toPrettyMorse } from '../lib/morse';

type SignKind = 'asl' | 'morse';

interface RoundAttempt {
  word: string;
  said: string;
  ok: boolean;
}

interface SpeechRecognitionResultItem {
  isFinal: boolean;
  0: { transcript: string };
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: { resultIndex?: number; results: ArrayLike<SpeechRecognitionResultItem> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechCtor(): (new () => SpeechRecognitionLike) | null {
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function pickSignWord(audience: Audience, prev?: string): string {
  for (let i = 0; i < 6; i++) {
    const words = generateWords({
      exactly: 1,
      minLength: 3,
      maxLength: audience === 'kids' ? 4 : 5,
    }) as string[];
    const candidate = (words[0] ?? 'hello').toLowerCase().replace(/[^a-z]/g, '');
    if (candidate && candidate !== prev) return candidate;
  }
  return 'hello';
}

const ALPHABET = Object.keys(MORSE_MAP);

export function SignView({
  audience,
  durationSec,
}: {
  audience: Audience;
  durationSec: number;
}) {
  const [kind, setKind] = useState<SignKind>('asl');
  const [showGuide, setShowGuide] = useState(false);

  const [phase, setPhase] = useState<'ready' | 'running' | 'done'>('ready');
  const [timeLeft, setTimeLeft] = useState<number>(durationSec);
  const [word, setWord] = useState<string>(() => pickSignWord(audience));
  const [revealedCount, setRevealedCount] = useState(0);
  const [isListening, setIsListening] = useState(false);
  const [heard, setHeard] = useState('');
  const [result, setResult] = useState<'idle' | 'ok' | 'miss'>('idle');
  const [stats, setStats] = useState({ right: 0, total: 0, streak: 0, bestStreak: 0 });
  const [history, setHistory] = useState<RoundAttempt[]>([]);

  const timerRef = useRef<number | null>(null);
  const advanceTimerRef = useRef<number | null>(null);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const phaseRef = useRef<'ready' | 'running' | 'done'>('ready');
  const wordRef = useRef<string>(word);
  const kindRef = useRef<SignKind>(kind);
  const showGuideRef = useRef<boolean>(showGuide);
  const lockedRef = useRef<boolean>(false);
  const lastResultIdxRef = useRef<number>(0);

  phaseRef.current = phase;
  wordRef.current = word;
  kindRef.current = kind;
  showGuideRef.current = showGuide;

  const clearTimers = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  };

  const stopListening = useCallback(() => {
    if (recRef.current) {
      const r = recRef.current;
      recRef.current = null;
      r.onend = null;
      r.onerror = null;
      r.onresult = null;
      try {
        r.stop();
      } catch {
        // ignore
      }
    }
    setIsListening(false);
  }, []);

  const advanceWord = useCallback(
    (delayMs: number) => {
      if (advanceTimerRef.current !== null) {
        window.clearTimeout(advanceTimerRef.current);
      }
      advanceTimerRef.current = window.setTimeout(() => {
        if (phaseRef.current !== 'running') return;
        const next = pickSignWord(audience, wordRef.current);
        wordRef.current = next;
        setWord(next);
        setHeard('');
        setResult('idle');
        setRevealedCount(0);
        lockedRef.current = false;
        if (kindRef.current === 'morse') {
          playMorseWord(next);
        }
      }, delayMs);
    },
    [audience]
  );

  const recordAnswer = useCallback(
    (saidRaw: string, ok: boolean) => {
      if (lockedRef.current || phaseRef.current !== 'running') return;
      lockedRef.current = true;
      const target = wordRef.current;
      setResult(ok ? 'ok' : 'miss');
      setHistory((prev) => [...prev, { word: target, said: saidRaw.trim(), ok }]);
      setStats((s) => {
        const streak = ok ? s.streak + 1 : 0;
        return {
          right: s.right + (ok ? 1 : 0),
          total: s.total + 1,
          streak,
          bestStreak: Math.max(s.bestStreak, streak),
        };
      });
      advanceWord(ok ? 380 : 850);
    },
    [advanceWord]
  );

  // Keep a single continuous recognition session alive for the entire sprint
  const ensureListening = useCallback(() => {
    if (recRef.current || phaseRef.current !== 'running' || showGuideRef.current) return;
    const Ctor = getSpeechCtor();
    if (!Ctor) return;

    try {
      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'en-US';
      lastResultIdxRef.current = 0;

      rec.onresult = (ev) => {
        if (lockedRef.current || phaseRef.current !== 'running') return;

        // Inspect only new results since our last handled index
        const startIdx = Math.max(ev.resultIndex ?? 0, lastResultIdxRef.current);
        let latestText = '';
        let hasFinal = false;

        for (let i = startIdx; i < ev.results.length; i++) {
          const item = ev.results[i];
          const text = item?.[0]?.transcript ?? '';
          if (text) {
            latestText = text.trim().toLowerCase();
            if (item.isFinal) {
              hasFinal = true;
              lastResultIdxRef.current = i + 1;
            }
          }
        }

        if (!latestText) return;
        setHeard(latestText);

        const tokens = latestText.replace(/[^a-z\s]/g, '').split(/\s+/).filter(Boolean);
        const target = wordRef.current;

        if (tokens.includes(target)) {
          recordAnswer(latestText, true);
        } else if (hasFinal && tokens.length > 0) {
          recordAnswer(latestText, false);
        }
      };

      rec.onerror = () => {
        // Restart seamlessly on transient errors while still running
      };

      rec.onend = () => {
        recRef.current = null;
        setIsListening(false);
        if (phaseRef.current === 'running' && !showGuideRef.current) {
          window.setTimeout(() => ensureListening(), 150);
        }
      };

      recRef.current = rec;
      rec.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
    }
  }, [recordAnswer]);

  useEffect(() => {
    clearTimers();
    stopListening();
    lockedRef.current = false;
    setPhase('ready');
    setTimeLeft(durationSec);
    const initial = pickSignWord(audience);
    wordRef.current = initial;
    setWord(initial);
    setRevealedCount(0);
    setHeard('');
    setResult('idle');
    setStats({ right: 0, total: 0, streak: 0, bestStreak: 0 });
    setHistory([]);
  }, [audience, durationSec, kind, stopListening]);

  useEffect(() => {
    return () => {
      clearTimers();
      stopListening();
    };
  }, [stopListening]);

  // Pause/resume mic when opening/closing the guide during a sprint
  useEffect(() => {
    if (showGuide) {
      stopListening();
    } else if (phase === 'running') {
      ensureListening();
    }
  }, [ensureListening, phase, showGuide, stopListening]);

  const startRound = () => {
    clearTimers();
    stopListening();
    lockedRef.current = false;
    const next = pickSignWord(audience);
    wordRef.current = next;
    setStats({ right: 0, total: 0, streak: 0, bestStreak: 0 });
    setHistory([]);
    setHeard('');
    setResult('idle');
    setRevealedCount(0);
    setWord(next);
    setTimeLeft(durationSec);
    setPhase('running');
    phaseRef.current = 'running';

    if (kind === 'morse') {
      playMorseWord(next);
    }
    ensureListening();

    const endAt = Date.now() + durationSec * 1000;
    timerRef.current = window.setInterval(() => {
      const rem = Math.max(0, (endAt - Date.now()) / 1000);
      setTimeLeft(rem);
      if (rem <= 0) {
        clearTimers();
        stopListening();
        setPhase('done');
      }
    }, 100);
  };

  const handleSkip = () => {
    if (lockedRef.current || phase !== 'running') return;
    recordAnswer('skipped', false);
  };

  const progressPct = Math.max(0, Math.min(100, (timeLeft / durationSec) * 100));
  const missedItems = history.filter((h) => !h.ok);
  const accuracy = stats.total > 0 ? Math.round((stats.right / stats.total) * 100) : 0;

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col items-center gap-6 py-2">
      {/* Level 3: Sub-mode ghost chips */}
      <div className="flex items-center gap-2 text-[11px]">
        {(['asl', 'morse'] as SignKind[]).map((k) => {
          const active = kind === k;
          return (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              className="px-2.5 py-1 rounded-md font-semibold cursor-pointer uppercase tracking-wider border transition-colors"
              style={{
                background: active ? 'var(--surface-muted)' : 'transparent',
                borderColor: active ? 'var(--border-strong)' : 'transparent',
                color: active ? 'var(--text)' : 'var(--text-muted)',
              }}
            >
              {k}
            </button>
          );
        })}

        <span className="w-px h-3 mx-1" style={{ background: 'var(--border)' }} />

        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className="flex items-center gap-1 px-2 py-1 rounded-md font-medium cursor-pointer bg-transparent border-0 hover:opacity-80"
          style={{ color: 'var(--text-muted)' }}
        >
          <BookOpen className="w-3 h-3" />
          Guide
        </button>
      </div>

      {phase === 'ready' && (
        <div className="w-full flex flex-col items-center justify-center gap-6 py-6">
          <div className="text-center flex flex-col gap-2">
            <div className="font-display text-4xl sm:text-5xl font-bold tracking-tight" style={{ color: 'var(--text)' }}>
              {kind === 'asl' ? 'Read the signs. Say it.' : 'Decode the dots. Say it.'}
            </div>
            <div className="text-sm" style={{ color: 'var(--text-muted)' }}>
              {kind === 'asl'
                ? `ASL fingerspelling sprint — ${durationSec}s hands-free.`
                : `Morse code sprint with audio tones — ${durationSec}s hands-free.`}
            </div>
          </div>
          <button
            type="button"
            onClick={startRound}
            className="px-8 py-3.5 rounded-full text-sm font-bold cursor-pointer border-0 hover:opacity-90"
            style={{
              background: 'var(--accent)',
              color: '#ffffff',
              boxShadow: '0 0 0 8px var(--accent-soft)',
            }}
          >
            Start {durationSec}s round
          </button>
        </div>
      )}

      {phase === 'done' && (
        <div className="w-full max-w-2xl mx-auto flex flex-col items-center gap-5 py-4">
          <div className="surface rounded-2xl w-full grid grid-cols-3 overflow-hidden">
            <div className="p-4 border-r text-center" style={{ borderColor: 'var(--border)' }}>
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>right</div>
              <div className="font-display text-3xl font-bold tabular-nums mt-1" style={{ color: 'var(--accent)' }}>
                {stats.right}/{stats.total}
              </div>
            </div>
            <div className="p-4 border-r text-center" style={{ borderColor: 'var(--border)' }}>
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>accuracy</div>
              <div className="font-display text-3xl font-bold tabular-nums mt-1" style={{ color: 'var(--ok)' }}>
                {accuracy}%
              </div>
            </div>
            <div className="p-4 text-center">
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>best streak</div>
              <div className="font-display text-3xl font-bold tabular-nums mt-1" style={{ color: 'var(--text)' }}>
                {stats.bestStreak}
              </div>
            </div>
          </div>

          {/* Review missed words with their real ASL/Morse codes */}
          {missedItems.length > 0 && (
            <div className="surface rounded-2xl w-full p-4 max-h-[220px] overflow-y-auto flex flex-col gap-2.5">
              <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                Missed ({missedItems.length})
              </div>
              {missedItems.map((item, idx) => (
                <div
                  key={`${item.word}-${idx}`}
                  className="surface-muted rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-display text-sm font-bold uppercase" style={{ color: 'var(--ok)' }}>
                      {item.word}
                    </span>
                    <span className="truncate" style={{ color: 'var(--err)' }}>
                      {item.said === 'skipped' ? 'skipped' : `said “${item.said}”`}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {kind === 'asl' ? (
                      item.word.split('').map((ch, i) => (
                        <img
                          key={i}
                          src={`/asl/${ch}.svg`}
                          alt={ch.toUpperCase()}
                          className="w-6 h-7 object-contain asl-hand"
                        />
                      ))
                    ) : (
                      <button
                        type="button"
                        onClick={() => playMorseWord(item.word)}
                        className="font-mono-ui text-[11px] font-bold bg-transparent border-0 cursor-pointer px-1"
                        style={{ color: 'var(--accent)' }}
                        title="Play Morse tone"
                      >
                        {item.word.split('').map((ch) => toPrettyMorse(MORSE_MAP[ch] ?? '')).join('  ')}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={startRound}
            className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold cursor-pointer border-0 hover:opacity-90"
            style={{ background: 'var(--accent)', color: '#ffffff' }}
          >
            <RotateCcw className="w-4 h-4" />
            Play again
          </button>
        </div>
      )}

      {phase === 'running' && (
        <>
          {/* Full-width slim countdown bar */}
          <div className="w-full flex flex-col gap-2">
            <div className="flex items-center justify-between text-sm font-semibold tabular-nums">
              <span style={{ color: timeLeft < 5 ? 'var(--err)' : 'var(--accent)' }}>
                {timeLeft.toFixed(1)}s
              </span>
              <span style={{ color: 'var(--text-muted)' }}>
                {stats.right}/{stats.total}
                {stats.streak > 1 ? ` · streak ${stats.streak}` : ''}
              </span>
            </div>
            <div className="w-full h-1 rounded-full overflow-hidden" style={{ background: 'var(--surface-muted)' }}>
              <div
                className="h-full transition-all duration-100"
                style={{
                  width: `${progressPct}%`,
                  background: timeLeft < 5 ? 'var(--err)' : 'var(--accent)',
                }}
              />
            </div>
          </div>

          {/* Visual ASL hands OR Morse code cards */}
          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 py-2">
            {word.split('').map((ch, idx) => (
              <div
                key={`${word}-${idx}`}
                className="surface rounded-2xl p-3 flex flex-col items-center gap-2 transition-colors min-w-[78px]"
                style={{
                  borderColor:
                    result === 'ok'
                      ? 'var(--ok)'
                      : result === 'miss'
                        ? 'var(--err)'
                        : 'var(--border)',
                  background:
                    result === 'ok'
                      ? 'var(--ok-soft)'
                      : result === 'miss'
                        ? 'var(--err-soft)'
                        : 'var(--surface)',
                }}
              >
                {kind === 'asl' ? (
                  <img
                    src={`/asl/${ch}.svg`}
                    alt={`ASL sign for letter ${idx + 1}`}
                    className="w-16 h-20 sm:w-20 sm:h-24 object-contain select-none asl-hand"
                    draggable={false}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => playMorseWord(ch)}
                    className="h-20 sm:h-24 px-3 flex items-center justify-center font-mono-ui text-2xl sm:text-3xl font-bold tracking-widest bg-transparent border-0 cursor-pointer"
                    style={{
                      color:
                        result === 'ok'
                          ? 'var(--ok)'
                          : result === 'miss'
                            ? 'var(--err)'
                            : 'var(--accent)',
                    }}
                    title="Play letter tone"
                  >
                    {toPrettyMorse(MORSE_MAP[ch] ?? '')}
                  </button>
                )}
                <span
                  className="font-mono-ui text-xs font-bold uppercase h-4"
                  style={{ color: result === 'ok' ? 'var(--ok)' : 'var(--text-muted)' }}
                >
                  {idx < revealedCount || result !== 'idle' ? ch : ''}
                </span>
              </div>
            ))}
          </div>

          {/* Controls */}
          <div className="flex items-center gap-3">
            {kind === 'morse' && (
              <button
                type="button"
                onClick={() => playMorseWord(word)}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-medium cursor-pointer surface hover:border-[var(--border-strong)]"
                style={{ color: 'var(--text)' }}
              >
                <Volume2 className="w-3.5 h-3.5" />
                Tone
              </button>
            )}

            <button
              type="button"
              onClick={() => (isListening ? stopListening() : ensureListening())}
              className={`flex items-center gap-2 px-6 py-2.5 rounded-full text-xs font-bold cursor-pointer border-0 transition-all ${
                isListening ? 'recording-pulse' : ''
              }`}
              style={{
                background: isListening ? 'var(--err)' : 'var(--accent)',
                color: '#ffffff',
                boxShadow: isListening ? '0 0 0 6px var(--err-soft)' : '0 0 0 6px var(--accent-soft)',
              }}
            >
              {isListening ? <Square className="w-3.5 h-3.5 fill-current" /> : <Mic className="w-3.5 h-3.5" />}
              {isListening ? 'Mic live' : 'Start mic'}
            </button>

            <button
              type="button"
              disabled={revealedCount >= Math.max(1, Math.floor(word.length / 2))}
              onClick={() =>
                setRevealedCount((c) => Math.min(Math.max(1, Math.floor(word.length / 2)), c + 1))
              }
              title="Reveal a letter hint"
              aria-label="Hint"
              className="p-2.5 rounded-full cursor-pointer surface hover:border-[var(--accent)] disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
              style={{ color: revealedCount > 0 ? 'var(--accent)' : 'var(--text-muted)' }}
            >
              <Lightbulb className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleSkip}
              title="Skip word"
              aria-label="Skip"
              className="p-2.5 rounded-full cursor-pointer surface hover:border-[var(--border-strong)] transition-colors"
              style={{ color: 'var(--text-muted)' }}
            >
              <ChevronsRight className="w-4 h-4" />
            </button>
          </div>

          <div
            className="h-5 text-xs font-medium"
            style={{
              color:
                result === 'ok'
                  ? 'var(--ok)'
                  : result === 'miss'
                    ? 'var(--err)'
                    : 'var(--text-muted)',
            }}
          >
            {result === 'miss'
              ? `was “${word}”${heard ? ` · heard “${heard}”` : ''}`
              : heard
                ? `heard: “${heard}”`
                : ''}
          </div>
        </>
      )}

      {/* A-Z Reference Guide Modal */}
      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(0, 0, 0, 0.78)' }}
          onClick={() => setShowGuide(false)}
        >
          <div
            className="surface rounded-2xl w-full max-w-3xl max-h-[85vh] overflow-y-auto p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <div className="font-display text-lg font-bold" style={{ color: 'var(--text)' }}>
                {kind === 'asl' ? 'ASL Alphabet Guide' : 'Morse Code Guide (click to hear)'}
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-lg cursor-pointer bg-transparent border-0"
                style={{ color: 'var(--text-muted)' }}
                aria-label="Close guide"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {kind === 'asl' ? (
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2.5">
                {ALPHABET.map((ch) => (
                  <div
                    key={ch}
                    className="surface-muted rounded-xl p-2 flex flex-col items-center gap-1.5"
                  >
                    <img
                      src={`/asl/${ch}.svg`}
                      alt={`ASL ${ch.toUpperCase()}`}
                      className="w-12 h-14 object-contain select-none asl-hand"
                      draggable={false}
                    />
                    <span className="font-mono-ui text-xs font-bold uppercase" style={{ color: 'var(--text)' }}>
                      {ch}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {ALPHABET.map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => playMorseWord(ch)}
                    className="surface-muted rounded-xl px-3 py-2.5 flex items-center justify-between cursor-pointer hover:border-[var(--accent)] transition-colors"
                  >
                    <span className="font-display text-sm font-bold uppercase" style={{ color: 'var(--text)' }}>
                      {ch}
                    </span>
                    <span className="font-mono-ui text-sm font-bold tracking-wider" style={{ color: 'var(--accent)' }}>
                      {toPrettyMorse(MORSE_MAP[ch])}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
