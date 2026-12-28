import { generate as generateWords } from 'random-words';
import { sentence } from 'txtgen';

export type Audience = 'kids' | 'adults';
export type PassageCategory =
  | 'words'
  | 'stories'
  | 'quotes'
  | 'twisters'
  | 'speeches'
  | 'meet'
  | 'custom';
export type SessionLength = '15' | '30' | '60' | 'passage';

export interface Passage {
  id: string;
  title: string;
  audience: Audience;
  category: Exclude<PassageCategory, 'custom'>;
  text: string;
  difficulty: 'easy' | 'medium' | 'hard';
}

export const PASSAGES: Passage[] = [
  // ── KIDS: STORIES ──────────────────────────────────────────────────────────
  {
    id: 'kids-story-1',
    title: 'The Sleepy Dragon',
    audience: 'kids',
    category: 'stories',
    difficulty: 'easy',
    text: 'High on a quiet hill lived a small green dragon named Pip. Every morning Pip tried to breathe a puff of bright orange fire, but only sparkly bubbles floated out of his nose. The village kids loved the bubbles and brought him warm cinnamon toast for breakfast.',
  },
  {
    id: 'kids-story-2',
    title: 'Rocket to the Sandbox',
    audience: 'kids',
    category: 'stories',
    difficulty: 'easy',
    text: 'Maya built a giant cardboard rocket in the middle of her living room. She drew ten blinking buttons with a yellow marker and put on her shiny rain boots for the trip. When she counted down from five, her dog jumped inside and became the co-pilot.',
  },
  {
    id: 'kids-story-3',
    title: 'The Brave Little Penguin',
    audience: 'kids',
    category: 'stories',
    difficulty: 'medium',
    text: 'Otto was the smallest penguin on the icy shore, and he always dropped his shiny pebbles into the snow. One windy afternoon he slid across the frozen bay to help a lost baby seal find her family. From that day on, every penguin cheered whenever Otto waddled by.',
  },

  // ── KIDS: QUOTES ───────────────────────────────────────────────────────────
  {
    id: 'kids-quote-1',
    title: 'Curious Minds',
    audience: 'kids',
    category: 'quotes',
    difficulty: 'easy',
    text: 'The more that you read, the more things you will know. The more that you learn, the more places you will go. Every single book opens a tiny door to a brand new world waiting inside your imagination.',
  },
  {
    id: 'kids-quote-2',
    title: 'Small Steps',
    audience: 'kids',
    category: 'quotes',
    difficulty: 'easy',
    text: 'You are braver than you believe, stronger than you seem, and smarter than you think. Even the biggest oak tree started out as a tiny acorn that held its ground and kept reaching toward the sun.',
  },

  // ── KIDS: TONGUE TWISTERS ──────────────────────────────────────────────────
  {
    id: 'kids-twister-1',
    title: 'Seashells & Woodchucks',
    audience: 'kids',
    category: 'twisters',
    difficulty: 'medium',
    text: 'She sells seashells by the seashore, and the shells she sells are surely seashells. If a dog chews shoes, whose shoes does he choose? Fuzzy Wuzzy was a bear who had no hair, so Fuzzy Wuzzy was not very fuzzy, was he?',
  },
  {
    id: 'kids-twister-2',
    title: 'Peter Piper',
    audience: 'kids',
    category: 'twisters',
    difficulty: 'hard',
    text: 'Peter Piper picked a peck of pickled peppers. A peck of pickled peppers Peter Piper picked. If Peter Piper picked a peck of pickled peppers, where is the peck of pickled peppers Peter Piper picked?',
  },

  // ── KIDS: SPEECHES ─────────────────────────────────────────────────────────
  {
    id: 'kids-speech-1',
    title: 'Show and Tell: My Telescope',
    audience: 'kids',
    category: 'speeches',
    difficulty: 'medium',
    text: 'Hello everyone! Today I want to share my favorite thing in my room, which is my blue telescope. Last Friday night my dad and I looked at the moon and saw three huge craters. Next month we are going to try to spot Jupiter and its tiny moons.',
  },

  // ── ADULTS: STORIES ────────────────────────────────────────────────────────
  {
    id: 'adults-story-1',
    title: 'The Morning Commute',
    audience: 'adults',
    category: 'stories',
    difficulty: 'medium',
    text: 'At six forty in the morning the bakery on Fifth Street flickered to life before the rest of the avenue woke up. Steam fogged the front window as trays of sourdough cooled beside a humming espresso machine. By seven, the line spilled onto the sidewalk in comfortable silence.',
  },
  {
    id: 'adults-story-2',
    title: 'Signal in the Static',
    audience: 'adults',
    category: 'stories',
    difficulty: 'medium',
    text: 'For three weeks the research buoy drifted beyond the storm belt, sending back only fragments of corrupted telemetry. When the wind finally cleared on Tuesday, a crisp packet arrived on the harbor console showing the water temperature had shifted two full degrees overnight.',
  },

  // ── ADULTS: QUOTES ─────────────────────────────────────────────────────────
  {
    id: 'adults-quote-1',
    title: 'Clear Thinking',
    audience: 'adults',
    category: 'quotes',
    difficulty: 'medium',
    text: 'Clarity comes from cutting away what is unnecessary until only the essential idea remains. When we speak slowly and choose simple words, people stop working to decode the sentence and start listening to the thought behind it.',
  },
  {
    id: 'adults-quote-2',
    title: 'Daily Craft',
    audience: 'adults',
    category: 'quotes',
    difficulty: 'medium',
    text: 'Amateurs wait for inspiration before they begin, while professionals sit down at the same hour every day and let the work pull them forward. Small consistent reps compound quietly until the difficult thing feels almost effortless.',
  },

  // ── ADULTS: TONGUE TWISTERS ────────────────────────────────────────────────
  {
    id: 'adults-twister-1',
    title: 'Broadcast Warmup',
    audience: 'adults',
    category: 'twisters',
    difficulty: 'hard',
    text: 'Red lorry, yellow lorry, red leather, yellow leather. Unique New York, you know you need unique New York. The thirty-three thieves thought that they thrilled the throne throughout Thursday.',
  },
  {
    id: 'adults-twister-2',
    title: 'Crisp Consonants',
    audience: 'adults',
    category: 'twisters',
    difficulty: 'hard',
    text: 'Specific Pacific statistics require crisp articulation and steady breath control. Eleven benevolent elephants elegantly elevated every evening ensemble without hesitation or stumbling over syllables.',
  },

  // ── ADULTS: SPEECHES ───────────────────────────────────────────────────────
  {
    id: 'adults-speech-1',
    title: 'Product Pitch Opener',
    audience: 'adults',
    category: 'speeches',
    difficulty: 'medium',
    text: 'Every week our team loses hours repeating the same status updates across three different tools. We built a simpler workflow that turns a quick voice note into a clean, searchable summary before you even close your laptop. Here is how it works in thirty seconds.',
  },
  {
    id: 'adults-speech-2',
    title: 'Standup Update',
    audience: 'adults',
    category: 'speeches',
    difficulty: 'easy',
    text: 'Yesterday I finished the audio upload pipeline and wired error reporting into the client boundary. Today I am tightening the word alignment algorithm so skipped words highlight accurately even when someone pauses mid-sentence. No blockers on my side for the Friday demo.',
  },
];

export function generateWordDrill(audience: Audience, count = 28): Passage {
  const words = generateWords({
    exactly: count,
    minLength: audience === 'kids' ? 3 : 4,
    maxLength: audience === 'kids' ? 6 : 10,
  }) as string[];
  return {
    id: `gen-words-${Date.now()}`,
    title: 'Word Drill',
    audience,
    category: 'quotes',
    difficulty: audience === 'kids' ? 'easy' : 'medium',
    text: words.join(' '),
  };
}

export function generateFreshPassage(
  audience: Audience,
  category: Exclude<PassageCategory, 'custom' | 'meet'>
): Passage {
  if (category === 'words') {
    return generateWordDrill(audience, audience === 'kids' ? 20 : 26);
  }
  const maxWords = audience === 'kids' ? 28 : 38;
  let text = category === 'quotes' ? sentence() : `${sentence()} ${sentence()}`;
  const split = text.trim().split(/\s+/);
  if (split.length > maxWords) {
    text = split.slice(0, maxWords).join(' ').replace(/[,;:]$/, '') + '.';
  }
  return {
    id: `gen-${category}-${Date.now()}`,
    title: category === 'quotes' ? 'Fresh Lines' : 'Fresh Passage',
    audience,
    category,
    difficulty: audience === 'kids' ? 'easy' : 'medium',
    text,
  };
}

export function pickPassage(
  audience: Audience,
  category: PassageCategory,
  currentId?: string
): Passage {
  if (category === 'custom' || category === 'meet') {
    return PASSAGES[0];
  }
  if (category === 'words') {
    return generateWordDrill(audience, audience === 'kids' ? 20 : 26);
  }
  // Mix curated passages with concise offline txtgen exercises on shuffle
  if (currentId && Math.random() > 0.65 && category !== 'twisters') {
    return generateFreshPassage(audience, category);
  }
  const pool = PASSAGES.filter(
    (p) => p.audience === audience && p.category === category
  );
  const candidates = pool.length > 0 ? pool : PASSAGES.filter((p) => p.audience === audience);
  if (candidates.length === 1) return candidates[0];
  const filtered = candidates.filter((p) => p.id !== currentId);
  return filtered[Math.floor(Math.random() * filtered.length)] ?? candidates[0];
}
