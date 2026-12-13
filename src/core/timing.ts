/** Morse-Zeitmaß: Punkt = 1 Einheit, Strich = 3, Pause im Zeichen = 1, zwischen Zeichen = 3, zwischen Wörtern = 7. */

import type { Sym, Token } from './morse';

/** Länge einer Einheit in Sekunden (Normwort PARIS = 50 Einheiten). */
export function unit(wpm: number): number {
  return 1.2 / wpm;
}

export interface Pace {
  /** Einheit der Zeichen selbst */
  u: number;
  letterGap: number;
  wordGap: number;
}

/**
 * Farnsworth-Zeitmaß: Zeichen klingen im Tempo charWpm, die Pausen werden gestreckt,
 * bis insgesamt effWpm erreicht ist. So prägt sich der Klang ein statt das Abzählen.
 */
export function pace(charWpm: number, effWpm: number): Pace {
  const u = unit(charWpm);
  if (effWpm >= charWpm) return { u, letterGap: 3 * u, wordGap: 7 * u };
  const extra = (60 * charWpm - 37.2 * effWpm) / (effWpm * charWpm);
  return { u, letterGap: (3 * extra) / 19, wordGap: (7 * extra) / 19 };
}

export interface ToneEvent {
  /** Index des Zeichens in der Token-Liste */
  token: number;
  /** Index des Punkts oder Strichs im Zeichen */
  index: number;
  sym: Sym;
  start: number;
  dur: number;
}

export interface CharSpan {
  token: number;
  start: number;
  /** Ende des letzten Tons */
  end: number;
}

export interface Timeline {
  tones: ToneEvent[];
  chars: CharSpan[];
  total: number;
}

export function buildTimeline(tokens: Token[], p: Pace): Timeline {
  const tones: ToneEvent[] = [];
  const chars: CharSpan[] = [];
  let t = 0;
  let pendingGap = 0;
  tokens.forEach((tok, token) => {
    if (tok.space) {
      if (chars.length) pendingGap = p.wordGap;
      return;
    }
    if (!tok.code) return;
    t += pendingGap;
    const start = t;
    tok.code.split('').forEach((s, index) => {
      const dur = s === '-' ? 3 * p.u : p.u;
      tones.push({ token, index, sym: s as Sym, start: t, dur });
      t += dur + (index < tok.code!.length - 1 ? p.u : 0);
    });
    chars.push({ token, start, end: t });
    pendingGap = p.letterGap;
  });
  return { tones, chars, total: t };
}

export interface KeyTiming {
  /** Bis zu dieser Dauer zählt ein Tastendruck als Punkt */
  ditMax: number;
  /** Nach so viel Stille ist das Zeichen zu Ende */
  letterGap: number;
  /** Nach so viel Stille beginnt ein neues Wort */
  wordGap: number;
  u: number;
}

/**
 * Zeitmaß für das eigene Tasten. Punkt und Strich messen sich am Abspieltempo (charWpm):
 * Was du hörst, sollst du genauso tasten können. Die Grenze liegt bei 2 Einheiten, genau zwischen Punkt (1) und Strich (3).
 * Nur die Pause bis zum Zeichenende richtet sich nach patienceWpm, damit Anfänger Zeit zum Nachdenken haben.
 */
export function keyTiming(charWpm: number, patienceWpm = charWpm): KeyTiming {
  const u = unit(charWpm);
  const letterGap = Math.max(4 * u, 4 * unit(patienceWpm));
  return { u, ditMax: 2 * u, letterGap, wordGap: Math.max(11 * u, letterGap * 2.5) };
}

export function classify(dur: number, ditMax: number): Sym {
  return dur < ditMax ? '.' : '-';
}

export interface Mark {
  start: number;
  dur: number;
  sym: Sym;
}

export interface Rhythm {
  /** Durchschnittliche Strichlänge geteilt durch durchschnittliche Punktlänge */
  ratio: number | null;
  verdict: 'ok' | 'dahShort' | 'dahLong' | 'none';
}

/** Bewertet das Längenverhältnis von Strichen zu Punkten (ideal 3:1). */
export function rhythm(marks: Mark[]): Rhythm {
  const dits = marks.filter((m) => m.sym === '.').map((m) => m.dur);
  const dahs = marks.filter((m) => m.sym === '-').map((m) => m.dur);
  if (!dits.length || !dahs.length) return { ratio: null, verdict: 'none' };
  const avg = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
  const ratio = avg(dahs) / Math.max(avg(dits), 0.02);
  return { ratio, verdict: ratio < 2 ? 'dahShort' : ratio > 5.5 ? 'dahLong' : 'ok' };
}

/* ---------- Anpassende Bewertung der eigenen Taste ---------- */

/** Wie lang deine Punkte und Striche zuletzt waren (Sekunden). */
export interface FistEstimate {
  dit: number;
  dah: number;
}

/** Startwert: das Lehrbuchmaß des Abspieltempos. */
export function initialFist(u: number): FistEstimate {
  return { dit: u, dah: 3 * u };
}

/**
 * Grenze zwischen Punkt und Strich für dein Tempo: das geometrische Mittel deiner Punkt- und Strichlänge
 * (beim Ideal 1:3 also 1,73 Einheiten). Begrenzt, damit ein einzelner Ausreißer die Bewertung nicht kippt.
 */
export function adaptiveThreshold(f: FistEstimate, u: number): number {
  return Math.min(4 * u, Math.max(1.3 * u, Math.sqrt(f.dit * f.dah)));
}

const ALPHA = 0.3;

/** Lernt aus einem fertig bewerteten Buchstaben dein Tempo. */
export function learnFist(f: FistEstimate, marks: Mark[], u: number): FistEstimate {
  let { dit, dah } = f;
  for (const m of marks) {
    if (m.sym === '.') dit += ALPHA * (m.dur - dit);
    else dah += ALPHA * (m.dur - dah);
  }
  // Grenzen: höchstens doppelt so schnell oder dreimal so langsam wie abgespielt; Strich mindestens 1,8 Punkte.
  dit = Math.min(3 * u, Math.max(0.5 * u, dit));
  dah = Math.min(9 * u, Math.max(1.8 * dit, Math.max(1.5 * u, dah)));
  return { dit, dah };
}

/** Ab diesem Verhältnis zweier Töne in einem Buchstaben ist der längere ein Strich. */
export const CONTRAST = 1.8;
/** Kleinere Sprünge gelten nicht als Trennung zwischen Punkt und Strich. */
const MIN_JUMP = 1.5;

/**
 * Bewertet die Töne eines Buchstabens neu, sobald er fertig ist. Gibt es darin deutlich kurze und deutlich
 * lange Töne, entscheidet ihr Verhältnis zueinander (wie beim Hören), sonst die Grenze für dein Tempo.
 */
export function classifyLetter(durs: number[], threshold: number): Sym[] {
  const byLength = (d: number): Sym => (d < threshold ? '.' : '-');
  if (durs.length < 2) return durs.map(byLength);
  const sorted = [...durs].sort((a, b) => a - b);
  // Sprünge zwischen benachbarten Längen. Gibt es mehrere (kurz, mittel, lang), trennt der Sprung, der der
  // Grenze für dein Tempo am nächsten liegt: Ein mittellanger Ton zählt dann so, wie er auch allein gezählt hätte.
  let cut = -1;
  let best = 0;
  let nearest = Infinity;
  for (let i = 1; i < sorted.length; i++) {
    const lo = Math.max(sorted[i - 1], 0.001);
    const r = sorted[i] / lo;
    best = Math.max(best, r);
    if (r < MIN_JUMP) continue;
    const off = Math.abs(Math.log(Math.sqrt(lo * sorted[i]) / threshold));
    if (off < nearest) {
      nearest = off;
      cut = sorted[i];
    }
  }
  if (best < CONTRAST) return durs.map(byLength);
  // Ein Sprung im Buchstaben: alles ab dem Sprung ist Strich. Einzelne sehr lange oder sehr kurze Töne
  // bleiben trotzdem eindeutig, deshalb gilt die Tempo-Grenze mit großem Abstand weiter.
  return durs.map((d) => (d >= 2 * threshold ? '-' : d < threshold / 2 ? '.' : d >= cut ? '-' : '.'));
}
