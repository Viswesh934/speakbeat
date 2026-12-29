import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Play, RotateCcw, Share2, Volume2 } from 'lucide-react';
import type { AlignedWord } from '../lib/alignment';
import { FILLER_WORDS } from '../lib/alignment';
import { speakPronunciation } from '../lib/pronunciation';
import type { SpeakRun } from '../types';

interface ResultsViewProps {
  run: SpeakRun;
  onRetrySame: () => void;
  onNextPassage: () => void;
}

function PaceChart({ series }: { series: Array<{ second: number; wpm: number }> }) {
  if (!series || series.length < 2) return null;

  const width = 360;
  const height = 74;
  const padX = 8;
  const padY = 8;
  const maxWpm = Math.max(60, ...series.map((p) => p.wpm)) * 1.15;

  const points = series.map((p, idx) => {
    const x = padX + (idx / Math.max(1, series.length - 1)) * (width - padX * 2);
    const y = height - padY - (p.wpm / maxWpm) * (height - padY * 2);
    return { x, y, ...p };
  });

  const linePath = points
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${height - padY} L ${points[0].x.toFixed(1)} ${height - padY} Z`;

  return (
    <div className="surface rounded-xl p-3.5">
      <div
        className="flex items-center justify-between text-[11px] font-medium mb-2"
        style={{ color: 'var(--text-muted)' }}
      >
        <span>pace</span>
        <span className="tabular-nums" style={{ color: 'var(--text)' }}>
          peak {Math.max(...series.map((s) => s.wpm))} wpm
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-16 overflow-visible"
        role="img"
        aria-label="Words per minute pace chart"
      >
        <defs>
          <linearGradient id="paceFill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.2" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill="url(#paceFill)" />
        <path
          d={linePath}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

function stopTTS() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export function ResultsView({
  run,
  onRetrySame,
  onNextPassage,
}: ResultsViewProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [selectedWord, setSelectedWord] = useState<AlignedWord | null>(null);
  const [copied, setCopied] = useState(false);

  // Stop any lingering speech on unmount
  useEffect(() => {
    return () => stopTTS();
  }, []);

  // Mutually exclusive: selecting a word NEVER auto-speaks TTS over audio.
  // Clicking a word simply selects it so you can choose Replay or Hear it.
  const handleSelectWord = (word: AlignedWord) => {
    stopTTS();
    setSelectedWord(word);
  };

  const handleHearTTS = (text: string) => {
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    }
    speakPronunciation(text, 0.82);
  };

  const handleReplayUserWord = (word: AlignedWord) => {
    stopTTS();
    if (audioRef.current && typeof word.startMs === 'number') {
      audioRef.current.currentTime = Math.max(0, word.startMs / 1000 - 0.08);
      audioRef.current.play().catch(() => {});
    }
  };

  const handleCopyShare = async () => {
    const url = `${window.location.origin}${window.location.pathname}?run=${run.shareCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  if (run.status === 'uploading' || run.status === 'transcribing') {
    return (
      <div className="surface rounded-2xl p-10 text-center max-w-md mx-auto">
        <div
          className="w-8 h-8 rounded-full border-2 animate-spin mx-auto mb-4"
          style={{ borderColor: 'var(--border)', borderTopColor: 'var(--accent)' }}
        />
        <div className="font-display text-sm font-semibold" style={{ color: 'var(--text)' }}>
          {run.status === 'uploading' ? 'Saving audio...' : 'Scoring your speech...'}
        </div>
      </div>
    );
  }

  if (run.status === 'failed') {
    return (
      <div className="surface rounded-2xl p-8 text-center max-w-md mx-auto">
        <div className="font-display text-base font-semibold mb-1" style={{ color: 'var(--err)' }}>
          Couldn’t score this run
        </div>
        <p className="text-xs mb-5" style={{ color: 'var(--text-muted)' }}>
          {run.errorMessage || 'Please try again.'}
        </p>
        <div className="flex items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onRetrySame}
            className="px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer border-0"
            style={{ background: 'var(--accent)', color: '#ffffff' }}
          >
            Retry
          </button>
          <button
            type="button"
            onClick={onNextPassage}
            className="px-4 py-2 rounded-lg text-xs font-medium cursor-pointer surface"
            style={{ color: 'var(--text)' }}
          >
            Next
          </button>
        </div>
      </div>
    );
  }

  const words = run.words ?? [];
  const fillers = run.fillers ?? [];
  const isMeet = run.category === 'meet';

  // Compute punctuation pause checks straight from word timestamps
  const punctChecks: Array<{ word: string; mark: string; pauseMs: number; ok: boolean }> = [];
  if (!isMeet) {
    for (let i = 0; i < words.length - 1; i++) {
      const cur = words[i];
      const next = words[i + 1];
      const m = cur.target.match(/([,.!?;:])$/);
      if (!m) continue;
      if (
        cur.status !== 'matched' ||
        next.status !== 'matched' ||
        typeof cur.endMs !== 'number' ||
        typeof next.startMs !== 'number'
      ) {
        continue;
      }
      const pauseMs = Math.max(0, Math.round(next.startMs - cur.endMs));
      const isFullStop = m[1] === '.' || m[1] === '!' || m[1] === '?';
      const expectedMs = isFullStop ? 280 : 140;
      punctChecks.push({
        word: cur.target,
        mark: m[1],
        pauseMs,
        ok: pauseMs >= expectedMs,
      });
    }
  }
  const rushedPunct = punctChecks.filter((p) => !p.ok);
  const notes: string[] = [];

  if (isMeet) {
    const wpmVal = run.wpm ?? 0;
    if (wpmVal > 165) {
      notes.push(`Fast pace (${wpmVal} wpm) — pause after key points.`);
    } else if (wpmVal > 0 && wpmVal < 105) {
      notes.push(`Measured pace (${wpmVal} wpm) — tighten pauses if needed.`);
    } else if (wpmVal >= 105) {
      notes.push(`Solid pace (${wpmVal} wpm).`);
    }

    if (fillers.length === 0) {
      notes.push('Zero fillers caught.');
    } else {
      const counts = new Map<string, number>();
      fillers.forEach((f) => counts.set(f.word, (counts.get(f.word) ?? 0) + 1));
      const top = Array.from(counts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([w, c]) => `"${w}" ×${c}`)
        .join(', ');
      notes.push(`${fillers.length} filler${fillers.length === 1 ? '' : 's'} (${top}).`);
    }

    if ((run.consistency ?? 0) < 60 && words.length > 8) {
      notes.push('Pace varied noticeably during the call.');
    }
  } else if (punctChecks.length > 0) {
    const okCount = punctChecks.length - rushedPunct.length;
    notes.push(`Punctuation pauses: ${okCount}/${punctChecks.length} clean.`);
    if (rushedPunct.length > 0) {
      const examples = rushedPunct
        .slice(0, 3)
        .map((p) => `"${p.word}"`)
        .join(', ');
      notes.push(`Rushed past ${examples}.`);
    }
  }

  const rushedSet = new Set(rushedPunct.map((p) => p.word));

  const selectedIsFiller = selectedWord ? FILLER_WORDS.has(selectedWord.normalized) : false;

  return (
    <section className="w-full max-w-4xl mx-auto flex flex-col gap-3">
      {/* Row 1: Compact KPI strip */}
      <div className="surface rounded-xl grid grid-cols-4 overflow-hidden">
        <div className="px-4 py-3 border-r" style={{ borderColor: 'var(--border)' }}>
          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>wpm</div>
          <div className="font-display text-3xl font-bold leading-tight tabular-nums" style={{ color: 'var(--accent)' }}>
            {run.wpm ?? 0}
          </div>
        </div>
        <div className="px-4 py-3 border-r" style={{ borderColor: 'var(--border)' }}>
          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {isMeet ? 'clarity' : 'accuracy'}
          </div>
          <div
            className="font-display text-3xl font-bold leading-tight tabular-nums"
            style={{
              color:
                (run.accuracy ?? 0) >= 85
                  ? 'var(--ok)'
                  : (run.accuracy ?? 0) >= 50
                    ? 'var(--warn)'
                    : 'var(--err)',
            }}
          >
            {Math.round(run.accuracy ?? 0)}%
          </div>
        </div>
        <div className="px-4 py-3 border-r" style={{ borderColor: 'var(--border)' }}>
          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>fillers</div>
          <div
            className="font-display text-3xl font-bold leading-tight tabular-nums"
            style={{ color: fillers.length === 0 ? 'var(--ok)' : 'var(--warn)' }}
          >
            {fillers.length}
          </div>
        </div>
        <div className="px-4 py-3">
          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>flow</div>
          <div className="font-display text-3xl font-bold leading-tight tabular-nums" style={{ color: 'var(--text)' }}>
            {run.consistency ?? 0}%
          </div>
        </div>
      </div>

      {/* Row 2: Side-by-side layout (Transcript | Pace + Notes) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-7 surface rounded-xl p-4 max-h-[210px] overflow-y-auto">
          {words.length > 0 ? (
            <div className="text-[15px] leading-7 flex flex-wrap gap-x-1 gap-y-0.5">
              {words.map((word) => {
                const isSelected = selectedWord?.index === word.index;
                const isRushed = word.status === 'matched' && rushedSet.has(word.target);
                const color =
                  word.status === 'matched'
                    ? isRushed
                      ? 'var(--warn)'
                      : 'var(--text)'
                    : word.status === 'substituted'
                      ? 'var(--warn)'
                      : 'var(--err)';
                const bg = isSelected
                  ? 'var(--accent-soft)'
                  : word.status === 'substituted'
                    ? 'var(--warn-soft)'
                    : word.status === 'skipped'
                      ? 'var(--err-soft)'
                      : 'transparent';

                return (
                  <button
                    key={word.index}
                    type="button"
                    onClick={() => handleSelectWord(word)}
                    title={isRushed ? 'Rushed through punctuation — pause briefly here' : undefined}
                    className="px-1 rounded cursor-pointer border transition-colors"
                    style={{
                      color,
                      textDecoration:
                        word.status === 'skipped'
                          ? 'line-through'
                          : isRushed
                            ? 'underline dotted'
                            : 'none',
                      textDecorationColor: isRushed ? 'var(--warn)' : undefined,
                      background: bg,
                      borderColor: isSelected ? 'var(--accent)' : 'transparent',
                    }}
                  >
                    {word.target}
                  </button>
                );
              })}
            </div>
          ) : run.transcriptText ? (
            <div className="text-sm leading-relaxed" style={{ color: 'var(--text)' }}>
              {run.transcriptText}
            </div>
          ) : (
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              No transcript captured.
            </div>
          )}
        </div>

        <div className="md:col-span-5 flex flex-col gap-3">
          <PaceChart series={run.paceSeries ?? []} />
          {notes.length > 0 && (
            <div className="surface rounded-xl px-3.5 py-3 flex flex-col gap-1 flex-1">
              <div className="text-[11px] font-medium mb-0.5" style={{ color: 'var(--text-muted)' }}>
                notes
              </div>
              {notes.map((tip) => (
                <div key={tip} className="text-xs leading-snug" style={{ color: 'var(--text)' }}>
                  {tip}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Row 3: Selected word bar (mutually exclusive audio controls) */}
      {selectedWord && (
        <div className="surface rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 text-xs">
            <span className="font-display text-sm font-bold" style={{ color: 'var(--text)' }}>
              {selectedWord.target}
            </span>
            {selectedWord.status === 'substituted' && !selectedIsFiller && (
              <span style={{ color: 'var(--warn)' }}>heard “{selectedWord.spoken}”</span>
            )}
            {selectedIsFiller && (
              <span style={{ color: 'var(--warn)' }}>filler</span>
            )}
            {selectedWord.status === 'skipped' && (
              <span style={{ color: 'var(--err)' }}>missed</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {!selectedIsFiller && (
              <button
                type="button"
                onClick={() => handleHearTTS(selectedWord.target)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border-0 hover:opacity-90"
                style={{ background: 'var(--accent)', color: '#ffffff' }}
              >
                <Volume2 className="w-3.5 h-3.5" />
                Hear it
              </button>
            )}
            {run.audioUrl && typeof selectedWord.startMs === 'number' && (
              <button
                type="button"
                onClick={() => handleReplayUserWord(selectedWord)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer surface hover:border-[var(--border-strong)]"
                style={{ color: 'var(--text)' }}
              >
                <Play className="w-3 h-3" />
                Replay
              </button>
            )}
          </div>
        </div>
      )}

      {/* Row 4: Audio player + clean text actions */}
      {run.audioUrl && (
        <audio
          ref={audioRef}
          controls
          src={run.audioUrl}
          onPlay={stopTTS}
          className="w-full h-9 rounded-lg"
        />
      )}

      <div className="flex items-center justify-center gap-2.5 pt-0.5">
        <button
          type="button"
          onClick={() => {
            stopTTS();
            onRetrySame();
          }}
          className="flex items-center gap-1.5 px-5 py-2 rounded-lg text-xs font-semibold cursor-pointer border-0 hover:opacity-90"
          style={{ background: 'var(--accent)', color: '#ffffff' }}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Retry
        </button>

        <button
          type="button"
          onClick={() => {
            stopTTS();
            onNextPassage();
          }}
          className="flex items-center gap-1.5 px-5 py-2 rounded-lg text-xs font-medium cursor-pointer surface hover:border-[var(--border-strong)]"
          style={{ color: 'var(--text)' }}
        >
          Next
          <ArrowRight className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={handleCopyShare}
          className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium cursor-pointer surface hover:border-[var(--border-strong)]"
          style={{ color: copied ? 'var(--ok)' : 'var(--text-muted)' }}
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5" />
              Copied
            </>
          ) : (
            <>
              <Share2 className="w-3.5 h-3.5" />
              Share
            </>
          )}
        </button>
      </div>
    </section>
  );
}
