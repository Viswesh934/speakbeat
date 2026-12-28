import type { Audience } from '../data/passages';
import type { SpeakRun } from '../types';

const RUNS_KEY = 'speakbeat_runs_v1';
const NAME_KEY = 'speakbeat_name_v1';
const AGE_KEY = 'speakbeat_age_v1';

export function loadLocalRuns(): SpeakRun[] {
  try {
    const raw = localStorage.getItem(RUNS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SpeakRun[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalRun(run: SpeakRun): SpeakRun[] {
  const next = [run, ...loadLocalRuns().filter((r) => r.shareCode !== run.shareCode)].slice(0, 30);
  try {
    localStorage.setItem(RUNS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors cleanly
  }
  return next;
}

export function loadDisplayName(audience: Audience): string {
  try {
    const saved = localStorage.getItem(NAME_KEY);
    if (saved) return saved;
  } catch {
    // ignore
  }
  return audience === 'kids' ? 'Reader' : 'Speaker';
}

export function saveDisplayName(name: string): void {
  try {
    localStorage.setItem(NAME_KEY, name.trim());
  } catch {
    // ignore
  }
}

export function loadUserAge(): number | null {
  try {
    const raw = localStorage.getItem(AGE_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 4 && parsed <= 99 ? parsed : null;
  } catch {
    return null;
  }
}

export function saveUserAge(age: number): void {
  try {
    localStorage.setItem(AGE_KEY, String(Math.round(age)));
  } catch {
    // ignore
  }
}

export function ageToAudience(age: number | null): Audience {
  if (age !== null && age < 13) return 'kids';
  return 'adults';
}
