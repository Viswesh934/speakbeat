export const MORSE_MAP: Record<string, string> = {
  a: '.-',
  b: '-...',
  c: '-.-.',
  d: '-..',
  e: '.',
  f: '..-.',
  g: '--.',
  h: '....',
  i: '..',
  j: '.---',
  k: '-.-',
  l: '.-..',
  m: '--',
  n: '-.',
  o: '---',
  p: '.--.',
  q: '--.-',
  r: '.-.',
  s: '...',
  t: '-',
  u: '..-',
  v: '...-',
  w: '.--',
  x: '-..-',
  y: '-.--',
  z: '--..',
};

export function toPrettyMorse(code: string): string {
  return code.replace(/\./g, '•').replace(/-/g, '—');
}

export function playMorseWord(word: string, freq = 620): void {
  if (typeof window === 'undefined') return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const unit = 0.085; // 85ms dit
    let t = ctx.currentTime + 0.03;

    const clean = word.toLowerCase().replace(/[^a-z]/g, '');
    for (let i = 0; i < clean.length; i++) {
      const code = MORSE_MAP[clean[i]];
      if (!code) continue;
      for (let j = 0; j < code.length; j++) {
        const dur = code[j] === '-' ? unit * 3 : unit;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.exponentialRampToValueAtTime(0.18, t + 0.008);
        gain.gain.setValueAtTime(0.18, t + dur - 0.008);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + dur);
        t += dur + unit; // intra-character gap
      }
      t += unit * 2.5; // inter-character gap
    }

    const totalMs = Math.ceil((t - ctx.currentTime + 0.2) * 1000);
    window.setTimeout(() => ctx.close().catch(() => {}), totalMs);
  } catch {
    // ignore audio init errors
  }
}
