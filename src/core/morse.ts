/** Morse-Tabelle (ITU), deutsche Zusatzzeichen und Hilfsfunktionen. '.' = Punkt (dit), '-' = Strich (dah). */

export type Sym = '.' | '-';
export type Lang = 'de' | 'en';

export const LETTERS: Record<string, string> = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..',
  J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.',
  S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
};

/** Im deutschen Morsealphabet üblich; füllen den vierten Ring des Baums vollständig auf. */
export const UMLAUTS: Record<string, string> = { Ä: '.-.-', Ö: '---.', Ü: '..--', CH: '----' };

export const DIGITS: Record<string, string> = {
  '1': '.----', '2': '..---', '3': '...--', '4': '....-', '5': '.....',
  '6': '-....', '7': '--...', '8': '---..', '9': '----.', '0': '-----',
};

export const PUNCT: Record<string, string> = { '.': '.-.-.-', ',': '--..--', '?': '..--..' };

export const CODE: Record<string, string> = { ...LETTERS, ...UMLAUTS, ...DIGITS, ...PUNCT };

const DECODE_ALL: Record<string, string> = Object.fromEntries(Object.entries(CODE).map(([ch, code]) => [code, ch]));

/** Zeichen zu einem Code. Umlaute und CH gibt es nur im deutschen Alphabet. */
export function decode(code: string, lang: Lang): string | null {
  const ch = DECODE_ALL[code];
  if (!ch) return null;
  if (lang !== 'de' && ch in UMLAUTS) return null;
  return ch;
}

export function isLetter(ch: string): boolean {
  return ch in LETTERS || ch in UMLAUTS;
}

/** Alle Knoten des Baums bis Tiefe 4, als Codes ('.', '-', '..', …). */
export const TREE_CODES: string[] = (() => {
  const out: string[] = [];
  const grow = (prefix: string) => {
    if (prefix.length === 4) return;
    for (const s of ['.', '-']) {
      out.push(prefix + s);
      grow(prefix + s);
    }
  };
  grow('');
  return out;
})();

/** Knoten jenseits des vierten Rings: die Ziffern (Tiefe 5) und die Satzzeichen samt Zwischenstation (Tiefe 6). */
export const DEEP_CODES: string[] = (() => {
  const out = new Set<string>(Object.values(DIGITS));
  for (const code of Object.values(PUNCT)) for (let i = 5; i <= code.length; i++) out.add(code.slice(0, i));
  return [...out].sort((a, b) => a.length - b.length);
})();

/** So viele Ringe braucht die Karte, um diese Zeichen zu zeigen (mindestens 4). */
export function depthFor(chars: Iterable<string>): number {
  let d = 4;
  for (const c of chars) d = Math.max(d, CODE[c]?.length ?? 0);
  return Math.min(6, d);
}

/** Alle Wegstationen zu einem Code: '.--.' → ['.', '.-', '.--', '.--.'] */
export function prefixes(code: string): string[] {
  const out: string[] = [];
  for (let i = 1; i <= code.length; i++) out.push(code.slice(0, i));
  return out;
}

/** Sprechweise des Rhythmus: '.--.' → 'di-dah-dah-dit' */
export function didah(code: string): string {
  return code
    .split('')
    .map((s, i) => (s === '-' ? 'dah' : i === code.length - 1 ? 'dit' : 'di'))
    .join('-');
}

export interface Token {
  /** Angezeigtes Zeichen */
  ch: string;
  /** Morsecode oder null (Leerzeichen bzw. unbekanntes Zeichen) */
  code: string | null;
  space?: boolean;
}

/** Zerlegt freien Text in morsbare Zeichen. ß wird zu SS; ohne deutsche Zeichen werden Umlaute umschrieben. */
export function tokenize(text: string, lang: Lang): Token[] {
  const out: Token[] = [];
  const upper = text.replace(/[ßẞ]/g, 'ss').toUpperCase();
  for (const raw of upper) {
    if (/\s/.test(raw)) {
      if (out.length && !out[out.length - 1].space) out.push({ ch: ' ', code: null, space: true });
      continue;
    }
    if (lang !== 'de' && raw in UMLAUTS) {
      const base = { Ä: 'AE', Ö: 'OE', Ü: 'UE' }[raw as 'Ä' | 'Ö' | 'Ü'];
      for (const b of base) out.push({ ch: b, code: CODE[b] });
      continue;
    }
    out.push({ ch: raw, code: CODE[raw] ?? null });
  }
  while (out.length && out[out.length - 1].space) out.pop();
  return out;
}
