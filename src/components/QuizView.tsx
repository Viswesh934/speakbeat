import { useCallback, useEffect, useRef, useState } from 'react';
import quotesy from 'quotesy';
import { RotateCcw, Volume2 } from 'lucide-react';
import { generate as generateWords } from 'random-words';
import type { Audience } from '../data/passages';
import { speakPronunciation, stopPronunciation } from '../lib/pronunciation';

type QuestionKind = 'listen' | 'blank';

interface QuizQuestion {
  kind: QuestionKind;
  prompt: string;
  answer: string;
  options: string[];
}

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildQuestion(audience: Audience): QuizQuestion {
  const minLen = audience === 'kids' ? 4 : 5;
  const maxLen = audience === 'kids' ? 7 : 11;

  if (Math.random() < 0.5) {
    // Dictation round: type what you hear (no multiple-choice crutches!)
    const word = (
      (generateWords({ exactly: 1, minLength: minLen, maxLength: maxLen }) as string[])[0] ??
      'rhythm'
    ).toLowerCase();
    return {
      kind: 'listen',
      prompt: 'Type the word you heard',
      answer: word,
      options: [],
    };
  }

  // Real-quote fill-in-the-blank round (no repetitive txtgen templates!)
  let raw = '';
  for (let i = 0; i < 10; i++) {
    const candidate = quotesy.random().text.replace(/\s+/g, ' ').trim();
    const wc = candidate.split(' ').length;
    if (wc >= 7 && wc <= 24) {
      raw = candidate;
      break;
    }
    raw = candidate;
  }

  const words = raw.split(/\s+/);
  const candidateIdx = words.findIndex((w, i) => {
    if (i === 0) return false;
    const clean = w.replace(/[^a-zA-Z]/g, '');
    return clean.length >= 5 && clean.length <= 10;
  });

  if (candidateIdx === -1) {
    const word = (
      (generateWords({ exactly: 1, minLength: minLen, maxLength: maxLen }) as string[])[0] ??
      'rhythm'
    ).toLowerCase();
    return {
      kind: 'listen',
      prompt: 'Type the word you heard',
      answer: word,
      options: [],
    };
  }

  const answer = words[candidateIdx].replace(/[^a-zA-Z]/g, '').toLowerCase();
  const blanked = words.map((w, idx) => (idx === candidateIdx ? '_____' : w)).join(' ');
  const extras = (generateWords({
    exactly: 6,
    minLength: Math.max(4, answer.length - 2),
    maxLength: answer.length + 2,
  }) as string[]).filter((w) => w.toLowerCase() !== answer);

  return {
    kind: 'blank',
    prompt: blanked,
    answer,
    options: shuffle([answer, ...Array.from(new Set(extras)).slice(0, 3)]),
  };
}

export function QuizView({
  audience,
  durationSec,
}: {
  audience: Audience;
  durationSec: number;
}) {
  const [phase, setPhase] = useState<'ready' | 'running' | 'done'>('ready');
  const [timeLeft, setTimeLeft] = useState<number>(durationSec);
  const [question, setQuestion] = useState<QuizQuestion>(() => buildQuestion(audience));
  const [picked, setPicked] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [stats, setStats] = useState({ correct: 0, total: 0, streak: 0, bestStreak: 0 });
  const timerRef = useRef<number | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const stopTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const loadNext = useCallback(() => {
    const next = buildQuestion(audience);
    setQuestion(next);
    setPicked(null);
    setTyped('');
    if (next.kind === 'listen') {
      speakPronunciation(next.answer, 0.88);
      setTimeout(() => inputRef.current?.focus(), 0);
    } else {
      stopPronunciation();
    }
  }, [audience]);

  useEffect(() => {
    stopTimer();
    stopPronunciation();
    setPhase('ready');
    setTimeLeft(durationSec);
    setTyped('');
    setPicked(null);
    setStats({ correct: 0, total: 0, streak: 0, bestStreak: 0 });
  }, [audience, durationSec]);

  useEffect(() => {
    return () => {
      stopTimer();
      stopPronunciation();
    };
  }, []);

  const startRound = () => {
    setStats({ correct: 0, total: 0, streak: 0, bestStreak: 0 });
    setTimeLeft(durationSec);
    setPhase('running');
    loadNext();

    const endAt = Date.now() + durationSec * 1000;
    stopTimer();
    timerRef.current = window.setInterval(() => {
      const rem = Math.max(0, (endAt - Date.now()) / 1000);
      setTimeLeft(rem);
      if (rem <= 0) {
        stopTimer();
        stopPronunciation();
        setPhase('done');
      }
    }, 100);
  };

  const submitAnswer = (value: string) => {
    if (picked !== null || phase !== 'running') return;
    const cleaned = value.trim().toLowerCase();
    if (!cleaned) return;
    setPicked(cleaned);
    const ok = cleaned === question.answer;
    setStats((s) => {
      const streak = ok ? s.streak + 1 : 0;
      return {
        correct: s.correct + (ok ? 1 : 0),
        total: s.total + 1,
        streak,
        bestStreak: Math.max(s.bestStreak, streak),
      };
    });
    window.setTimeout(loadNext, ok ? 320 : 750);
  };

  const progressPct = Math.max(0, Math.min(100, (timeLeft / durationSec) * 100));
  const pct = stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0;

  if (phase === 'ready') {
    return (
      <div className="w-full flex flex-col items-center justify-center gap-6 py-8">
        <div className="text-center flex flex-col gap-2">
          <div className="font-display text-4xl sm:text-5xl font-bold tracking-tight" style={{ color: 'var(--text)' }}>
            Beat the clock.
          </div>
          <div className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Type what you hear & fill real quotes — {durationSec}s sprint.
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
    );
  }

  if (phase === 'done') {
    return (
      <div className="w-full max-w-2xl mx-auto flex flex-col items-center gap-6 py-6">
        <div className="surface rounded-2xl w-full grid grid-cols-3 overflow-hidden">
          <div className="p-5 border-r text-center" style={{ borderColor: 'var(--border)' }}>
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>score</div>
            <div className="font-display text-4xl font-bold tabular-nums mt-1" style={{ color: 'var(--accent)' }}>
              {stats.correct}
            </div>
          </div>
          <div className="p-5 border-r text-center" style={{ borderColor: 'var(--border)' }}>
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>accuracy</div>
            <div className="font-display text-4xl font-bold tabular-nums mt-1" style={{ color: 'var(--ok)' }}>
              {pct}%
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
      {/* Full-width countdown bar */}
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

      {question.kind === 'listen' ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitAnswer(typed);
          }}
          className="w-full max-w-md flex flex-col items-center gap-5"
        >
          <button
            type="button"
            onClick={() => {
              speakPronunciation(question.answer, 0.85);
              inputRef.current?.focus();
            }}
            className="flex items-center gap-2.5 px-7 py-3.5 rounded-full text-sm font-bold cursor-pointer border-0 hover:opacity-90"
            style={{
              background: 'var(--accent)',
              color: '#ffffff',
              boxShadow: '0 0 0 8px var(--accent-soft)',
            }}
          >
            <Volume2 className="w-4 h-4" />
            Replay word
          </button>

          <input
            ref={inputRef}
            type="text"
            value={typed}
            onChange={(e) => setTyped(e.target.value.replace(/[^a-zA-Z]/g, ''))}
            autoFocus
            autoComplete="off"
            spellCheck={false}
            placeholder="Type what you hear & press Enter"
            className="bg-transparent border-0 border-b-2 pb-2 text-center font-mono-ui text-2xl tracking-[0.16em] uppercase outline-none w-full"
            style={{
              color:
                picked === null
                  ? 'var(--text)'
                  : picked === question.answer
                    ? 'var(--ok)'
                    : 'var(--err)',
              borderColor:
                picked === null
                  ? 'var(--border-strong)'
                  : picked === question.answer
                    ? 'var(--ok)'
                    : 'var(--err)',
            }}
            aria-label="Type dictated word"
          />

          <div className="h-6 text-sm font-medium">
            {picked !== null && picked !== question.answer && (
              <span style={{ color: 'var(--err)' }}>
                was <strong className="uppercase tracking-wider" style={{ color: 'var(--ok)' }}>{question.answer}</strong>
              </span>
            )}
          </div>
        </form>
      ) : (
        <>
          <p className="font-display text-2xl sm:text-3xl leading-relaxed text-center m-0 max-w-2xl" style={{ color: 'var(--text)' }}>
            {question.prompt}
          </p>

          <div className="grid grid-cols-2 gap-3 w-full max-w-xl">
            {question.options.map((opt) => {
              const isAnswer = opt === question.answer;
              const isSelected = opt === picked;
              let bg = 'var(--surface)';
              let border = 'var(--border)';
              let color = 'var(--text)';
              if (picked !== null) {
                if (isAnswer) {
                  bg = 'var(--ok-soft)';
                  border = 'var(--ok)';
                  color = 'var(--ok)';
                } else if (isSelected) {
                  bg = 'var(--err-soft)';
                  border = 'var(--err)';
                  color = 'var(--err)';
                } else {
                  color = 'var(--text-muted)';
                }
              }
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => submitAnswer(opt)}
                  disabled={picked !== null}
                  className="px-5 py-4 rounded-xl text-base font-semibold cursor-pointer border transition-colors lowercase"
                  style={{ background: bg, borderColor: border, color }}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
