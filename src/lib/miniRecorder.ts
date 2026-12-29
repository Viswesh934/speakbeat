export interface MiniRecorderState {
  isRecording: boolean;
  elapsedSec: number;
  wordCount: number;
}

export interface MiniRecorderController {
  update: (state: MiniRecorderState) => void;
  close: () => void;
  isOpen: () => boolean;
}

function formatClock(sec: number): string {
  const whole = Math.max(0, Math.floor(sec));
  const m = Math.floor(whole / 60);
  const s = whole % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

interface DocPiP {
  requestWindow: (opts: { width: number; height: number }) => Promise<Window>;
}

/**
 * Opens an ultra-minimal always-on-top floating recorder pill using
 * Chrome/Edge's Document Picture-in-Picture API (with popup fallback).
 */
export async function openMiniRecorder(
  initial: MiniRecorderState,
  callbacks: { onToggle: () => void; onClose?: () => void }
): Promise<MiniRecorderController | null> {
  const docPiP = (window as unknown as { documentPictureInPicture?: DocPiP })
    .documentPictureInPicture;

  let pipWin: Window | null = null;
  try {
    if (docPiP) {
      pipWin = await docPiP.requestWindow({ width: 230, height: 74 });
    } else {
      pipWin = window.open(
        '',
        'speakbeat-mini',
        'width=230,height=74,menubar=no,toolbar=no,location=no,status=no'
      );
    }
  } catch {
    return null;
  }

  if (!pipWin) return null;

  const doc = pipWin.document;
  doc.title = 'speakbeat';
  doc.head.innerHTML = `
    <style>
      * { box-sizing: border-box; margin: 0; font-family: system-ui, -apple-system, sans-serif; }
      body {
        background: #000000;
        color: #fafafa;
        height: 100vh;
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0 14px;
        gap: 12px;
        overflow: hidden;
      }
      .left { display: flex; align-items: center; gap: 10px; }
      .dot { width: 8px; height: 8px; border-radius: 50%; background: #465162; flex-shrink: 0; }
      .dot.live { background: #f87171; box-shadow: 0 0 0 4px rgba(248,113,113,0.18); }
      .timer { font-size: 20px; font-weight: 700; font-variant-numeric: tabular-nums; line-height: 1; }
      button {
        border: 0;
        border-radius: 8px;
        padding: 8px 14px;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        white-space: nowrap;
        background: #007bff;
        color: #ffffff;
      }
      button.live { background: #f87171; color: #ffffff; }
      button:hover { opacity: 0.9; }
    </style>
  `;

  doc.body.innerHTML = `
    <div class="left">
      <span id="sb-dot" class="dot"></span>
      <span id="sb-timer" class="timer">00:00</span>
    </div>
    <button id="sb-btn" type="button">Record</button>
  `;

  const dotEl = doc.getElementById('sb-dot');
  const timerEl = doc.getElementById('sb-timer');
  const btnEl = doc.getElementById('sb-btn') as HTMLButtonElement | null;

  const update = (state: MiniRecorderState) => {
    if (!pipWin || pipWin.closed) return;
    if (dotEl) dotEl.className = state.isRecording ? 'dot live' : 'dot';
    if (timerEl) timerEl.textContent = formatClock(state.elapsedSec);
    if (btnEl) {
      btnEl.className = state.isRecording ? 'live' : '';
      btnEl.textContent = state.isRecording ? 'Stop' : 'Record';
    }
  };

  btnEl?.addEventListener('click', () => callbacks.onToggle());
  pipWin.addEventListener('pagehide', () => callbacks.onClose?.());
  pipWin.addEventListener('unload', () => callbacks.onClose?.());

  update(initial);

  return {
    update,
    close: () => {
      if (pipWin && !pipWin.closed) pipWin.close();
      pipWin = null;
    },
    isOpen: () => Boolean(pipWin && !pipWin.closed),
  };
}
