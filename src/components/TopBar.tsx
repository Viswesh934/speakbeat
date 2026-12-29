import { AudioLines, Pencil, Trophy } from 'lucide-react';

interface TopBarProps {
  age: number | null;
  streakCount: number;
  disabled?: boolean;
  onEditAge: () => void;
  onOpenLeaderboard: () => void;
  onGoHome: () => void;
}

export function TopBar({
  age,
  streakCount,
  disabled,
  onEditAge,
  onOpenLeaderboard,
  onGoHome,
}: TopBarProps) {
  return (
    <header className="w-full max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-14 h-16 flex items-center justify-between gap-4 shrink-0">
      <button
        type="button"
        onClick={onGoHome}
        className="flex items-center gap-2 font-display text-lg font-bold tracking-tight cursor-pointer bg-transparent border-0 p-0"
        style={{ color: 'var(--text)' }}
      >
        <AudioLines className="w-4.5 h-4.5" style={{ color: 'var(--accent)' }} />
        <span>
          speak<span style={{ color: 'var(--accent)' }}>beat</span>
        </span>
      </button>

      <div className="flex items-center gap-3 text-xs font-medium">
        {streakCount > 0 && (
          <span className="tabular-nums mr-1" style={{ color: 'var(--accent)' }}>
            {streakCount} run{streakCount === 1 ? '' : 's'}
          </span>
        )}

        {age !== null && (
          <button
            type="button"
            onClick={onEditAge}
            disabled={disabled}
            title="Edit age"
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-full surface cursor-pointer tabular-nums transition-colors hover:border-[var(--accent)] disabled:opacity-40"
            style={{ color: 'var(--text-muted)' }}
          >
            <span>age {age}</span>
            <Pencil className="w-2.5 h-2.5 opacity-70" />
          </button>
        )}

        <button
          type="button"
          onClick={onOpenLeaderboard}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-full surface cursor-pointer transition-colors hover:border-[var(--border-strong)]"
          style={{ color: 'var(--text)' }}
        >
          <Trophy className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
          scores
        </button>
      </div>
    </header>
  );
}
