/**
 * Speaks text using the browser's built-in SpeechSynthesis API.
 * Picks a matching voice for the requested BCP-47 language tag when available.
 */
export function speakPronunciation(text: string, rate = 0.85, lang = 'en-US'): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = rate;
    utterance.pitch = 1;

    const voices = window.speechSynthesis.getVoices();
    const prefix = lang.split('-')[0].toLowerCase();
    const exact = voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase());
    const fallback = voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
    if (exact || fallback) {
      utterance.voice = exact ?? fallback ?? null;
    }

    window.speechSynthesis.speak(utterance);
  } catch {
    // Fail silently if speech synthesis is unavailable
  }
}

export function stopPronunciation(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}
