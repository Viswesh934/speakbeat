import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Mic, RotateCcw, Square, Volume2, X } from 'lucide-react';
import { generate as generateWords } from 'random-words';
import type { Audience } from '../data/passages';
import { MORSE_MAP, playMorseWord, toPrettyMorse } from '../lib/morse';

type SignKind = 'asl' | 'morse';

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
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

function pickSignWord(audience: Audience): string {
  const words = generateWords({
    exactly: 1,
    minLength: 3,
    maxLength: audience === 'kids' ? 4 : 5,
  }) as string[];
  return (words[0] ?? 'hello').toLowerCase().replace(/[^a-z]/g, '');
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
  const [showLetters, setShowLetters] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [heard, setHeard] = useState('');
  const [matched, setMatched] = useState(false);
  const [stats, setStats] = useState({ right: 0, streak: 0, bestStreak: 0 });

  const timerRef = useRef<number | null>(null);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const phaseRef = useRef<'ready' | 'running' | 'done'>('ready');
  phaseRef.current = phase;

  const stopTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const stopListening = useCallback(() => {
    if (recRef.current) {
      try {
        recRef.current.stop();
      } catch {
        // ignore
      }
      recRef.current = null;
    }
    setIsListening(false);
  }, []);

  useEffect(() => {
    stopTimer();
    stopListening();
    setPhase('ready');
    setTimeLeft(durationSec);
    setWord(pickSignWord(audience));
    setShowLetters(false);
    setHeard('');
    setMatched(false);
    setStats({ right: 0, streak: 0, bestStreak: 0 });
  }, [audience, durationSec, kind, stopListening]);

  useEffect(() => {
    return () => {
      stopTimer();
      stopListening();
    };
  }, [stopListening]);

  const nextWord = useCallback(() => {
    stopListening();
    setHeard('');
    setMatched(false);
    setShowLetters(false);
    setWord(pickSignWord(audience));
  }, [audience, stopListening]);

  // Auto-open mic for each new word during a running sprint
  useEffect(() => {
    if (phase !== 'running' || matched || showGuide) return;
    const Ctor = getSpeechCtor();
    if (!Ctor) return;

    const id = window.setTimeout(() => {
      if (phaseRef.current !== 'running') return;
      try {
        const rec = new Ctor();
        rec.continuous = false;
        rec.interimResults = true;
        rec.lang = 'en-US';
        let hit = false;
        rec.onresult = (ev) => {
          const parts: string[] = [];
          for (let i = 0; i < ev.results.length; i++) {
            const chunk = ev.results[i]?.[0]?.transcript ?? '';
            if (chunk) parts.push(chunk);
          }
          const full = parts.join(' ').trim().toLowerCase();
          setHeard(full);
          const cleanWords = full.replace(/[^a-z\s]/g, '').split(/\s+/);
          if (!hit && cleanWords.includes(word)) {
            hit = true;
            setMatched(true);
            stopListening();
            setStats((s) => {
              const streak = s.streak + 1;
              return {
                right: s.right + 1,
                streak,
                bestStreak: Math.max(s.bestStreak, streak),
              };
            });
            window.setTimeout(nextWord, 450);
          }
        };
        rec.onerror = () => setIsListening(false);
        rec.onend = () => setIsListening(false);
        recRef.current = rec;
        rec.start();
        setIsListening(true);
      } catch {
        setIsListening(false);
      }
    }, 180);

    return () => window.clearTimeout(id);
  }, [matched, nextWord, phase, showGuide, stopListening, word]);

  const startRound = () => {
    const next = pickSignWord(audience);
    setStats({ right: 0, streak: 0, bestStreak: 0 });
    setHeard('');
    setMatched(false);
    setShowLetters(false);
    setWord(next);
    setTimeLeft(durationSec);
    setPhase('running');
    if (kind === 'morse') {
      playMorseWord(next);
    }

    const endAt = Date.now() + durationSec * 1000;
    stopTimer();
    timerRef.current = window.setInterval(() => {
      const rem = Math.max(0, (endAt - Date.now()) / 1000);
      setTimeLeft(rem);
      if (rem <= 0) {
        stopTimer();
        stopListening();
        setPhase('done');
      }
    }, 100);
  };

  const manualToggleMic = () => {
    if (isListening) {
      stopListening();
      return;
    }
    const Ctor = getSpeechCtor();
    if (!Ctor) return;
    setHeard('');
    try {
      const rec = new Ctor();
      rec.continuous = false;
      rec.interimResults = true;
      rec.lang = 'en-US';
      let hit = false;
      rec.onresult = (ev) => {
        const parts: string[] = [];
        for (let i = 0; i < ev.results.length; i++) {
          const chunk = ev.results[i]?.[0]?.transcript ?? '';
          if (chunk) parts.push(chunk);
        }
        const full = parts.join(' ').trim().toLowerCase();
        setHeard(full);
        if (!hit && full.replace(/[^a-z\s]/g, '').split(/\s+/).includes(word)) {
          hit = true;
          setMatched(true);
          stopListening();
          setStats((s) => {
            const streak = s.streak + 1;
            return {
              right: s.right + 1,
              streak,
              bestStreak: Math.max(s.bestStreak, streak),
            };
          });
          window.setTimeout(nextWord, 450);
        }
      };
      rec.onerror = () => setIsListening(false);
      rec.onend = () => setIsListening(false);
      recRef.current = rec;
      rec.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
    }
  };

  const progressPct = Math.max(0, Math.min(100, (timeLeft / durationSec) * 100));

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
        <div className="w-full max-w-xl mx-auto flex flex-col items-center gap-6 py-6">
          <div className="surface rounded-2xl w-full grid grid-cols-2 overflow-hidden">
            <div className="p-5 border-r text-center" style={{ borderColor: 'var(--border)' }}>
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>decoded</div>
              <div className="font-display text-4xl font-bold tabular-nums mt-1" style={{ color: 'var(--accent)' }}>
                {stats.right}
              </div>
            </div>
            <div className="p-5 text-center">
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>best streak</div>
              <div className="font-display text-4xl font-bold tabular-nums mt-1" style={{ color: 'var(--ok)' }}>
                {stats.bestStreak}
              </div>
            </div>
          </div>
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
                {stats.right} right{stats.streak > 1 ? ` · streak ${stats.streak}` : ''}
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
                  borderColor: matched ? 'var(--ok)' : 'var(--border)',
                  background: matched ? 'var(--ok-soft)' : 'var(--surface)',
                }}
              >
                {kind === 'asl' ? (
                  <img
                    src={`/asl/${ch}.svg`}
                    alt={`ASL sign for letter ${idx + 1}`}
                    className="w-16 h-20 sm:w-20 sm:h-24 object-contain select-none"
                    style={{
                      filter: 'invert(1) contrast(1.1)',
                      mixBlendMode: 'screen',
                    }}
                    draggable={false}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => playMorseWord(ch)}
                    className="h-20 sm:h-24 px-3 flex items-center justify-center font-mono-ui text-2xl sm:text-3xl font-bold tracking-widest bg-transparent border-0 cursor-pointer"
                    style={{ color: matched ? 'var(--ok)' : 'var(--accent)' }}
                    title="Play letter tone"
                  >
                    {toPrettyMorse(MORSE_MAP[ch] ?? '')}
                  </button>
                )}
                <span
                  className="font-mono-ui text-xs font-bold uppercase h-4"
                  style={{ color: matched ? 'var(--ok)' : 'var(--text-muted)' }}
                >
                  {showLetters || matched ? ch : ''}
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
              onClick={manualToggleMic}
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
              {isListening ? 'Listening' : 'Speak'}
            </button>

            <button
              type="button"
              onClick={() => setShowLetters((v) => !v)}
              className="px-4 py-2.5 rounded-full text-xs font-medium cursor-pointer surface hover:border-[var(--border-strong)]"
              style={{ color: 'var(--text-muted)' }}
            >
              {showLetters ? 'Hide hint' : 'Hint'}
            </button>

            <button
              type="button"
              onClick={nextWord}
              className="px-4 py-2.5 rounded-full text-xs font-medium cursor-pointer surface hover:border-[var(--border-strong)]"
              style={{ color: 'var(--text-muted)' }}
            >
              Skip
            </button>
          </div>

          <div className="h-5 text-xs" style={{ color: matched ? 'var(--ok)' : 'var(--text-muted)' }}>
            {heard ? `heard: “${heard}”` : ''}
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
                      className="w-12 h-14 object-contain select-none"
                      style={{
                        filter: 'invert(1) contrast(1.1)',
                        mixBlendMode: 'screen',
                      }}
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
