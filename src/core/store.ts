/** Einstellungen und Lernstand als Signale, dauerhaft im localStorage. Läuft auch ohne Browser (Tests). */

import { signal } from '@preact/signals';
import { audio } from './audio';
import { LESSONS } from './course';
import type { Lang } from './morse';

const KEY = 'morsepath.v1';
/** Gewicht der neuesten Antwort im gleitenden Mittel. */
export const ALPHA = 0.3;

export interface Settings {
  lang: Lang;
  /** Tonhöhe in Hz (400–900) */
  freq: number;
  /** 0–1 */
  volume: number;
  /** Tempo der Zeichen (5–25 WpM) */
  charWpm: number;
  /** Gesamttempo mit gestreckten Pausen (3–25, nie über charWpm) */
  effWpm: number;
  /** Tempo für das eigene Tasten (5–20) */
  keyWpm: number;
  keyMode: 'straight' | 'paddles';
  /** Form der Karte: Ringe um die Antenne oder rechteckig wie eine Platine */
  map: 'ring' | 'card';
  vibrate: boolean;
  /** Geräusche für richtig, falsch und geschafft */
  sounds: boolean;
  mnemonics: boolean;
  /** Merkwörter von innen nach außen (beginnen mit E oder T) */
  routeMnemonics: boolean;
  /** Sprachsteuerung zum Üben ohne Tippen (Freisprechen) anbieten */
  voice: boolean;
}

export interface CharStat {
  /** Hören: gleitendes Mittel der Trefferquote, 0–1 */
  rx: number;
  /** Senden: gleitendes Mittel der Trefferquote, 0–1 */
  tx: number;
  /** Anzahl aller Antworten */
  n: number;
  rxN: number;
  txN: number;
}

export interface LessonResult {
  stars: number;
  acc: number;
  /** Zeitstempel (ms) des letzten Abschlusses */
  at: number;
}

export interface Progress {
  lessons: Record<string, LessonResult>;
  chars: Record<string, CharStat>;
  /** 'A>N': A wurde gespielt, N geantwortet */
  confusions: Record<string, number>;
}

export type Dir = 'rx' | 'tx';
export type Rng = () => number;

function defaultLang(): Lang {
  try {
    if (typeof navigator === 'undefined') return 'en';
    // Bevorzugte Sprache des Browsers: Deutsch (de, de-AT, de-CH …) auf Deutsch, alles andere auf Englisch.
    const first = navigator.languages?.[0] ?? navigator.language ?? '';
    return /^de\b/i.test(first) ? 'de' : 'en';
  } catch {
    return 'en';
  }
}

export function defaultSettings(): Settings {
  return {
    lang: defaultLang(),
    freq: 620,
    volume: 0.8,
    charWpm: 15,
    effWpm: 7,
    keyWpm: 8,
    keyMode: 'straight',
    map: 'ring',
    vibrate: false,
    sounds: true,
    mnemonics: true,
    routeMnemonics: false,
    voice: false,
  };
}

export function emptyProgress(): Progress {
  return { lessons: {}, chars: {}, confusions: {} };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const numIn = (v: unknown, lo: number, hi: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;

/** Bringt beliebige (alte, beschädigte) Daten in gültige Einstellungen. */
export function cleanSettings(raw: unknown): Settings {
  const d = defaultSettings();
  if (!isObj(raw)) return d;
  const charWpm = Math.round(numIn(raw.charWpm, 5, 25, d.charWpm));
  return {
    lang: raw.lang === 'de' || raw.lang === 'en' ? raw.lang : d.lang,
    freq: Math.round(numIn(raw.freq, 400, 900, d.freq)),
    volume: numIn(raw.volume, 0, 1, d.volume),
    charWpm,
    effWpm: Math.min(charWpm, Math.round(numIn(raw.effWpm, 3, 25, d.effWpm))),
    keyWpm: Math.round(numIn(raw.keyWpm, 5, 20, d.keyWpm)),
    keyMode: raw.keyMode === 'paddles' ? 'paddles' : 'straight',
    map: raw.map === 'card' ? 'card' : 'ring',
    vibrate: raw.vibrate === true,
    sounds: raw.sounds !== false,
    mnemonics: raw.mnemonics !== false,
    routeMnemonics: raw.routeMnemonics === true,
    voice: raw.voice === true,
  };
}

export function cleanProgress(raw: unknown): Progress {
  const out = emptyProgress();
  if (!isObj(raw)) return out;
  if (isObj(raw.lessons)) {
    for (const [id, v] of Object.entries(raw.lessons)) {
      if (!isObj(v)) continue;
      out.lessons[id] = {
        stars: Math.round(numIn(v.stars, 1, 3, 1)),
        acc: numIn(v.acc, 0, 1, 0),
        at: numIn(v.at, 0, Number.MAX_SAFE_INTEGER, 0),
      };
    }
  }
  if (isObj(raw.chars)) {
    for (const [ch, v] of Object.entries(raw.chars)) {
      if (!isObj(v)) continue;
      const n = Math.round(numIn(v.n, 0, 1e9, 0));
      const rxN = Math.round(numIn(v.rxN, 0, 1e9, 0));
      const txN = Math.round(numIn(v.txN, 0, 1e9, 0));
      out.chars[ch] = { rx: numIn(v.rx, 0, 1, 0), tx: numIn(v.tx, 0, 1, 0), n: Math.max(n, rxN + txN), rxN, txN };
    }
  }
  if (isObj(raw.confusions)) {
    for (const [pair, v] of Object.entries(raw.confusions)) {
      const count = Math.round(numIn(v, 0, 1e9, 0));
      if (count > 0 && pair.includes('>')) out.confusions[pair] = count;
    }
  }
  return out;
}

interface Stored {
  settings: Settings;
  progress: Progress;
  flags: Record<string, boolean>;
}

function storage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function load(): Stored {
  let raw: unknown = null;
  try {
    const text = storage()?.getItem(KEY) ?? storage()?.getItem('morepath.v1');
    if (text) raw = JSON.parse(text);
  } catch {
    raw = null;
  }
  const obj = isObj(raw) ? raw : {};
  const flags: Record<string, boolean> = {};
  if (isObj(obj.flags)) for (const [k, v] of Object.entries(obj.flags)) if (v === true) flags[k] = true;
  return { settings: cleanSettings(obj.settings), progress: cleanProgress(obj.progress), flags };
}

const initial = load();

export const settings = signal<Settings>(initial.settings);
export const progress = signal<Progress>(initial.progress);
/** Kleine Merker wie „Begrüßung gesehen“. */
export const flags = signal<Record<string, boolean>>(initial.flags);

function save(): void {
  try {
    storage()?.setItem(KEY, JSON.stringify({ v: 1, settings: settings.value, progress: progress.value, flags: flags.value }));
  } catch {
    // Speicher voll oder gesperrt (privater Modus): die App läuft ohne Speichern weiter.
  }
}

function applySideEffects(s: Settings): void {
  audio.setFreq(s.freq);
  audio.setVolume(s.volume);
  if (typeof document !== 'undefined') document.documentElement.lang = s.lang;
}

applySideEffects(settings.value);

export function setSetting<K extends keyof Settings>(key: K, value: Settings[K]): void {
  const next = { ...settings.value, [key]: value };
  // Das Gesamttempo kann nie schneller sein als die Zeichen selbst.
  if (key === 'charWpm' && typeof value === 'number') next.effWpm = Math.min(next.effWpm, value);
  const clean = cleanSettings(next);
  settings.value = clean;
  applySideEffects(clean);
  save();
}

export function hasFlag(name: string): boolean {
  return flags.value[name] === true;
}

export function setFlag(name: string, on = true): void {
  if (hasFlag(name) === on) return;
  const next = { ...flags.value };
  if (on) next[name] = true;
  else delete next[name];
  flags.value = next;
  save();
}

/** Gleitendes Mittel: neue Antworten zählen mit ALPHA, alte verblassen. */
export function ema(prev: number, ok: boolean): number {
  return prev + ALPHA * ((ok ? 1 : 0) - prev);
}

/**
 * Verbucht eine Antwort. Für Hörfehler wird mit `answered` vermerkt, womit das Zeichen verwechselt wurde.
 * Nur erste Versuche verbuchen, sonst schönt das Wiederholen die Statistik.
 */
export function recordAnswer(ch: string, dir: Dir, ok: boolean, answered?: string | null): void {
  const p = progress.value;
  const prev = p.chars[ch] ?? { rx: 0, tx: 0, n: 0, rxN: 0, txN: 0 };
  const stat: CharStat = { ...prev, n: prev.n + 1 };
  if (dir === 'rx') {
    stat.rx = ema(prev.rx, ok);
    stat.rxN = prev.rxN + 1;
  } else {
    stat.tx = ema(prev.tx, ok);
    stat.txN = prev.txN + 1;
  }
  let confusions = p.confusions;
  if (dir === 'rx' && !ok && answered && answered !== ch) {
    const pair = `${ch}>${answered}`;
    confusions = { ...confusions, [pair]: (confusions[pair] ?? 0) + 1 };
  }
  progress.value = { ...p, chars: { ...p.chars, [ch]: stat }, confusions };
  save();
}

/** Sicherheit bei einem Zeichen, 0–1. Gemittelt über die Richtungen (Hören, Senden), die schon geübt wurden. */
export function mastery(ch: string): number {
  const s = progress.value.chars[ch];
  if (!s) return 0;
  if (s.rxN > 0 && s.txN > 0) return (s.rx + s.tx) / 2;
  if (s.rxN > 0) return s.rx;
  if (s.txN > 0) return s.tx;
  return 0;
}

export function starsFor(acc: number): number {
  return acc >= 0.9 ? 3 : acc >= 0.7 ? 2 : 1;
}

/** Schließt eine Lektion ab und gibt die Sterne dieses Durchgangs zurück. Gespeichert bleibt das beste Ergebnis. */
export function completeLesson(id: string, firstTryAccuracy: number): number {
  const acc = Math.min(1, Math.max(0, Number.isFinite(firstTryAccuracy) ? firstTryAccuracy : 0));
  const stars = starsFor(acc);
  const p = progress.value;
  const prev = p.lessons[id];
  const best: LessonResult = { stars: Math.max(stars, prev?.stars ?? 0), acc: Math.max(acc, prev?.acc ?? 0), at: Date.now() };
  progress.value = { ...p, lessons: { ...p.lessons, [id]: best } };
  save();
  return stars;
}

export function resetProgress(): void {
  progress.value = emptyProgress();
  save();
}

/** Zeichen aller abgeschlossenen Lektionen, in Kursreihenfolge. */
export function learnedChars(lang: Lang): string[] {
  const done = progress.value.lessons;
  const out: string[] = [];
  for (const l of LESSONS) {
    if (l.only && l.only !== lang) continue;
    if (done[l.id]) out.push(...l.chars);
  }
  return out;
}

export interface Confusion {
  /** Die beiden verwechselten Zeichen; a ist das häufiger gespielte */
  a: string;
  b: string;
  count: number;
}

/** Häufigste Verwechslungen; A>N und N>A zählen als ein Paar. */
export function topConfusions(n: number): Confusion[] {
  const merged = new Map<string, Confusion & { ab: number }>();
  for (const [pair, count] of Object.entries(progress.value.confusions)) {
    const [played, answered] = pair.split('>');
    if (!played || !answered) continue;
    const [x, y] = [played, answered].sort();
    const key = `${x}>${y}`;
    const cur = merged.get(key) ?? { a: x, b: y, count: 0, ab: 0 };
    cur.count += count;
    cur.ab += played === x ? count : -count;
    merged.set(key, cur);
  }
  return [...merged.values()]
    .map((c) => (c.ab >= 0 ? { a: c.a, b: c.b, count: c.count } : { a: c.b, b: c.a, count: c.count }))
    .sort((p, q) => q.count - p.count || p.a.localeCompare(q.a))
    .slice(0, Math.max(0, n));
}

/** Die n unsichersten Zeichen aus dem Vorrat, schwächstes zuerst. */
export function weakest(pool: string[], n: number): string[] {
  return pool
    .map((ch, i) => ({ ch, i, m: mastery(ch) }))
    .sort((a, b) => a.m - b.m || a.i - b.i)
    .slice(0, Math.max(0, n))
    .map((x) => x.ch);
}

/** Zieht ein Zeichen; unsichere Zeichen kommen bis zu (1 + boost)-mal so oft dran wie sichere. */
export function pickWeighted(pool: string[], rng: Rng, boost = 3): string {
  if (!pool.length) throw new Error('pickWeighted: leerer Vorrat');
  const weights = pool.map((ch) => 1 + boost * (1 - mastery(ch)));
  const total = weights.reduce((s, w) => s + w, 0);
  let r = rng() * total;
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r < 0) return pool[i];
  }
  return pool[pool.length - 1];
}
