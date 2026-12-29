import { useEffect, useRef } from 'react';
import { Mic, Square } from 'lucide-react';
import type { SessionLength } from '../data/passages';

interface WaveformRecorderProps {
  isRecording: boolean;
  isBusy: boolean;
  elapsedSec: number;
  sessionLength: SessionLength;
  stream: MediaStream | null;
  micError: string | null;
  onStart: () => void;
  onStop: () => void;
}

export function WaveformRecorder({
  isRecording,
  isBusy,
  elapsedSec,
  sessionLength,
  stream,
  micError,
  onStart,
  onStop,
}: WaveformRecorderProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let audioCtx: AudioContext | null = null;
    let analyser: AnalyserNode | null = null;
    let dataArray: Uint8Array<ArrayBuffer> | null = null;

    if (isRecording && stream) {
      try {
        audioCtx = new AudioContext();
        const source = audioCtx.createMediaStreamSource(stream);
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        dataArray = new Uint8Array(analyser.frequencyBinCount);
      } catch {
        // Fallback to gentle bars
      }
    }

    const draw = () => {
      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      const barCount = 36;
      const gap = 4;
      const barWidth = (width - gap * (barCount - 1)) / barCount;

      const computed = getComputedStyle(document.documentElement);
      const accent = computed.getPropertyValue('--accent').trim() || '#2dd4bf';
      const err = computed.getPropertyValue('--err').trim() || '#f87171';
      const dim = computed.getPropertyValue('--border-strong').trim() || '#344052';

      if (analyser && dataArray && isRecording) {
        analyser.getByteFrequencyData(dataArray);
      }

      for (let i = 0; i < barCount; i++) {
        let ratio = 0.08;
        if (analyser && dataArray && isRecording) {
          const val = dataArray[i % dataArray.length] ?? 0;
          ratio = Math.max(0.08, Math.min(0.96, val / 215));
        } else if (isRecording) {
          ratio = 0.14 + 0.3 * Math.abs(Math.sin(Date.now() / 220 + i * 0.45));
        }

        const barHeight = Math.max(3, ratio * height);
        const x = i * (barWidth + gap);
        const y = (height - barHeight) / 2;

        ctx.fillStyle = isRecording ? (i % 3 === 0 ? err : accent) : dim;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(draw);
    };

    draw();

    return () => {
      cancelAnimationFrame(rafId);
      if (audioCtx) {
        audioCtx.close().catch(() => {});
      }
    };
  }, [isRecording, stream]);

  const targetSec = sessionLength === 'passage' ? null : Number(sessionLength);
  const remainingSec =
    targetSec !== null ? Math.max(0, targetSec - elapsedSec) : null;
  const formattedTime =
    remainingSec !== null
      ? `${remainingSec.toFixed(1)}s`
      : `${elapsedSec.toFixed(1)}s`;

  return (
    <div className="flex flex-col items-center gap-3 mt-6 shrink-0">
      {/* Commanding hero mic button */}
      <button
        type="button"
        disabled={isBusy}
        onClick={isRecording ? onStop : onStart}
        className={`w-20 h-20 rounded-full flex items-center justify-center transition-all cursor-pointer border-0 shrink-0 disabled:opacity-40 disabled:cursor-not-allowed ${
          isRecording ? 'recording-pulse scale-105' : 'hover:scale-105'
        }`}
        style={{
          background: isRecording ? 'var(--err)' : 'var(--accent)',
          color: isRecording ? '#ffffff' : '#ffffff',
          boxShadow: isRecording
            ? '0 0 0 6px var(--err-soft)'
            : '0 0 0 8px var(--accent-soft)',
        }}
        aria-label={isRecording ? 'Stop recording' : 'Start recording'}
      >
        {isRecording ? (
          <Square className="w-7 h-7 fill-current" />
        ) : (
          <Mic className="w-8 h-8" />
        )}
      </button>

      {/* Waveform only renders while actively recording */}
      {isRecording && (
        <canvas
          ref={canvasRef}
          width={280}
          height={28}
          className="block mt-1"
        />
      )}

      <div
        className="flex items-center gap-3 text-xs font-medium tabular-nums"
        style={{ color: 'var(--text-muted)' }}
      >
        {isRecording ? (
          <span style={{ color: 'var(--err)' }}>
            ● {remainingSec !== null ? `${formattedTime} left` : formattedTime}
          </span>
        ) : (
          <span>
            Tap mic or press{' '}
            <kbd className="px-1.5 py-0.5 rounded surface font-mono-ui text-[10px]">
              Space
            </kbd>
          </span>
        )}
      </div>

      {micError && (
        <div
          className="text-xs px-3 py-1.5 rounded-lg max-w-md text-center"
          style={{ background: 'var(--err-soft)', color: 'var(--err)' }}
        >
          {micError}
        </div>
      )}
    </div>
  );
}
