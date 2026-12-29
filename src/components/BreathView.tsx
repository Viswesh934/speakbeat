import { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';

interface BreathPattern {
  id: 'box' | 'steady' | 'project';
  label: string;
  phases: Array<{ name: 'Inhale' | 'Hold' | 'Exhale'; sec: number; scale: number }>;
}

const PATTERNS: BreathPattern[] = [
  {
    id: 'box',
    label: '4-4-4-4',
    phases: [
      { name: 'Inhale', sec: 4, scale: 1.32 },
      { name: 'Hold', sec: 4, scale: 1.32 },
      { name: 'Exhale', sec: 4, scale: 0.78 },
      { name: 'Hold', sec: 4, scale: 0.78 },
    ],
  },
  {
    id: 'steady',
    label: '4-7-8',
    phases: [
      { name: 'Inhale', sec: 4, scale: 1.32 },
      { name: 'Hold', sec: 7, scale: 1.32 },
      { name: 'Exhale', sec: 8, scale: 0.78 },
    ],
  },
  {
    id: 'project',
    label: '4-2-6',
    phases: [
      { name: 'Inhale', sec: 4, scale: 1.32 },
      { name: 'Hold', sec: 2, scale: 1.32 },
      { name: 'Exhale', sec: 6, scale: 0.78 },
    ],
  },
];

export function BreathView({ durationSec }: { durationSec: number }) {
  const [patternId, setPatternId] = useState<BreathPattern['id']>('project');
  const [phaseState, setPhaseState] = useState<'ready' | 'running' | 'done'>('ready');
  const [stepIdx, setStepIdx] = useState(0);
  const [stepLeft, setStepLeft] = useState(4);
  const [totalLeft, setTotalLeft] = useState(durationSec);
  const [cycles, setCycles] = useState(0);
  const timerRef = useRef<number | null>(null);

  const pattern = PATTERNS.find((p) => p.id === patternId) ?? PATTERNS[0];
  const currentPhase = pattern.phases[stepIdx % pattern.phases.length];

  const stopTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    stopTimer();
    setPhaseState('ready');
    setStepIdx(0);
    setStepLeft(pattern.phases[0].sec);
    setTotalLeft(durationSec);
    setCycles(0);
  }, [durationSec, pattern]);

  useEffect(() => {
    return () => stopTimer();
  }, []);

  const start = () => {
    stopTimer();
    let curIdx = 0;
    let curPhaseEnd = Date.now() + pattern.phases[0].sec * 1000;
    const roundEnd = Date.now() + durationSec * 1000;

    setStepIdx(0);
    setStepLeft(pattern.phases[0].sec);
    setTotalLeft(durationSec);
    setCycles(0);
    setPhaseState('running');

    timerRef.current = window.setInterval(() => {
      const now = Date.now();
      const remTotal = Math.max(0, (roundEnd - now) / 1000);
      setTotalLeft(remTotal);

      if (remTotal <= 0) {
        stopTimer();
        setPhaseState('done');
        return;
      }

      const remPhase = (curPhaseEnd - now) / 1000;
      if (remPhase <= 0) {
        curIdx = (curIdx + 1) % pattern.phases.length;
        if (curIdx === 0) setCycles((c) => c + 1);
        curPhaseEnd = now + pattern.phases[curIdx].sec * 1000;
        setStepIdx(curIdx);
        setStepLeft(pattern.phases[curIdx].sec);
      } else {
        setStepLeft(Math.ceil(remPhase));
      }
    }, 100);
  };

  const progressPct = Math.max(0, Math.min(100, (totalLeft / durationSec) * 100));

  return (
    <div className="w-full max-w-3xl mx-auto flex flex-col items-center gap-7 py-2">
      {/* Level 3: Pattern ghost chips */}
      <div className="flex items-center gap-1.5 text-[11px]">
        {PATTERNS.map((p) => {
          const active = p.id === patternId;
          return (
            <button
              key={p.id}
              type="button"
              disabled={phaseState === 'running'}
              onClick={() => setPatternId(p.id)}
              className="px-2.5 py-1 rounded-md font-medium tabular-nums cursor-pointer border transition-colors disabled:opacity-40"
              style={{
                background: active ? 'var(--surface-muted)' : 'transparent',
                borderColor: active ? 'var(--border-strong)' : 'transparent',
                color: active ? 'var(--text)' : 'var(--text-muted)',
              }}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      {phaseState === 'ready' && (
        <div className="flex flex-col items-center gap-6 py-4">
          <div className="text-center flex flex-col gap-2">
            <div className="font-display text-4xl sm:text-5xl font-bold tracking-tight" style={{ color: 'var(--text)' }}>
              Warm up your breath.
            </div>
            <div className="text-sm" style={{ color: 'var(--text-muted)' }}>
              Steady breath control before reading or presenting ({durationSec}s).
            </div>
          </div>
          <button
            type="button"
            onClick={start}
            className="px-8 py-3.5 rounded-full text-sm font-bold cursor-pointer border-0 hover:opacity-90"
            style={{
              background: 'var(--accent)',
              color: '#ffffff',
              boxShadow: '0 0 0 8px var(--accent-soft)',
            }}
          >
            Start {durationSec}s
          </button>
        </div>
      )}

      {phaseState === 'running' && (
        <div className="w-full flex flex-col items-center gap-8">
          {/* Full-width slim countdown bar */}
          <div className="w-full flex flex-col gap-2">
            <div className="flex items-center justify-between text-sm font-semibold tabular-nums">
              <span style={{ color: 'var(--accent)' }}>{totalLeft.toFixed(0)}s</span>
              <span style={{ color: 'var(--text-muted)' }}>
                {cycles} cycle{cycles === 1 ? '' : 's'}
              </span>
            </div>
            <div className="w-full h-1 rounded-full overflow-hidden" style={{ background: 'var(--surface-muted)' }}>
              <div
                className="h-full transition-all duration-100"
                style={{ width: `${progressPct}%`, background: 'var(--accent)' }}
              />
            </div>
          </div>

          {/* Smooth breathing ring */}
          <div className="relative flex items-center justify-center w-52 h-52 my-2">
            <div
              className="absolute w-36 h-36 rounded-full"
              style={{
                background: 'var(--accent-soft)',
                border: '2px solid var(--accent)',
                boxShadow: '0 0 42px rgba(0, 123, 255, 0.25)',
                transform: `scale(${currentPhase.scale})`,
                transition: `transform ${currentPhase.sec}s ease-in-out`,
              }}
            />
            <div className="relative text-center select-none">
              <div className="font-display text-4xl font-bold tabular-nums leading-none" style={{ color: 'var(--text)' }}>
                {stepLeft}
              </div>
              <div className="text-xs font-medium uppercase tracking-widest mt-1.5" style={{ color: 'var(--text-muted)' }}>
                {currentPhase.name}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              stopTimer();
              setPhaseState('ready');
            }}
            className="px-5 py-2 rounded-full text-xs font-medium cursor-pointer surface hover:border-[var(--border-strong)]"
            style={{ color: 'var(--text-muted)' }}
          >
            Stop
          </button>
        </div>
      )}

      {phaseState === 'done' && (
        <div className="flex flex-col items-center gap-5 py-6 text-center">
          <div className="font-display text-3xl font-bold" style={{ color: 'var(--text)' }}>
            Ready to speak.
          </div>
          <div className="text-sm tabular-nums" style={{ color: 'var(--text-muted)' }}>
            {durationSec}s completed · {cycles + 1} breath cycle{cycles === 0 ? '' : 's'}
          </div>
          <button
            type="button"
            onClick={start}
            className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold cursor-pointer border-0 hover:opacity-90"
            style={{ background: 'var(--accent)', color: '#ffffff' }}
          >
            <RotateCcw className="w-4 h-4" />
            Repeat
          </button>
        </div>
      )}
    </div>
  );
}
