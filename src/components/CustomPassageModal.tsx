import { useState } from 'react';
import { BookOpen, X } from 'lucide-react';

interface CustomPassageModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (title: string, text: string) => void;
}

const MAX_WORDS = 80;
const MIN_WORDS = 5;

export function CustomPassageModal({
  open,
  onClose,
  onSave,
}: CustomPassageModalProps) {
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');

  if (!open) return null;

  // Collapse extra blank lines into a single paragraph cleanly
  const cleaned = text.replace(/\s+/g, ' ').trim();
  const wordCount = cleaned ? cleaned.split(' ').length : 0;
  const tooShort = wordCount < MIN_WORDS;
  const tooLong = wordCount > MAX_WORDS;
  const isValid = !tooShort && !tooLong;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid) return;
    onSave(title.trim() || 'Custom Passage', cleaned);
    setTitle('');
    setText('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0, 0, 0, 0.68)' }}
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        className="surface rounded-2xl w-full max-w-xl p-6 flex flex-col gap-4"
        style={{ boxShadow: '0 24px 60px rgba(0, 0, 0, 0.5)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span
              className="w-8 h-8 rounded-lg flex items-center justify-center"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <BookOpen className="w-4 h-4" />
            </span>
            <h2 className="font-display text-lg font-bold m-0" style={{ color: 'var(--text)' }}>
              Paste a short passage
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

        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={60}
          placeholder="Title (optional)"
          className="surface-muted rounded-lg px-3.5 py-2.5 text-sm outline-none"
          style={{ color: 'var(--text)' }}
        />

        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={5}
          placeholder="Paste one short paragraph (up to 80 words)..."
          className="surface-muted rounded-lg px-3.5 py-2.5 text-sm outline-none resize-none leading-relaxed"
          style={{
            color: 'var(--text)',
            borderColor: tooLong ? 'var(--err)' : undefined,
          }}
        />

        <div className="flex items-center justify-between gap-2">
          <span
            className="text-xs font-medium tabular-nums"
            style={{ color: tooLong ? 'var(--err)' : 'var(--text-muted)' }}
          >
            {wordCount} / {MAX_WORDS} words
            {tooShort && wordCount > 0 ? ` (min ${MIN_WORDS})` : ''}
            {tooLong ? ' — trim to 80 words' : ''}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium cursor-pointer surface hover:border-[var(--border-strong)]"
              style={{ color: 'var(--text-muted)' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!isValid}
              className="px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer border-0 disabled:opacity-40 disabled:cursor-not-allowed hover:opacity-90"
              style={{ background: 'var(--accent)', color: '#0b1015' }}
            >
              Use passage
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
