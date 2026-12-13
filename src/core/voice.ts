/**
 * Sprachsteuerung: Auswertung dessen, was die Spracherkennung gehört hat.
 * Reine Logik ohne Browser, damit sie sich testen lässt.
 *
 * Man darf einen Buchstaben auf drei Arten antworten:
 *  - den Buchstaben selbst („be“, „B“),
 *  - ein Wort aus dem Buchstabieralphabet („Berta“, „Bravo“),
 *  - irgendein Wort, das mit dem Buchstaben beginnt („Banane“). Wörter erkennt die Spracherkennung zuverlässiger als einzelne Laute.
 */

import type { Lang } from './morse';

/** Buchstabiertafel zum Sprechen und als Hilfe auf dem Bildschirm. */
export const SPELL: Record<Lang, Record<string, string>> = {
  de: {
    A: 'Anton', B: 'Berta', C: 'Cäsar', D: 'Dora', E: 'Emil', F: 'Friedrich', G: 'Gustav', H: 'Heinrich', I: 'Ida',
    J: 'Julius', K: 'Kaufmann', L: 'Ludwig', M: 'Martha', N: 'Nordpol', O: 'Otto', P: 'Paula', Q: 'Quelle',
    R: 'Richard', S: 'Samuel', T: 'Theodor', U: 'Ulrich', V: 'Viktor', W: 'Wilhelm', X: 'Xanthippe', Y: 'Ypsilon',
    Z: 'Zacharias', Ä: 'Ärger', Ö: 'Ökonom', Ü: 'Übermut', CH: 'Charlotte',
  },
  en: {
    A: 'Alpha', B: 'Bravo', C: 'Charlie', D: 'Delta', E: 'Echo', F: 'Foxtrot', G: 'Golf', H: 'Hotel', I: 'India',
    J: 'Juliet', K: 'Kilo', L: 'Lima', M: 'Mike', N: 'November', O: 'Oscar', P: 'Papa', Q: 'Quebec', R: 'Romeo',
    S: 'Sierra', T: 'Tango', U: 'Uniform', V: 'Victor', W: 'Whiskey', X: 'X-ray', Y: 'Yankee', Z: 'Zulu',
  },
};

/** Wie die Spracherkennung Buchstabennamen schreibt (klein, ohne Bindestriche und Apostrophe). */
const LETTER_NAMES: Record<Lang, Record<string, string>> = {
  de: {
    a: 'A', ah: 'A', be: 'B', bee: 'B', ce: 'C', ze: 'C', tse: 'C', de: 'D', e: 'E', eh: 'E', ef: 'F', eff: 'F',
    ge: 'G', geh: 'G', ha: 'H', hah: 'H', i: 'I', ih: 'I', jot: 'J', yot: 'J', ka: 'K', kah: 'K', el: 'L', ell: 'L',
    em: 'M', en: 'N', o: 'O', oh: 'O', pe: 'P', peh: 'P', ku: 'Q', kuh: 'Q', qu: 'Q', er: 'R', es: 'S', ess: 'S',
    te: 'T', teh: 'T', u: 'U', uh: 'U', fau: 'V', vau: 'V', we: 'W', weh: 'W', ix: 'X', iks: 'X', ypsilon: 'Y',
    zet: 'Z', zett: 'Z', tset: 'Z', ch: 'CH',
    // Gleich klingende Wörter, die Spracherkenner statt des Buchstabennamens schreiben (wie im Queens-Clone):
    aa: 'A', beh: 'B', zeh: 'C', zäh: 'C', see: 'C', tsee: 'C', dee: 'D', deh: 'D', ee: 'E', gee: 'G',
    haa: 'H', ie: 'I', jott: 'J', jod: 'J', kaa: 'K', elle: 'L', emm: 'M', enn: 'N', oo: 'O', pee: 'P', err: 'R',
    äs: 'S', tee: 'T', the: 'T', thee: 'T', wee: 'W', ics: 'X', üpsilon: 'Y', ipsilon: 'Y', zed: 'Z',
    äh: 'Ä', öh: 'Ö', üh: 'Ü',
  },
  en: {
    a: 'A', ay: 'A', b: 'B', be: 'B', bee: 'B', c: 'C', see: 'C', sea: 'C', cee: 'C', d: 'D', dee: 'D', e: 'E', ef: 'F',
    eff: 'F', g: 'G', gee: 'G', aitch: 'H', haitch: 'H', i: 'I', eye: 'I', j: 'J', jay: 'J', k: 'K', kay: 'K',
    el: 'L', ell: 'L', em: 'M', en: 'N', o: 'O', oh: 'O', p: 'P', pee: 'P', pea: 'P', q: 'Q', cue: 'Q', queue: 'Q',
    r: 'R', are: 'R', ar: 'R', es: 'S', ess: 'S', t: 'T', tee: 'T', tea: 'T', u: 'U', you: 'U', v: 'V', vee: 'V',
    doubleu: 'W', ex: 'X', y: 'Y', why: 'Y', wye: 'Y', z: 'Z', zed: 'Z', zee: 'Z',
    // Gleich klingende Wörter, die Spracherkenner statt des Buchstabennamens schreiben:
    hey: 'A', bea: 'B', dea: 'D', jaye: 'J', kaye: 'K', aye: 'I', owe: 'O', ewe: 'U', yew: 'U', tease: 'T',
  },
};

const DIGIT_WORDS: Record<Lang, Record<string, string>> = {
  de: {
    null: '0', eins: '1', ein: '1', eine: '1', zwei: '2', zwo: '2', drei: '3', vier: '4', fünf: '5', funf: '5',
    sechs: '6', sieben: '7', acht: '8', neun: '9',
  },
  en: {
    zero: '0', one: '1', two: '2', to: '2', too: '2', three: '3', four: '4', for: '4', five: '5', six: '6', seven: '7',
    eight: '8', ate: '8', nine: '9',
  },
};

const PUNCT_WORDS: Record<Lang, Record<string, string>> = {
  de: { punkt: '.', komma: ',', fragezeichen: '?' },
  en: { period: '.', dot: '.', fullstop: '.', comma: ',', questionmark: '?' },
};

/** Wörter, die das Antworten nur einleiten. */
const FILLERS: Record<Lang, string[]> = {
  de: ['der', 'die', 'das', 'ein', 'buchstabe', 'ist', 'wie', 'ich', 'glaube', 'denke', 'vielleicht', 'ähm', 'äh', 'hm', 'also'],
  en: ['the', 'a', 'an', 'letter', 'is', 'its', 'it', 'i', 'think', 'maybe', 'um', 'uh', 'hm', 'like', 'as'],
};

const SPOKEN_DIGITS_DE = ['null', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun'];
const SPOKEN_DIGITS_EN = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

/** Klein schreiben, Satzzeichen und Bindestriche entfernen, in Wörter zerlegen. */
export function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[-'’]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

/** Entfernt einleitende Füllwörter („der Buchstabe …“). Bleibt nichts übrig, bleibt das Original. */
function stripFillers(tokens: string[], lang: Lang): string[] {
  let i = 0;
  while (i < tokens.length - 1 && FILLERS[lang].includes(tokens[i])) i++;
  return tokens.slice(i);
}

const SPELL_LOOKUP: Record<Lang, Record<string, string>> = {
  de: Object.fromEntries([
    ...Object.entries(SPELL.de).map(([ch, w]) => [w.toLowerCase(), ch]),
    ['caesar', 'C'], ['cesar', 'C'], ['konrad', 'K'], ['kurt', 'K'], ['zeppelin', 'Z'], ['xaver', 'X'], ['yacht', 'Y'],
    ['oekonom', 'Ö'], ['aerger', 'Ä'], ['uebermut', 'Ü'], ['bertha', 'B'], ['martha', 'M'],
  ]),
  en: Object.fromEntries([
    ...Object.entries(SPELL.en).map(([ch, w]) => [w.toLowerCase().replace(/-/g, ''), ch]),
    ['alfa', 'A'], ['juliett', 'J'], ['xray', 'X'], ['whisky', 'W'],
  ]),
};

/** Ganz eindeutige Treffer: Buchstabenname, Buchstabierwort, Ziffer, Satzzeichen. */
export function strictChar(text: string, lang: Lang): string | null {
  const tokens = stripFillers(words(text), lang);
  if (!tokens.length) return null;
  if (lang === 'en' && tokens.length === 2 && tokens[0] === 'double' && tokens[1] === 'u') return 'W';
  if (tokens.length === 2 && tokens.every((t) => t.length === 1) && lang === 'de' && tokens.join('') === 'ch') return 'CH';
  if (tokens.length === 2 && lang === 'en' && tokens.join('') === 'questionmark') return '?';
  if (tokens.length === 2 && lang === 'en' && tokens.join('') === 'fullstop') return '.';
  if (tokens.length !== 1) return null;
  const t = tokens[0];
  if (/^\d$/.test(t)) return t;
  if (DIGIT_WORDS[lang][t]) return DIGIT_WORDS[lang][t];
  if (PUNCT_WORDS[lang][t]) return PUNCT_WORDS[lang][t];
  if (LETTER_NAMES[lang][t]) return LETTER_NAMES[lang][t];
  if (SPELL_LOOKUP[lang][t]) return SPELL_LOOKUP[lang][t];
  if (t.length === 1 && /\p{L}/u.test(t)) {
    const up = t.toUpperCase();
    return lang === 'de' || !'ÄÖÜ'.includes(up) ? up : null;
  }
  return null;
}

/** Erster Buchstabe des ersten Worts („Banane“ → B). Im Deutschen zählt „Ch…“ als CH. */
export function firstLetter(text: string, lang: Lang): string | null {
  const tokens = stripFillers(words(text), lang);
  if (!tokens.length) return null;
  const w = tokens[0];
  if (/^\d/.test(w)) return w[0];
  if (lang === 'de' && w.startsWith('ch')) return 'CH';
  const c = w[0].toUpperCase();
  if (!/^\p{L}$/u.test(c)) return null;
  if (lang === 'en' && 'ÄÖÜ'.includes(c)) return null;
  if (!'ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ'.includes(c)) return null;
  return c;
}

/** Wörter, die in einer längeren Antwort nie der gemeinte Buchstabe sind („ein“ wäre sonst die 1). */
const NOT_IN_SENTENCE: Record<Lang, Set<string>> = {
  de: new Set(['ein', 'eine', 'er', 'es', 'see']),
  en: new Set(['to', 'too', 'for', 'ate', 'a', 'i', 'you', 'are', 'see', 'why', 'owe']),
};

/**
 * Antworten aus mehreren Wörtern („das Getränk Tee“, „T wie Theodor“, „Tee, glaube ich“): Von hinten nach vorn
 * zählt das erste Wort, das eindeutig ein Zeichen ist. Nur kurze Antworten, damit ein Satz nicht zufällig passt.
 */
export function sentenceChar(text: string, lang: Lang): string | null {
  const tokens = stripFillers(words(text), lang);
  if (tokens.length < 2 || tokens.length > 5) return null;
  for (let i = tokens.length - 1; i >= 0; i--) {
    const t = tokens[i];
    if (FILLERS[lang].includes(t) || NOT_IN_SENTENCE[lang].has(t)) continue;
    const st = strictChar(t, lang);
    if (st) return st;
  }
  return null;
}

export interface Heard {
  /** Die wahrscheinlichste Deutung, für die Rückmeldung */
  best: string | null;
  /** Alle Deutungen, die als richtig gelten, wenn das Ziel darunter ist */
  accepted: Set<string>;
}

/** Wertet bis zu mehrere Hörvarianten der Spracherkennung als einzelnes Zeichen aus. */
export function interpretChar(alts: string[], lang: Lang): Heard {
  const accepted = new Set<string>();
  let anyStrict: string | null = null;
  for (const a of alts) {
    const st = strictChar(a, lang) ?? sentenceChar(a, lang);
    if (st) {
      accepted.add(st);
      anyStrict ??= st;
    }
  }
  // Ist die beste Hörvariante ein beliebiges Wort, zählt dessen Anfangsbuchstabe.
  const topStrict = alts.length ? strictChar(alts[0], lang) ?? sentenceChar(alts[0], lang) : null;
  const first = alts.length && !topStrict ? firstLetter(alts[0], lang) : null;
  if (first) accepted.add(first);
  return { best: topStrict ?? first ?? anyStrict, accepted };
}

/**
 * Buchstabennamen, die sich so ähnlich anhören, dass die Spracherkennung sie verwechselt („te“, „de“, „pe“).
 * Gehört wird oft der Nachbar, obwohl der richtige Buchstabe gesagt wurde.
 */
const SOUND_GROUPS: Record<Lang, string[]> = {
  de: ['BCDEGPTWÄ', 'FLMNRS', 'AHK', 'QU', 'OÖ', 'IY'],
  en: ['BCDEGPTVZ', 'AJKH', 'FSX', 'MN', 'IY', 'QUW'],
};

function soundsAlike(a: string, b: string, lang: Lang): boolean {
  return a !== b && SOUND_GROUPS[lang].some((g) => g.includes(a) && g.includes(b));
}

/**
 * Bewertet eine Antwort auf ein Zeichen. `pool` sind die Zeichen, die in dieser Runde vorkommen können: Hört die
 * Spracherkennung einen ähnlich klingenden Buchstaben, der hier gar nicht vorkommt (in der Lektion E/T etwa „de“
 * statt „te“), war fast sicher der richtige gemeint. Kommt der Nachbar selbst vor, zählt nur das genaue Wort.
 */
export function judgeChar(alts: string[], target: string, lang: Lang, pool: ReadonlySet<string>): { ok: boolean; best: string | null } {
  const r = interpretChar(alts, lang);
  if (r.accepted.has(target)) return { ok: true, best: target };
  for (const a of alts) {
    const x = letterName(a, lang);
    if (x && !pool.has(x) && soundsAlike(x, target, lang)) return { ok: true, best: target };
  }
  return { ok: false, best: r.best };
}

/** Nur ein gesprochener Buchstabenname („te“, „Tee“, „B“), kein Buchstabierwort wie „Dora“: das ist eindeutig. */
function letterName(text: string, lang: Lang): string | null {
  const tokens = stripFillers(words(text), lang);
  if (tokens.length > 5) return null;
  for (let i = tokens.length - 1; i >= 0; i--) {
    const t = tokens[i];
    if (tokens.length > 1 && (FILLERS[lang].includes(t) || NOT_IN_SENTENCE[lang].has(t))) continue;
    if (LETTER_NAMES[lang][t]) return LETTER_NAMES[lang][t];
    if (t.length === 1 && /\p{L}/u.test(t)) return t.toUpperCase();
    if (strictChar(t, lang)) return null;
  }
  return null;
}

export type Command = 'repeat' | 'slower' | 'skip' | 'stop';

const COMMANDS: Record<Lang, Record<Command, string[]>> = {
  de: {
    slower: ['langsamer', 'langsam', 'bitte langsamer', 'zu schnell', 'das war zu schnell'],
    repeat: ['wiederholen', 'wiederhole', 'bitte wiederholen', 'nochmal', 'nochmals', 'noch mal', 'noch einmal'],
    skip: ['weiß nicht', 'weiss nicht', 'keine ahnung', 'lösung', 'überspringen', 'weiter', 'tipp', 'ich weiß es nicht'],
    stop: ['stopp', 'stop', 'aufhören', 'beenden', 'schluss', 'abbrechen'],
  },
  en: {
    slower: ['slower', 'slow', 'slowly', 'more slowly', 'too fast', 'that was too fast'],
    repeat: ['repeat', 'again', 'one more time', 'once more', 'replay', 'say again'],
    skip: ['dont know', 'i dont know', 'solution', 'skip', 'next', 'answer', 'hint', 'no idea'],
    stop: ['stop', 'quit', 'finish', 'end session', 'cancel', 'enough'],
  },
};

/** Höflichkeiten und Zusätze, die an einem Befehl hängen dürfen („nochmal bitte“, „noch mal hören“). */
const COMMAND_EXTRAS: Record<Lang, string[]> = {
  de: ['bitte', 'mal', 'hören', 'abspielen', 'spielen', 'den', 'ton', 'das', 'wort'],
  en: ['please', 'play', 'it', 'that', 'the', 'tone', 'word'],
};
const SLOW_WORDS: Record<Lang, string[]> = { de: ['langsamer', 'langsam'], en: ['slower', 'slow', 'slowly'] };

/**
 * Sprachbefehle gelten nur, wenn sie die ganze Antwort sind, nicht als Teil eines Wortes. Erlaubt sind
 * Zusätze wie „bitte“; mit „langsamer“ wird aus dem Wiederholen ein langsameres Wiederholen.
 */
export function interpretCommand(alts: string[], lang: Lang): Command | null {
  for (const a of alts) {
    const tokens = words(a);
    const slow = tokens.some((t) => SLOW_WORDS[lang].includes(t));
    const core = tokens.filter((t) => !SLOW_WORDS[lang].includes(t));
    // Zusätze dürfen vorn und hinten stehen; jede Zwischenstufe zählt („noch mal hören“ → „noch mal“).
    const variants = [tokens.join(' '), core.join(' ')];
    let rest = core;
    while (rest.length > 1 && COMMAND_EXTRAS[lang].includes(rest[0])) variants.push((rest = rest.slice(1)).join(' '));
    while (rest.length > 1 && COMMAND_EXTRAS[lang].includes(rest[rest.length - 1])) variants.push((rest = rest.slice(0, -1)).join(' '));
    for (const cmd of ['stop', 'slower', 'repeat', 'skip'] as const) {
      const hit = COMMANDS[lang][cmd].some((p) => variants.includes(words(p).join(' ')));
      if (hit) return cmd === 'repeat' && slow ? 'slower' : cmd;
    }
    // Nur Zusätze und „langsamer“ („bitte langsamer“, „mal langsamer“).
    if (slow && core.every((t) => COMMAND_EXTRAS[lang].includes(t))) return 'slower';
  }
  return null;
}

function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length];
}

/** Ziffern aus gesprochenen Zahlen: „eins eins zwei“ oder „112“. */
function spokenDigits(text: string, lang: Lang): string {
  return words(text)
    .map((t) => (/^\d+$/.test(t) ? t : DIGIT_WORDS[lang][t] ?? ''))
    .join('');
}

const fold = (s: string) =>
  s
    .toLowerCase()
    .replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]/g, '');

/**
 * Grobe Lautschrift für den Vergleich gehörter Wörter: Dehnungen, Doppelbuchstaben und gleich klingende
 * Schreibweisen fallen zusammen (Meer/mehr, Wahl/Wal, Stadt/statt, viel/fiel).
 */
export function sounds(word: string): string {
  return word
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/ä/g, 'e').replace(/ö/g, 'o').replace(/ü/g, 'u')
    .replace(/[^a-z0-9]/g, '')
    .replace(/sch/g, 'S').replace(/ch/g, 'C')
    .replace(/ph/g, 'f').replace(/v/g, 'f').replace(/th/g, 't').replace(/dt/g, 't')
    .replace(/ck/g, 'k').replace(/c/g, 'k').replace(/qu/g, 'kw').replace(/tz/g, 'z').replace(/y/g, 'i')
    .replace(/ie/g, 'i').replace(/ai/g, 'ei')
    .replace(/([aeiou])h/g, '$1')
    .replace(/(.)\1+/g, '$1')
    .replace(/d$/, 't').replace(/b$/, 'p').replace(/g$/, 'k');
}

export interface WordResult {
  ok: boolean;
  /** Was gehört wurde, in Großbuchstaben, für die Rückmeldung */
  heard: string | null;
}

/**
 * Wortaufgabe: Man spricht das Wort selbst oder buchstabiert es („H A L L O“). Ein Tippfehler-Abstand von
 * einem Zeichen wird bei Wörtern ab fünf Buchstaben toleriert (Endungen, Verhören).
 */
export function interpretWord(alts: string[], target: string, lang: Lang): WordResult {
  const want = fold(target);
  const digitsTarget = /^\d+$/.test(target);
  let heard: string | null = null;
  // Ganze Antwort und, bei kurzen Sätzen („das Wort Hallo“), jedes einzelne Wort.
  const tries = alts.flatMap((a) => {
    const ws = words(a);
    return !digitsTarget && ws.length >= 2 && ws.length <= 5 ? [a, ...ws.slice().reverse()] : [a];
  });
  for (const a of tries) {
    const got = digitsTarget ? spokenDigits(a, lang) : fold(a);
    if (!got) continue;
    heard ??= digitsTarget ? got : a.trim().toUpperCase();
    if (got === want) return { ok: true, heard };
    if (digitsTarget) continue;
    if (want.length >= 5 && editDistance(got, want) <= 1) return { ok: true, heard };
    // Gleich klingende Schreibweisen („mehr“ für Meer, „Wal“ für Wahl).
    const pw = sounds(want);
    const pg = sounds(got);
    if (pw.length >= 2 && (pg === pw || (pw.length >= 5 && editDistance(pg, pw) <= 1))) return { ok: true, heard };
    // Die Erkennung hängt gern eine Endung an („rasende“ für Rasen).
    if (want.length >= 4 && got.startsWith(want) && got.length - want.length <= 2) return { ok: true, heard };
  }
  return { ok: false, heard };
}

/** Zum Vorlesen: wie ein Zeichen gesagt wird. */
export function spoken(ch: string, lang: Lang): string {
  if (/^\d$/.test(ch)) return (lang === 'de' ? SPOKEN_DIGITS_DE : SPOKEN_DIGITS_EN)[Number(ch)];
  if (ch === '.') return lang === 'de' ? 'Punkt' : 'period';
  if (ch === ',') return lang === 'de' ? 'Komma' : 'comma';
  if (ch === '?') return lang === 'de' ? 'Fragezeichen' : 'question mark';
  const word = SPELL[lang][ch];
  const name = ch === 'CH' ? 'C H' : ch;
  return word ? (lang === 'de' ? `${name} wie ${word}` : `${name} as in ${word}`) : name;
}

/** Hilfswörter für die Erkennung auf dem Gerät: Buchstabierwörter und Befehle, die sonst oft verhört werden. */
export function phraseHints(lang: Lang): [string, number][] {
  const out: [string, number][] = Object.values(SPELL[lang]).map((w) => [w, 5]);
  const cmds = lang === 'de' ? ['nochmal', 'langsamer', 'weiß nicht', 'stopp'] : ['again', 'slower', "don't know", 'stop'];
  for (const c of cmds) out.push([c, 4]);
  return out;
}
