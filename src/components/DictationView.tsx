import { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, RotateCcw, Square, Volume2 } from 'lucide-react';
import { generateDictationWord, type Audience } from '../data/passages';
import { speakPronunciation, stopPronunciation } from '../lib/pronunciation';

interface DictationViewProps {
  audience: Audience;
  durationSec: number; // 15 | 30 | 60
}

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

const SPOKEN_LETTER_MAP: Record<string, string> = {
  a: 'a', ay: 'a', aye: 'a', eh: 'a',
  b: 'b', bee: 'b', be: 'b',
  c: 'c', see: 'c', sea: 'c',
  d: 'd', dee: 'd',
  e: 'e', ee: 'e',
  f: 'f', eff: 'f', ef: 'f',
  g: 'g', gee: 'g', ji: 'g',
  h: 'h', aitch: 'h', etch: 'h',
  i: 'i', eye: 'i',
  j: 'j', jay: 'j',
  k: 'k', kay: 'k',
  l: 'l', el: 'l', ell: 'l',
  m: 'm', em: 'm',
  n: 'n', en: 'n',
  o: 'o', oh: 'o',
  p: 'p', pee: 'p', pea: 'p',
  q: 'q', cue: 'q', queue: 'q',
  r: 'r', are: 'r', ar: 'r',
  s: 's', ess: 's', es: 's',
  t: 't', tee: 't', tea: 't',
  u: 'u', you: 'u',
  v: 'v', vee: 'v',
  w: 'w', doubleyou: 'w',
  x: 'x', ex: 'x',
  y: 'y', why: 'y',
  z: 'z', zee: 'z', zed: 'z',
};

function parseSpokenSpelling(transcript: string): string {
  const normalized = transcript
    .toLowerCase()
    .replace(/double\s+u/g, 'doubleyou')
    .replace(/[^a-z\s]/g, ' ')
    .trim();
  if (!normalized) return '';
  const tokens = normalized.split(/\s+/);
  const letters: string[] = [];
  for (const tok of tokens) {
    if (tok.length === 1) letters.push(tok);
    else if (SPOKEN_LETTER_MAP[tok]) letters.push(SPOKEN_LETTER_MAP[tok]);
    else if (tokens.length === 1) return tok;
    else letters.push(tok[0]);
  }
  return letters.join('');
}

export function DictationView({ audience, durationSec }: DictationViewProps) {
  const [phase, setPhase] = useState<'ready' | 'running' | 'done'>('ready');
  const [timeLeft, setTimeLeft] = useState<number>(durationSec);
  const [target, setTarget] = useState<string>(() => generateDictationWord(audience));
  const [attempt, setAttempt] = useState('');
  const [feedback, setFeedback] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [isListening, setIsListening] = useState(false);
  const [stats, setStats] = useState({ total: 0, correct: 0, streak: 0, bestStreak: 0 });

  const inputRef = useRef<HTMLInputElement | null>(null);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const timerRef = useRef<number | null>(null);
  const phaseRef = useRef<'ready' | 'running' | 'done'>('ready');
  const autoCheckLockRef = useRef<boolean>(false);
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

  // Reset cleanly when duration or age level changes
  useEffect(() => {
    stopTimer();
    stopListening();
    stopPronunciation();
    setPhase('ready');
    setTimeLeft(durationSec);
    setTarget(generateDictationWord(audience));
    setAttempt('');
    setFeedback('idle');
    setStats({ total: 0, correct: 0, streak: 0, bestStreak: 0 });
  }, [audience, durationSec, stopListening]);

  useEffect(() => {
    return () => {
      stopTimer();
      stopListening();
      stopPronunciation();
    };
  }, [stopListening]);

  const listenForSpelling = useCallback((expectedWord: string) => {
    const Ctor = getSpeechCtor();
    if (!Ctor || phaseRef.current !== 'running') return;
    stopListening();

    try {
      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'en-US';
      rec.onresult = (ev) => {
        if (autoCheckLockRef.current || phaseRef.current !== 'running') return;
        const parts: string[] = [];
        for (let i = 0; i < ev.results.length; i++) {
          const chunk = ev.results[i]?.[0]?.transcript ?? '';
          if (chunk) parts.push(chunk);
        }
        const parsed = parseSpokenSpelling(parts.join(' '));
        if (!parsed) return;
        setAttempt(parsed.slice(0, expectedWord.length + 2));

        // Auto-check the moment user has spelled enough letters — zero button clicks!
        if (parsed.length >= expectedWord.length) {
          autoCheckLockRef.current = true;
          const ok = parsed.slice(0, expectedWord.length).toLowerCase() === expectedWord.toLowerCase();
          stopListening();
          setFeedback(ok ? 'correct' : 'wrong');
          setStats((s) => {
            const streak = ok ? s.streak + 1 : 0;
            return {
              total: s.total + 1,
              correct: s.correct + (ok ? 1 : 0),
              streak,
              bestStreak: Math.max(s.bestStreak, streak),
            };
          });
          window.setTimeout(() => {
            if (phaseRef.current !== 'running') return;
            const next = generateDictationWord(audience);
            autoCheckLockRef.current = false;
            setTarget(next);
            setAttempt('');
            setFeedback('idle');
            speakPronunciation(next, 0.9);
            window.setTimeout(() => listenForSpelling(next), 950);
          }, ok ? 380 : 750);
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
  }, [audience, stopListening]);

  const startRound = () => {
    const word = generateDictationWord(audience);
    autoCheckLockRef.current = false;
    setTarget(word);
    setAttempt('');
    setFeedback('idle');
    setStats({ total: 0, correct: 0, streak: 0, bestStreak: 0 });
    setTimeLeft(durationSec);
    setPhase('running');
    phaseRef.current = 'running';
    speakPronunciation(word, 0.9);
    setTimeout(() => inputRef.current?.focus(), 0);
    // Automatically open mic after speaking the word — completely hands-free!
    window.setTimeout(() => listenForSpelling(word), 950);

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

  const nextWord = useCallback(() => {
    const word = generateDictationWord(audience);
    autoCheckLockRef.current = false;
    setTarget(word);
    setAttempt('');
    setFeedback('idle');
    speakPronunciation(word, 0.9);
    setTimeout(() => inputRef.current?.focus(), 0);
    window.setTimeout(() => listenForSpelling(word), 950);
  }, [audience, listenForSpelling]);

  const toggleVoiceSpell = () => {
    if (isListening) {
      stopListening();
      return;
    }
    const Ctor = getSpeechCtor();
    if (!Ctor) return;
    stopPronunciation();
    setFeedback('idle');

    try {
      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'en-US';
      rec.onresult = (ev) => {
        const parts: string[] = [];
        for (let i = 0; i < ev.results.length; i++) {
          const chunk = ev.results[i]?.[0]?.transcript ?? '';
          if (chunk) parts.push(chunk);
        }
        const parsed = parseSpokenSpelling(parts.join(' '));
        if (parsed) setAttempt(parsed.slice(0, target.length + 4));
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

  const handleCheck = (e: React.FormEvent) => {
    e.preventDefault();
    if (phase !== 'running') return;
    stopListening();
    const cleaned = attempt.trim().toLowerCase();
    if (!cleaned) {
      speakPronunciation(target, 0.9);
      return;
    }
    const ok = cleaned === target.toLowerCase();
    setFeedback(ok ? 'correct' : 'wrong');
    setStats((s) => {
      const streak = ok ? s.streak + 1 : 0;
      return {
        total: s.total + 1,
        correct: s.correct + (ok ? 1 : 0),
        streak,
        bestStreak: Math.max(s.bestStreak, streak),
      };
    });
    window.setTimeout(nextWord, ok ? 350 : 750);
  };

  const progressPct = Math.max(0, Math.min(100, (timeLeft / durationSec) * 100));
  const accuracy = stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0;

  if (phase === 'ready') {
    return (
      <div className="w-full flex flex-col items-center justify-center gap-6 py-8">
        <div className="text-center flex flex-col gap-2">
          <div className="font-display text-4xl sm:text-5xl font-bold tracking-tight" style={{ color: 'var(--text)' }}>
            Hear it. Spell it.
          </div>
          <div className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Race the {durationSec}s clock — type or spell aloud.
          </div>
        </div>
        <button
          type="button"
          onClick={startRound}
          className="px-8 py-3.5 rounded-full text-sm font-bold cursor-pointer border-0 hover:opacity-90 transition-opacity"
          style={{
            background: 'var(--accent)',
            color: '#ffffff',
            boxShadow: '0 0 0 8px var(--accent-soft)',
          }}
        >
          Start {durationSec}s round
        </button>
      </div>
    );
  }

  if (phase === 'done') {
    return (
      <div className="w-full max-w-2xl mx-auto flex flex-col items-center gap-6 py-6">
        <div className="surface rounded-2xl w-full grid grid-cols-3 overflow-hidden">
          <div className="p-5 border-r text-center" style={{ borderColor: 'var(--border)' }}>
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>spelled</div>
            <div className="font-display text-4xl font-bold tabular-nums mt-1" style={{ color: 'var(--accent)' }}>
              {stats.correct}
            </div>
          </div>
          <div className="p-5 border-r text-center" style={{ borderColor: 'var(--border)' }}>
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>accuracy</div>
            <div className="font-display text-4xl font-bold tabular-nums mt-1" style={{ color: 'var(--ok)' }}>
              {accuracy}%
            </div>
          </div>
          <div className="p-5 text-center">
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>best streak</div>
            <div className="font-display text-4xl font-bold tabular-nums mt-1" style={{ color: 'var(--text)' }}>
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
    );
  }

  return (
    <div className="w-full max-w-3xl mx-auto flex flex-col items-center gap-7 py-2">
      {/* Full-width slim countdown bar */}
      <div className="w-full flex flex-col gap-2">
        <div className="flex items-center justify-between text-sm font-semibold tabular-nums">
          <span style={{ color: timeLeft < 5 ? 'var(--err)' : 'var(--accent)' }}>
            {timeLeft.toFixed(1)}s
          </span>
          <span style={{ color: 'var(--text-muted)' }}>
            {stats.correct} / {stats.total}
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

      {/* Big letter slots */}
      <div className="flex flex-wrap justify-center gap-2.5 min-h-[60px]">
        {Array.from({ length: target.length }).map((_, idx) => {
          const ch = attempt[idx] ?? '';
          const isMatch = feedback === 'correct';
          const isWrong = feedback === 'wrong';
          return (
            <span
              key={idx}
              className="w-12 h-14 sm:w-14 sm:h-16 rounded-xl flex items-center justify-center font-display text-3xl font-bold uppercase surface transition-colors"
              style={{
                color: isMatch ? 'var(--ok)' : isWrong ? 'var(--err)' : 'var(--text)',
                borderColor: isMatch
                  ? 'var(--ok)'
                  : isWrong
                    ? 'var(--err)'
                    : ch
                      ? 'var(--accent)'
                      : 'var(--border)',
              }}
            >
              {ch}
            </span>
          );
        })}
      </div>

      {/* Feedback spelling reveal when missed */}
      <div className="h-6 text-sm font-medium">
        {feedback === 'wrong' && (
          <span style={{ color: 'var(--err)' }}>
            was <strong className="uppercase tracking-wider" style={{ color: 'var(--ok)' }}>{target}</strong>
          </span>
        )}
      </div>

      {/* Controls + wide borderless input */}
      <form onSubmit={handleCheck} className="w-full max-w-xl flex flex-col items-center gap-5">
        <input
          ref={inputRef}
          type="text"
          value={attempt}
          onChange={(e) => {
            if (feedback !== 'idle') setFeedback('idle');
            setAttempt(e.target.value.replace(/[^a-zA-Z]/g, ''));
          }}
          autoFocus
          autoComplete="off"
          spellCheck={false}
          placeholder={isListening ? 'Listening for letters...' : 'Scared to speak? Type here...'}
          className="bg-transparent border-0 border-b-2 pb-2 text-center font-mono-ui text-lg tracking-[0.2em] uppercase outline-none w-full"
          style={{ color: 'var(--text)', borderColor: 'var(--border-strong)' }}
          aria-label="Spelling input"
        />

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => speakPronunciation(target, 0.9)}
            className="flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold cursor-pointer border-0 hover:opacity-90"
            style={{ background: 'var(--accent)', color: '#ffffff' }}
          >
            <Volume2 className="w-4 h-4" />
            Listen
          </button>

          <button
            type="button"
            onClick={toggleVoiceSpell}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold cursor-pointer border transition-all ${
              isListening ? 'recording-pulse' : ''
            }`}
            style={{
              background: isListening ? 'var(--err)' : 'var(--surface)',
              color: isListening ? '#ffffff' : 'var(--text)',
              borderColor: isListening ? 'var(--err)' : 'var(--border)',
            }}
          >
            {isListening ? <Square className="w-3.5 h-3.5 fill-current" /> : <Mic className="w-3.5 h-3.5" />}
            {isListening ? 'Stop' : 'Spell aloud'}
          </button>

          <button
            type="submit"
            className="px-5 py-2.5 rounded-full text-xs font-medium cursor-pointer surface hover:border-[var(--border-strong)]"
            style={{ color: 'var(--text)' }}
          >
            Enter
          </button>
        </div>
      </form>
    </div>
  );
}
