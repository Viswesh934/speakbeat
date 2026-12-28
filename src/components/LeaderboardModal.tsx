import { AlertTriangle, Clock, Crown, X } from 'lucide-react';
import type { Audience } from '../data/passages';
import type { SpeakRun } from '../types';

interface LeaderboardModalProps {
  open: boolean;
  audience: Audience;
  runs: SpeakRun[];
  trickyWords: Array<{ word: string; misses: number }>;
  onClose: () => void;
  onSelectRun: (run: SpeakRun) => void;
}

export function LeaderboardModal({
  open,
  audience,
  runs,
  trickyWords,
  onClose,
  onSelectRun,
}: LeaderboardModalProps) {
  if (!open) return null;

  const filtered = runs
    .filter((r) => r.audience === audience && r.status === 'completed')
    .sort((a, b) => (b.wpm ?? 0) - (a.wpm ?? 0))
    .slice(0, 12);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0, 0, 0, 0.68)' }}
      onClick={onClose}
    >
      <div
        className="surface rounded-2xl w-full max-w-2xl max-h-[85vh] overflow-y-auto p-6"
        style={{ boxShadow: '0 24px 60px rgba(0, 0, 0, 0.5)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2.5">
            <span
              className="w-8 h-8 rounded-lg flex items-center justify-center"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Crown className="w-4 h-4" />
            </span>
            <h2 className="font-display text-lg font-bold m-0 capitalize" style={{ color: 'var(--text)' }}>
              {audience} scores & tricky words
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg cursor-pointer border-0 bg-transparent hover:bg-[var(--surface-muted)]"
            style={{ color: 'var(--text-muted)' }}
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tricky words */}
        <div className="mb-6">
          <div
            className="flex items-center gap-1.5 text-xs font-medium mb-2.5"
            style={{ color: 'var(--text-muted)' }}
          >
            <AlertTriangle className="w-3.5 h-3.5" style={{ color: 'var(--err)' }} />
            <span>Most missed words</span>
          </div>
          {trickyWords.length === 0 ? (
            <p className="text-xs m-0" style={{ color: 'var(--text-muted)' }}>
              None yet — finish a reading run to start building your practice list.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {trickyWords.map((item) => (
                <span
                  key={item.word}
                  className="px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 tabular-nums"
                  style={{
                    background: 'var(--err-soft)',
                    color: 'var(--err)',
                  }}
                >
                  <span>{item.word}</span>
                  <span className="opacity-70">×{item.misses}</span>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Leaderboard */}
        <div>
          <div
            className="flex items-center gap-1.5 text-xs font-medium mb-2.5"
            style={{ color: 'var(--text-muted)' }}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Top runs</span>
          </div>

          {filtered.length === 0 ? (
            <div
              className="surface-muted rounded-xl p-6 text-center text-xs"
              style={{ color: 'var(--text-muted)' }}
            >
              No completed {audience} runs yet. Press the mic or try a sample run.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {filtered.map((r, idx) => (
                <button
                  key={r.shareCode}
                  type="button"
                  onClick={() => {
                    onSelectRun(r);
                    onClose();
                  }}
                  className="surface rounded-xl px-4 py-3 flex items-center justify-between gap-3 cursor-pointer text-left hover:border-[var(--border-strong)] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-6 text-xs font-bold tabular-nums shrink-0"
                      style={{ color: idx === 0 ? 'var(--accent)' : 'var(--text-muted)' }}
                    >
                      #{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate" style={{ color: 'var(--text)' }}>
                        {r.passageTitle}
                      </div>
                      <div className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                        {r.displayName} · {r.source === 'demo' ? 'Sample' : 'Live'}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-5 shrink-0 text-right tabular-nums">
                    <div>
                      <div
                        className="font-display text-lg font-bold leading-none"
                        style={{ color: 'var(--accent)' }}
                      >
                        {r.wpm ?? 0}
                      </div>
                      <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        WPM
                      </div>
                    </div>
                    <div>
                      <div
                        className="font-display text-lg font-bold leading-none"
                        style={{ color: 'var(--ok)' }}
                      >
                        {Math.round(r.accuracy ?? 0)}%
                      </div>
                      <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        Acc
                      </div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
