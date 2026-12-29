import { AudioLines, RotateCw, Trophy } from 'lucide-react';

interface TopBarProps {
  age: number | null;
  streakCount: number;
  disabled?: boolean;
  onEditAge: () => void;
  onOpenLeaderboard: () => void;
  onShuffle: () => void;
}

export function TopBar({
  age,
  streakCount,
  disabled,
  onEditAge,
  onOpenLeaderboard,
  onShuffle,
}: TopBarProps) {
  return (
    <header className="w-full max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-14 h-16 flex items-center justify-between gap-4 shrink-0">
      <button
        type="button"
        onClick={onShuffle}
        className="flex items-center gap-2 font-display text-lg font-bold tracking-tight cursor-pointer bg-transparent border-0 p-0"
        style={{ color: 'var(--text)' }}
      >
        <AudioLines className="w-4.5 h-4.5" style={{ color: 'var(--accent)' }} />
        <span>
          speak<span style={{ color: 'var(--accent)' }}>beat</span>
        </span>
      </button>

      <div className="flex items-center gap-4 text-xs font-medium">
        {streakCount > 0 && (
          <span className="tabular-nums" style={{ color: 'var(--accent)' }}>
            {streakCount} run{streakCount === 1 ? '' : 's'}
          </span>
        )}

        {age !== null && (
          <button
            type="button"
            onClick={onEditAge}
            disabled={disabled}
            className="bg-transparent border-0 p-0 cursor-pointer tabular-nums hover:opacity-80 disabled:opacity-40"
            style={{ color: 'var(--text-muted)' }}
          >
            age {age}
          </button>
        )}

        <button
          type="button"
          onClick={onOpenLeaderboard}
          className="flex items-center gap-1.5 bg-transparent border-0 p-0 cursor-pointer hover:opacity-80"
          style={{ color: 'var(--text)' }}
        >
          <Trophy className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
          scores
        </button>

        <button
          type="button"
          onClick={onShuffle}
          disabled={disabled}
          className="p-1 bg-transparent border-0 cursor-pointer hover:opacity-80 disabled:opacity-40"
          style={{ color: 'var(--text-muted)' }}
          title="New passage"
          aria-label="New passage"
        >
          <RotateCw className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
}
