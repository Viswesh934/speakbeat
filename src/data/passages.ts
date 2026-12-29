import quotesy from 'quotesy';
import { generate as generateWords } from 'random-words';

export type Audience = 'kids' | 'adults';
export type PassageCategory =
  | 'words'
  | 'sentences'
  | 'dictation'
  | 'translate'
  | 'quiz'
  | 'sign'
  | 'meet'
  | 'breath';
export type SessionLength = '15' | '30' | '60' | 'passage';

export interface Passage {
  id: string;
  title: string;
  audience: Audience;
  category: Exclude<PassageCategory, 'breath' | 'meet' | 'quiz' | 'translate' | 'sign'>;
  text: string;
}

export function generateWordDrill(audience: Audience, count?: number): Passage {
  const targetCount = count ?? (audience === 'kids' ? 20 : 26);
  const words = generateWords({
    exactly: targetCount,
    minLength: audience === 'kids' ? 3 : 4,
    maxLength: audience === 'kids' ? 6 : 10,
  }) as string[];
  return {
    id: `words-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: 'Word Drill',
    audience,
    category: 'words',
    text: words.join(' '),
  };
}

export function generateSentenceDrill(audience: Audience): Passage {
  const maxWords = audience === 'kids' ? 22 : 34;
  // Pick a real, natural English quote within a comfortable single-screen length
  let text = '';
  for (let i = 0; i < 12; i++) {
    const candidate = quotesy.random().text.replace(/\s+/g, ' ').trim();
    const wc = candidate.split(' ').length;
    if (wc >= 6 && wc <= maxWords) {
      text = candidate;
      break;
    }
    text = candidate;
  }
  const parts = text.split(' ');
  if (parts.length > maxWords) {
    text = parts.slice(0, maxWords).join(' ').replace(/[,;:]$/, '') + '.';
  }
  return {
    id: `sentences-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: 'Sentence Drill',
    audience,
    category: 'sentences',
    text,
  };
}

export function generateDictationWord(audience: Audience): string {
  const list = generateWords({
    exactly: 1,
    minLength: audience === 'kids' ? 4 : 6,
    maxLength: audience === 'kids' ? 7 : 12,
  }) as string[];
  return (list[0] ?? 'rhythm').toLowerCase();
}

export function pickPassage(
  audience: Audience,
  category: PassageCategory
): Passage {
  if (category === 'sentences') {
    return generateSentenceDrill(audience);
  }
  return generateWordDrill(audience);
}
