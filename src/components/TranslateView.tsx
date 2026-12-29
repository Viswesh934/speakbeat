import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Mic, RotateCcw, Square, Volume2 } from 'lucide-react';
import { generate as generateWords } from 'random-words';
import type { Audience } from '../data/passages';
import { speakPronunciation, stopPronunciation } from '../lib/pronunciation';

interface TargetLang {
  code: string;
  bcp47: string;
  label: string;
}

const TARGET_LANGS: TargetLang[] = [
  { code: 'es', bcp47: 'es-ES', label: 'Spanish' },
  { code: 'fr', bcp47: 'fr-FR', label: 'French' },
  { code: 'de', bcp47: 'de-DE', label: 'German' },
  { code: 'hi', bcp47: 'hi-IN', label: 'Hindi' },
  { code: 'ja', bcp47: 'ja-JP', label: 'Japanese' },
  { code: 'it', bcp47: 'it-IT', label: 'Italian' },
];

type ModelState = 'checking' | 'ready' | 'needs_download' | 'downloading' | 'unsupported' | 'error';

interface ChromeTranslator {
  translate: (text: string) => Promise<string>;
  destroy?: () => void;
}

interface DownloadProgressEvent {
  loaded: number;
}

interface ChromeTranslatorAPI {
  availability?: (opts: { sourceLanguage: string; targetLanguage: string }) => Promise<string>;
  create: (opts: {
    sourceLanguage: string;
    targetLanguage: string;
    monitor?: (m: { addEventListener: (type: string, cb: (e: DownloadProgressEvent) => void) => void }) => void;
  }) => Promise<ChromeTranslator>;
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

function getTranslatorAPI(): ChromeTranslatorAPI | null {
  const g = self as unknown as { Translator?: ChromeTranslatorAPI };
  return g.Translator ?? null;
}

function generateWord(audience: Audience): string {
  const list = generateWords({
    exactly: 1,
    minLength: audience === 'kids' ? 3 : 4,
    maxLength: audience === 'kids' ? 7 : 10,
  }) as string[];
  return list[0] ?? 'hello';
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[.,!?¿¡'’"“”]/g, '')
    .trim();
}

export function TranslateView({
  audience,
  durationSec,
}: {
  audience: Audience;
  durationSec: number;
}) {
  const [target, setTarget] = useState<TargetLang>(TARGET_LANGS[0]);
  const [modelState, setModelState] = useState<ModelState>('checking');
  const [downloadPct, setDownloadPct] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);

  const [phase, setPhase] = useState<'ready' | 'running' | 'done'>('ready');
  const [timeLeft, setTimeLeft] = useState<number>(durationSec);
  const [sourceWord, setSourceWord] = useState<string>(() => generateWord(audience));
  const [translated, setTranslated] = useState<string>('');
  const [isListening, setIsListening] = useState(false);
  const [heard, setHeard] = useState('');
  const [matchScore, setMatchScore] = useState<number | null>(null);
  const [stats, setStats] = useState({ total: 0, passed: 0, bestStreak: 0, streak: 0 });

  const translatorRef = useRef<ChromeTranslator | null>(null);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const timerRef = useRef<number | null>(null);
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
    let cancelled = false;
    const api = getTranslatorAPI();
    if (!api) {
      setModelState('unsupported');
      return;
    }

    const check = async () => {
      stopTimer();
      stopListening();
      setPhase('ready');
      setTimeLeft(durationSec);
      setModelState('checking');
      setError(null);
      setTranslated('');
      setDownloadPct(0);
      translatorRef.current?.destroy?.();
      translatorRef.current = null;

      try {
        const availability = api.availability
          ? await api.availability({ sourceLanguage: 'en', targetLanguage: target.code })
          : 'available';
        if (cancelled) return;

        if (availability === 'available') {
          const instance = await api.create({ sourceLanguage: 'en', targetLanguage: target.code });
          if (cancelled) {
            instance.destroy?.();
            return;
          }
          translatorRef.current = instance;
          setModelState('ready');
        } else if (availability === 'downloadable' || availability === 'downloading') {
          setModelState('needs_download');
        } else {
          setModelState('unsupported');
          setError(`${target.label} isn’t available in this browser yet.`);
        }
      } catch {
        if (!cancelled) setModelState('needs_download');
      }
    };

    check();
    return () => {
      cancelled = true;
    };
  }, [durationSec, stopListening, target.code, target.label]);

  useEffect(() => {
    if (modelState !== 'ready' || !translatorRef.current || !sourceWord) return;
    let cancelled = false;
    translatorRef.current
      .translate(sourceWord)
      .then((out) => {
        if (!cancelled) setTranslated(out);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [modelState, sourceWord]);

  useEffect(() => {
    return () => {
      stopTimer();
      stopListening();
      stopPronunciation();
      translatorRef.current?.destroy?.();
    };
  }, [stopListening]);

  const handleDownloadModel = async () => {
    const api = getTranslatorAPI();
    if (!api) {
      setModelState('unsupported');
      return;
    }
    setModelState('downloading');
    setDownloadPct(0);
    setError(null);
    try {
      const instance = await api.create({
        sourceLanguage: 'en',
        targetLanguage: target.code,
        monitor(m) {
          m.addEventListener('downloadprogress', (e) => {
            setDownloadPct(Math.min(100, Math.round((e.loaded ?? 0) * 100)));
          });
        },
      });
      translatorRef.current?.destroy?.();
      translatorRef.current = instance;
      setModelState('ready');
    } catch (err) {
      setModelState('error');
      setError(err instanceof Error ? err.message : 'Download failed.');
    }
  };

  const nextWord = useCallback(() => {
    stopListening();
    setHeard('');
    setMatchScore(null);
    setSourceWord(generateWord(audience));
  }, [audience, stopListening]);

  // Auto-open microphone in translate mode whenever a new translated word is ready
  useEffect(() => {
    if (modelState !== 'ready' || phase !== 'running' || !translated || isListening) return;
    const Ctor = getSpeechCtor();
    if (!Ctor) return;

    const timer = window.setTimeout(() => {
      if (phaseRef.current !== 'running') return;
      try {
        const rec = new Ctor();
        rec.continuous = false;
        rec.interimResults = true;
        rec.lang = target.bcp47;
        let scored = false;
        rec.onresult = (ev) => {
          const parts: string[] = [];
          for (let i = 0; i < ev.results.length; i++) {
            const chunk = ev.results[i]?.[0]?.transcript ?? '';
            if (chunk) parts.push(chunk);
          }
          const full = parts.join(' ').trim();
          setHeard(full);
          const tNorm = normalize(translated);
          const sNorm = normalize(full);
          const matched = Boolean(
            tNorm && sNorm && (sNorm === tNorm || sNorm.includes(tNorm) || tNorm.includes(sNorm))
          );
          setMatchScore(matched ? 100 : 0);
          if (matched && !scored) {
            scored = true;
            stopListening();
            setStats((s) => {
              const streak = s.streak + 1;
              return {
                total: s.total + 1,
                passed: s.passed + 1,
                streak,
                bestStreak: Math.max(s.bestStreak, streak),
              };
            });
            window.setTimeout(nextWord, 420);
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

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelState, phase, translated, target.bcp47]);

  const startRound = () => {
    setStats({ total: 0, passed: 0, bestStreak: 0, streak: 0 });
    setHeard('');
    setMatchScore(null);
    setTimeLeft(durationSec);
    setPhase('running');
    setSourceWord(generateWord(audience));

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

  const toggleSpeak = () => {
    if (isListening) {
      stopListening();
      return;
    }
    const Ctor = getSpeechCtor();
    if (!Ctor || !translated) return;
    stopPronunciation();
    setHeard('');
    setMatchScore(null);

    try {
      const rec = new Ctor();
      rec.continuous = false;
      rec.interimResults = true;
      rec.lang = target.bcp47;
      let scored = false;
      rec.onresult = (ev) => {
        const parts: string[] = [];
        for (let i = 0; i < ev.results.length; i++) {
          const chunk = ev.results[i]?.[0]?.transcript ?? '';
          if (chunk) parts.push(chunk);
        }
        const full = parts.join(' ').trim();
        setHeard(full);
        const tNorm = normalize(translated);
        const sNorm = normalize(full);
        const matched = Boolean(tNorm && sNorm && (sNorm === tNorm || sNorm.includes(tNorm) || tNorm.includes(sNorm)));
        setMatchScore(matched ? 100 : 0);
        if (matched && !scored) {
          scored = true;
          stopListening();
          setStats((s) => {
            const streak = s.streak + 1;
            return {
              total: s.total + 1,
              passed: s.passed + 1,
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
    <div className="w-full max-w-3xl mx-auto flex flex-col items-center gap-7 py-2">
      {/* Level 3: Language ghost chips */}
      <div className="flex flex-wrap items-center justify-center gap-1 text-[11px]">
        {TARGET_LANGS.map((l) => {
          const active = l.code === target.code;
          return (
            <button
              key={l.code}
              type="button"
              onClick={() => setTarget(l)}
              className="px-2.5 py-1 rounded-md font-medium cursor-pointer border transition-colors"
              style={{
                background: active ? 'var(--surface-muted)' : 'transparent',
                borderColor: active ? 'var(--border-strong)' : 'transparent',
                color: active ? 'var(--text)' : 'var(--text-muted)',
              }}
            >
              {l.label}
            </button>
          );
        })}
      </div>

      {modelState === 'checking' && (
        <div className="py-10 text-sm" style={{ color: 'var(--text-muted)' }}>
          Checking {target.label}...
        </div>
      )}

      {modelState === 'needs_download' && (
        <div className="py-8 flex flex-col items-center gap-4 text-center">
          <div className="font-display text-2xl font-bold" style={{ color: 'var(--text)' }}>
            Enable {target.label}
          </div>
          <button
            type="button"
            onClick={handleDownloadModel}
            className="flex items-center gap-2 px-6 py-3 rounded-full text-sm font-semibold cursor-pointer border-0 hover:opacity-90"
            style={{ background: 'var(--accent)', color: '#ffffff' }}
          >
            <Download className="w-4 h-4" />
            Download pack
          </button>
        </div>
      )}

      {modelState === 'downloading' && (
        <div className="py-10 w-full max-w-sm flex flex-col items-center gap-3">
          <div className="text-sm font-medium tabular-nums" style={{ color: 'var(--text)' }}>
            Downloading {target.label}... {downloadPct}%
          </div>
          <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--surface-muted)' }}>
            <div
              className="h-full rounded-full transition-all duration-200"
              style={{ width: `${Math.max(6, downloadPct)}%`, background: 'var(--accent)' }}
            />
          </div>
        </div>
      )}

      {(modelState === 'unsupported' || modelState === 'error') && (
        <div className="py-8 text-sm font-medium" style={{ color: 'var(--warn)' }}>
          {error || 'Translation requires recent desktop Chrome.'}
        </div>
      )}

      {modelState === 'ready' && phase === 'ready' && (
        <div className="flex flex-col items-center gap-6 py-6">
          <div className="text-center flex flex-col gap-2">
            <div className="font-display text-4xl sm:text-5xl font-bold tracking-tight" style={{ color: 'var(--text)' }}>
              Speak {target.label}.
            </div>
            <div className="text-sm" style={{ color: 'var(--text-muted)' }}>
              {durationSec}s sprint — see the word, say it in {target.label}.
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

      {modelState === 'ready' && phase === 'done' && (
        <div className="w-full max-w-xl flex flex-col items-center gap-6 py-4">
          <div className="surface rounded-2xl w-full grid grid-cols-2 overflow-hidden">
            <div className="p-5 border-r text-center" style={{ borderColor: 'var(--border)' }}>
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>spoken right</div>
              <div className="font-display text-4xl font-bold tabular-nums mt-1" style={{ color: 'var(--accent)' }}>
                {stats.passed}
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

      {modelState === 'ready' && phase === 'running' && (
        <div className="w-full flex flex-col items-center gap-7">
          {/* Full-width slim countdown bar */}
          <div className="w-full flex flex-col gap-2">
            <div className="flex items-center justify-between text-sm font-semibold tabular-nums">
              <span style={{ color: timeLeft < 5 ? 'var(--err)' : 'var(--accent)' }}>
                {timeLeft.toFixed(1)}s
              </span>
              <span style={{ color: 'var(--text-muted)' }}>
                {stats.passed} right{stats.streak > 1 ? ` · streak ${stats.streak}` : ''}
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

          {/* Expansive centered word */}
          <div className="text-center flex flex-col gap-2 py-2">
            <div className="font-display text-5xl sm:text-6xl font-bold tracking-tight" style={{ color: 'var(--text)' }}>
              {sourceWord}
            </div>
            <div className="font-display text-2xl sm:text-3xl font-semibold min-h-[38px]" style={{ color: 'var(--accent)' }}>
              {translated}
            </div>
          </div>

          {/* Big primary controls */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={!translated}
              onClick={() => speakPronunciation(translated, 0.85, target.bcp47)}
              className="flex items-center gap-2 px-5 py-3 rounded-full text-xs font-semibold cursor-pointer surface hover:border-[var(--border-strong)]"
              style={{ color: 'var(--text)' }}
            >
              <Volume2 className="w-4 h-4" />
              Listen
            </button>

            <button
              type="button"
              disabled={!translated}
              onClick={toggleSpeak}
              className={`flex items-center gap-2 px-7 py-3 rounded-full text-sm font-bold cursor-pointer border-0 transition-all ${
                isListening ? 'recording-pulse' : ''
              }`}
              style={{
                background: isListening ? 'var(--err)' : 'var(--accent)',
                color: isListening ? '#ffffff' : '#ffffff',
                boxShadow: isListening ? '0 0 0 6px var(--err-soft)' : '0 0 0 6px var(--accent-soft)',
              }}
            >
              {isListening ? <Square className="w-4 h-4 fill-current" /> : <Mic className="w-4 h-4" />}
              {isListening ? 'Stop' : 'Speak'}
            </button>

            <button
              type="button"
              onClick={nextWord}
              className="px-5 py-3 rounded-full text-xs font-medium cursor-pointer surface hover:border-[var(--border-strong)]"
              style={{ color: 'var(--text-muted)' }}
            >
              Skip
            </button>
          </div>

          <div className="h-6 text-sm" style={{ color: matchScore === 100 ? 'var(--ok)' : 'var(--text-muted)' }}>
            {heard ? `heard: “${heard}”` : ''}
          </div>
        </div>
      )}
    </div>
  );
}
