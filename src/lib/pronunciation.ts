/**
 * Speaks a word clearly using the browser's built-in SpeechSynthesis API.
 * Used so learners can immediately hear how a mispronounced or skipped word sounds.
 */
export function speakPronunciation(text: string, rate = 0.85): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = rate;
    utterance.pitch = 1;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Fail silently if speech synthesis is unavailable
  }
}
