/** Der Kurs: Lektionen entlang des Baums von innen nach außen, dazu die Abfolge der Übungsschritte. */

import { CODE, type Lang } from './morse';
import { mastery, pickWeighted, type Progress, type Rng } from './store';
import { DIGIT_WORDS, PUNCT_WORDS, UMLAUT_WORDS, WORDS } from './words';

export type Step =
  | { kind: 'info'; id: string }
  | { kind: 'intro'; ch: string }
  | { kind: 'rx' | 'tx'; unit: 'char' | 'word'; text: string; isNew?: boolean; finale?: boolean };

export type DrillStep = Extract<Step, { kind: 'rx' | 'tx' }>;

type Pair = readonly [de: string, en: string];

export interface Lesson {
  id: string;
  /** Neue Zeichen dieser Lektion */
  chars: string[];
  title: Pair;
  /** Ein Satz, der das Besondere der neuen Zeichen benennt */
  insight: Pair;
  /** Abschlusswort zum Senden */
  finale: Pair | null;
  /** Lektion gibt es nur in dieser Sprache */
  only?: Lang;
  kind: 'basics' | 'letters' | 'digits' | 'punct' | 'umlauts';
}

/** Seiten der Einführungslektion; die Oberfläche setzt jede als kleine Mitmach-Seite um. */
export const BASICS_PAGES = ['sos', 'ditdah', 'route', 'gap'] as const;

const letters = (id: string, chars: string, insight: Pair, finale: Pair): Lesson => ({
  id,
  chars: chars.split(''),
  title: [chars.split('').join(' und '), chars.split('').join(' and ')],
  insight,
  finale,
  kind: 'letters',
});

export const LESSONS: Lesson[] = [
  {
    id: 'basics',
    chars: [],
    title: ['Grundlagen', 'Basics'],
    insight: [
      'Kurz und lang, mehr braucht Morse nicht. Du lernst die Taste, die Karte und die Pause kennen.',
      'Short and long is all Morse needs. Meet the key, the map and the pause.',
    ],
    finale: null,
    kind: 'basics',
  },
  letters(
    'et',
    'ET',
    [
      'Die zwei kürzesten Zeichen: ein Punkt, ein Strich. Häufige Buchstaben bekamen kurze Codes, und E ist der häufigste.',
      'The two shortest characters: one dot, one dash. E and T are also the most common letters in English.',
    ],
    ['TEE', 'TEE'],
  ),
  letters(
    'an',
    'AN',
    [
      'A ist kurz-lang, N ist lang-kurz. Die beiden sind Spiegelbilder und liegen sich auf der Karte genau gegenüber.',
      'A is short-long, N is long-short. They are mirror images and sit exactly opposite each other on the map.',
    ],
    ['ANTENNE', 'ANTENNA'],
  ),
  letters(
    'im',
    'IM',
    [
      'I sind zwei Punkte, M zwei Striche. Beide gehen einfach einen Schritt weiter als E und T.',
      'I is two dots, M is two dashes. Each simply goes one step further than E and T.',
    ],
    ['MITTE', 'TIME'],
  ),
  letters(
    'sr',
    'SR',
    [
      'Drei Punkte kennst du aus SOS: Das ist das S. R ist kurz-lang-kurz, ein A mit einem Punkt dahinter.',
      'You know three dots from SOS: that is S. R is short-long-short, an A with one more dot.',
    ],
    ['STERN', 'STREAM'],
  ),
  letters(
    'od',
    'OD',
    [
      'O sind drei Striche, die Mitte von SOS. Mit O und D kannst du schon MORSE und RADIO senden.',
      'O is three dashes, the middle of SOS. With O and D you can already send MORSE and RADIO.',
    ],
    ['MORSE', 'MORSE'],
  ),
  letters(
    'uk',
    'UK',
    [
      'U ist ein S, dessen letzter Punkt zum Strich wird. K ist lang-kurz-lang und heißt im Funk: Bitte senden.',
      'U is an S whose last dot becomes a dash. K is long-short-long, and on the air it means: go ahead.',
    ],
    ['MUSIK', 'DUSK'],
  ),
  letters(
    'gw',
    'GW',
    [
      'G ist lang-lang-kurz. Rückwärts gesendet wird daraus W: kurz-lang-lang.',
      'G is long-long-short. Send it backwards and you get W: short-long-long.',
    ],
    ['WEG', 'WAGON'],
  ),
  letters(
    'hl',
    'HL',
    [
      'H sind vier Punkte, einer mehr als S. L ist ein R mit einem Punkt mehr: kurz-lang-kurz-kurz.',
      'H is four dots, one more than S. L is an R with one more dot: short-long-short-short.',
    ],
    ['HALLO', 'HELLO'],
  ),
  letters(
    'fp',
    'FP',
    [
      'F ist kurz-kurz-lang-kurz, rückwärts gesendet ein L. Bei P stehen zwei Striche zwischen zwei Punkten.',
      'F is short-short-long-short, an L sent backwards. P is two dashes between two dots.',
    ],
    ['PFAD', 'HELPFUL'],
  ),
  letters(
    'bv',
    'BV',
    [
      'B ist ein Strich mit drei Punkten, V sind drei Punkte mit einem Strich. V klingt wie der Anfang von Beethovens Fünfter.',
      'B is a dash and three dots, V is three dots and a dash. V sounds like the opening of Beethoven’s Fifth.',
    ],
    ['BRAVO', 'BRAVO'],
  ),
  letters(
    'cj',
    'CJ',
    [
      'C schaukelt: lang-kurz-lang-kurz. J ist ein Punkt, dem drei Striche folgen.',
      'C rocks back and forth: long-short-long-short. J is one dot followed by three dashes.',
    ],
    ['CODE', 'CODE'],
  ),
  letters(
    'zy',
    'ZY',
    [
      'Z sind zwei Striche und zwei Punkte. Y ist ein K mit einem Strich mehr: lang-kurz-lang-lang.',
      'Z is two dashes and two dots. Y is a K with one more dash: long-short-long-long.',
    ],
    ['ZYKLUS', 'BREEZY'],
  ),
  letters(
    'xq',
    'XQ',
    [
      'X klingt vorwärts wie rückwärts gleich: lang-kurz-kurz-lang. Q ist lang-lang-kurz-lang. Damit ist das Alphabet komplett.',
      'X sounds the same forwards and backwards: long-short-short-long. Q is long-long-short-long. That completes the alphabet.',
    ],
    ['QUIZ', 'QUIZ'],
  ),
  {
    id: 'd15',
    chars: ['1', '2', '3', '4', '5'],
    title: ['Ziffern 1 bis 5', 'Digits 1 to 5'],
    insight: [
      'Jede Ziffer besteht aus fünf Punkten und Strichen. Bei 1 bis 5 zählst du die Punkte am Anfang, der Rest sind Striche.',
      'Every digit has five symbols. For 1 to 5, count the dots at the start; the rest are dashes.',
    ],
    finale: ['112', '42'],
    kind: 'digits',
  },
  {
    id: 'd60',
    chars: ['6', '7', '8', '9', '0'],
    title: ['Ziffern 6 bis 0', 'Digits 6 to 0'],
    insight: [
      'Ab der 6 dreht es sich um: 6 bis 9 beginnen mit ein bis vier Strichen, der Rest sind Punkte. Die 0 sind fünf Striche.',
      'From 6 on it flips: 6 to 9 start with one to four dashes, the rest are dots. 0 is five dashes.',
    ],
    finale: ['1844', '1844'],
    kind: 'digits',
  },
  {
    id: 'punct',
    chars: ['.', ',', '?'],
    title: ['Satzzeichen', 'Punctuation'],
    insight: [
      'Satzzeichen bestehen aus sechs Punkten und Strichen. Der Punkt am Satzende ist dreimal kurz-lang, wie drei A ohne Pause dazwischen.',
      'Punctuation marks have six symbols. The full stop is short-long three times, like three As with no gap between them.',
    ],
    finale: ['SOS?', 'SOS?'],
    kind: 'punct',
  },
  {
    id: 'uml',
    chars: ['Ä', 'Ö', 'Ü', 'CH'],
    title: ['Umlaute und CH', 'Umlauts and CH'],
    insight: [
      'Ä, Ö, Ü und CH besetzen die vier Plätze, die auf der Karte noch frei waren. CH sind vier Striche.',
      'Ä, Ö, Ü and CH take the four spots that were still free on the map. CH is four dashes.',
    ],
    finale: ['GLÜCK', 'GLÜCK'],
    only: 'de',
    kind: 'umlauts',
  },
];

const BY_ID = new Map(LESSONS.map((l) => [l.id, l]));
const UMLAUT_CHARS = new Set(['Ä', 'Ö', 'Ü', 'CH']);

export function lessonById(id: string): Lesson | null {
  return BY_ID.get(id) ?? null;
}

export function lessonsFor(lang: Lang): Lesson[] {
  return LESSONS.filter((l) => !l.only || l.only === lang);
}

/** Alle Zeichen bis einschließlich dieser Lektion, in Kursreihenfolge. */
export function charsUpTo(lessonId: string): string[] {
  const out: string[] = [];
  for (const l of LESSONS) {
    out.push(...l.chars);
    if (l.id === lessonId) return out;
  }
  return [];
}

/** Alle Zeichen, die es im Kurs der Sprache gibt. */
export function allChars(lang: Lang): string[] {
  return lessonsFor(lang).flatMap((l) => l.chars);
}

/** Die erste noch nicht abgeschlossene Lektion; null, wenn alles geschafft ist. */
export function nextLesson(progress: Progress, lang: Lang): Lesson | null {
  return lessonsFor(lang).find((l) => !progress.lessons[l.id]) ?? null;
}

/** Zerlegt einen Übungstext in Zeichen. CH ist nur als Einzelzeichen ein eigenes Zeichen. */
export function splitChars(text: string): string[] {
  return text === 'CH' ? ['CH'] : [...text];
}

/** Zeichen eines Schritts, in der Reihenfolge, in der sie gehört oder gesendet werden. */
export function stepChars(step: Step): string[] {
  if (step.kind === 'info') return [];
  if (step.kind === 'intro') return [step.ch];
  return splitChars(step.text);
}

function fits(word: string, allowed: Set<string>): boolean {
  return splitChars(word).every((c) => allowed.has(c));
}

function wordSource(lesson: Lesson, lang: Lang): string[] {
  switch (lesson.kind) {
    case 'basics':
      return [];
    case 'digits':
      return DIGIT_WORDS;
    case 'punct':
      return PUNCT_WORDS[lang];
    case 'umlauts':
      return UMLAUT_WORDS;
    default:
      return WORDS[lang];
  }
}

/**
 * Wörter für eine Lektion: nur aus gelernten Zeichen, Wörter mit einem neuen Zeichen zuerst.
 * `fresh` sagt, wie viele am Anfang der Liste ein neues Zeichen enthalten.
 */
export function lessonWords(lessonId: string, lang: Lang): { words: string[]; fresh: number } {
  const lesson = BY_ID.get(lessonId);
  if (!lesson) return { words: [], fresh: 0 };
  const allowed = new Set(charsUpTo(lessonId));
  const isNew = new Set(lesson.chars);
  const all = wordSource(lesson, lang).filter((w) => fits(w, allowed));
  const withNew = all.filter((w) => splitChars(w).some((c) => isNew.has(c)));
  const rest = all.filter((w) => !withNew.includes(w));
  return { words: [...withNew, ...rest], fresh: withNew.length };
}

export function candidateWords(lessonId: string, lang: Lang): string[] {
  return lessonWords(lessonId, lang).words;
}

function shuffle<T>(items: T[], rng: Rng): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Mischt so, dass nie dreimal dasselbe hintereinander kommt und Doppelte selten sind.
 * Streng abwechseln wäre falsch: Bei zwei Zeichen ließe sich die Antwort sonst erraten.
 */
function mix<T>(items: T[], key: (x: T) => string, rng: Rng): T[] {
  const distinct = new Set(items.map(key)).size;
  let best = items;
  let bestScore = Infinity;
  for (let attempt = 0; attempt < 24 && bestScore > 0; attempt++) {
    const a = shuffle(items, rng);
    let score = 0;
    for (let i = 1; i < a.length; i++) {
      if (key(a[i]) !== key(a[i - 1])) continue;
      if (distinct > 2) score += 1;
      if (i > 1 && key(a[i]) === key(a[i - 2])) score += 10;
    }
    if (score < bestScore) [best, bestScore] = [a, score];
  }
  return best;
}

interface CharItem {
  ch: string;
  isNew: boolean;
}

/** Jedes neue Zeichen mindestens einmal, dann etwa 70 % neue und 30 % Wiederholung, schwache Zeichen bevorzugt. */
function charItems(count: number, fresh: string[], review: string[], rng: Rng): CharItem[] {
  const items: CharItem[] = fresh.map((ch) => ({ ch, isNew: true }));
  // Neue Zeichen reihum, damit keines zu kurz kommt; das schwächere zuerst.
  let queue: string[] = [];
  while (items.length < count) {
    if (review.length && rng() >= 0.7) {
      items.push({ ch: pickWeighted(review, rng), isNew: false });
      continue;
    }
    if (!queue.length) queue = shuffle(fresh, rng).sort((a, b) => mastery(a) - mastery(b));
    items.push({ ch: queue.shift()!, isNew: true });
  }
  return mix(items, (x) => x.ch, rng);
}

function wordWeight(word: string): number {
  const cs = splitChars(word);
  const avg = cs.reduce((s, c) => s + mastery(c), 0) / cs.length;
  return 1 + 2 * (1 - avg);
}

/** Zieht bis zu n verschiedene Wörter, gewichtet nach Unsicherheit der enthaltenen Zeichen. */
function drawWords(pool: string[], n: number, rng: Rng): string[] {
  const rest = [...pool];
  const out: string[] = [];
  while (out.length < n && rest.length) {
    const weights = rest.map(wordWeight);
    let r = rng() * weights.reduce((s, w) => s + w, 0);
    let i = 0;
    for (; i < rest.length - 1; i++) {
      r -= weights[i];
      if (r < 0) break;
    }
    out.push(rest.splice(i, 1)[0]);
  }
  return out;
}

/** Ab dieser Lektion dürfen auch längere Wörter vorkommen. */
const LONG_WORDS_FROM = LESSONS.findIndex((l) => l.id === 'hl');

export function buildLesson(id: string, lang: Lang, rng: Rng = Math.random): Step[] {
  const lesson = BY_ID.get(id);
  if (!lesson || (lesson.only && lesson.only !== lang)) return [];
  if (lesson.kind === 'basics') return BASICS_PAGES.map((page) => ({ kind: 'info', id: page }));

  const fresh = lesson.chars;
  const review = charsUpTo(id).filter((c) => !fresh.includes(c));
  const steps: Step[] = fresh.map((ch) => ({ kind: 'intro', ch }));

  const drill = (kind: 'rx' | 'tx', items: CharItem[]): Step[] =>
    items.map((it) => ({ kind, unit: 'char', text: it.ch, ...(it.isNew ? { isNew: true } : {}) }));
  const rx = drill('rx', charItems(Math.max(6, fresh.length + 1), fresh, review, rng));
  const tx = drill('tx', charItems(Math.max(5, fresh.length), fresh, review, rng));
  // Hören und Senden wechseln sich blockweise ab.
  const rxHalf = Math.ceil(rx.length / 2);
  const txHalf = Math.ceil(tx.length / 2);
  steps.push(...rx.slice(0, rxHalf), ...tx.slice(0, txHalf), ...rx.slice(rxHalf), ...tx.slice(txHalf));

  const finale = lesson.finale ? lesson.finale[lang === 'de' ? 0 : 1] : null;
  const index = LESSONS.indexOf(lesson);
  const maxLen = lesson.kind === 'letters' && index < LONG_WORDS_FROM ? 5 : 7;
  const { words, fresh: freshCount } = lessonWords(id, lang);
  const usable = (w: string, limit: number) => w !== finale && w.length <= limit;
  const prefer = (limit: number, taken: string[]): string[] => {
    const withNew = words.slice(0, freshCount).filter((w) => usable(w, limit) && !taken.includes(w));
    if (withNew.length >= 3) return withNew;
    return words.filter((w) => usable(w, limit) && !taken.includes(w));
  };
  let rxWords = drawWords(prefer(maxLen, []), 2, rng);
  // Sehr frühe Lektionen haben kaum Wörter: dann darf das Abschlusswort schon einmal zu hören sein.
  if (!rxWords.length && finale) rxWords = [finale];
  const txWords = drawWords(prefer(Math.min(maxLen, 5), rxWords), 1, rng);
  for (const text of rxWords) steps.push({ kind: 'rx', unit: 'word', text });
  for (const text of txWords) steps.push({ kind: 'tx', unit: 'word', text });
  if (finale) steps.push({ kind: 'tx', unit: 'word', text: finale, finale: true });
  return steps;
}

export interface PracticeOptions {
  dir: 'rx' | 'tx';
  unit: 'char' | 'word';
  /** Zeichen, die vorkommen dürfen */
  pool: string[];
  lang: Lang;
  count: number;
  rng?: Rng;
}

/** Alle Wörter der Sprache, die sich nur aus dem Zeichenvorrat bilden lassen. */
export function practiceWords(pool: string[], lang: Lang): string[] {
  const allowed = new Set(pool);
  const sources = [...WORDS[lang], ...DIGIT_WORDS, ...PUNCT_WORDS[lang], ...(lang === 'de' ? UMLAUT_WORDS : [])];
  return [...new Set(sources)].filter((w) => fits(w, allowed));
}

/** Freies Training. Gibt es zu wenige passende Wörter, wird mit einzelnen Zeichen geübt. */
export function buildPractice(opts: PracticeOptions): Step[] {
  const rng = opts.rng ?? Math.random;
  const pool = [...new Set(opts.pool)].filter((c) => c in CODE && (opts.lang === 'de' || !UMLAUT_CHARS.has(c)));
  const count = Math.max(0, Math.floor(opts.count));
  if (!pool.length || !count) return [];
  const steps: Step[] = [];

  if (opts.unit === 'word') {
    const words = practiceWords(pool, opts.lang);
    if (words.length >= 3) {
      let bag: string[] = [];
      let last = '';
      while (steps.length < count) {
        if (!bag.length) bag = words.filter((w) => w !== last);
        const [text] = drawWords(bag, 1, rng);
        bag = bag.filter((w) => w !== text);
        last = text;
        steps.push({ kind: opts.dir, unit: 'word', text });
      }
      return steps;
    }
  }

  let last = '';
  while (steps.length < count) {
    const from = pool.length > 1 ? pool.filter((c) => c !== last) : pool;
    const text = pickWeighted(from, rng);
    last = text;
    steps.push({ kind: opts.dir, unit: 'char', text });
  }
  return steps;
}

/** Kleiner, reproduzierbarer Zufallsgenerator (für Tests). */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
