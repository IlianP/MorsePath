/** Anbindung an die Spracherkennung und Sprachausgabe des Browsers sowie das Wachhalten des Bildschirms. */

import type { Lang } from './morse';

interface RecEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }>;
}
interface Rec {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  processLocally?: boolean;
  phrases?: unknown[];
  onresult: ((e: RecEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  onaudiostart?: (() => void) | null;
  onspeechstart?: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecCtor = new () => Rec;

function recCtor(): RecCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function recognitionSupported(): boolean {
  return typeof window !== 'undefined' && recCtor() !== null;
}

export function speechOutputSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

export interface Heard {
  /** Hörvarianten, wahrscheinlichste zuerst; leer, wenn nichts zu verstehen war */
  alts: string[];
  /** Fehlercode des Browsers („not-allowed“, „network“ …), sonst leer. Stille ist kein Fehler. */
  error?: string;
  /** true: Erkennung lief auf dem Gerät, false: über den Dienst des Browsers */
  local?: boolean;
  /** Millisekunden vom Start bis das Mikrofon wirklich offen war */
  micMs?: number;
  /** Der Browser hat Sprache bemerkt (auch wenn kein Text daraus wurde) */
  speech?: boolean;
  /** Der Text ist nur ein Zwischenstand: Die Erkennung endete, bevor sie ihn bestätigt hat */
  interim?: boolean;
  /** Wie oft neu gestartet wurde, weil der Browser das Zuhören von sich aus beendet hat */
  restarts?: number;
  /** Gesamtdauer des Zuhörens in Millisekunden */
  ms?: number;
}

export interface ListenOptions {
  /** So lange wird auf den Beginn einer Antwort gewartet, gezählt ab offenem Mikrofon */
  waitMs?: number;
  /** So lange darf eine begonnene Antwort dauern */
  speakMs?: number;
  hints?: [string, number][];
  /** Das Mikrofon ist offen: erst jetzt lohnt es sich zu sprechen */
  onReady?: () => void;
  onSpeech?: () => void;
}

export interface Listening {
  promise: Promise<Heard>;
  cancel: () => void;
}

const BCP47: Record<Lang, string> = { de: 'de-DE', en: 'en-US' };

interface RecStatic {
  available?: (o: { langs: string[]; processLocally: boolean }) => Promise<string>;
  install?: (o: { langs: string[]; processLocally: boolean }) => Promise<unknown>;
}

/** Sprachen, für die die Erkennung auf dem Gerät nicht funktioniert hat (dann nur noch online). */
const localOff = new Set<Lang>();

/**
 * Erkennung direkt auf dem Gerät (schneller, ohne Internet), wenn das Sprachpaket da ist. Fehlt es, wird es
 * im Hintergrund geladen und diesmal online erkannt; das Mikrofon wartet nie darauf.
 * Hilfswörter („Anton“, „nochmal“) gibt es nur mit lokaler Erkennung: die Online-Erkennung weist sie ab.
 */
async function prepareLocal(Ctor: RecCtor, rec: Rec, lang: Lang, hints: [string, number][]): Promise<boolean> {
  if (localOff.has(lang)) return false;
  try {
    const S = Ctor as unknown as RecStatic;
    if (typeof S.available !== 'function' || !('processLocally' in rec)) return false;
    const opt = { langs: [BCP47[lang]], processLocally: true };
    const state = await S.available(opt);
    if ((state === 'downloadable' || state === 'downloading') && typeof S.install === 'function') {
      void Promise.resolve(S.install(opt)).catch(() => undefined);
    }
    if (state !== 'available') return false;
    rec.processLocally = true;
    const Phrase = (window as unknown as { SpeechRecognitionPhrase?: new (p: string, b: number) => unknown }).SpeechRecognitionPhrase;
    if (Phrase && 'phrases' in rec && hints.length) rec.phrases = hints.map(([p, b]) => new Phrase(p, b));
    return true;
  } catch {
    return false;
  }
}

/**
 * Hört zu, bis eine Antwort da ist. Gewartet wird ab dem Moment, in dem das Mikrofon wirklich offen ist
 * (über Bluetooth dauert das spürbar). Wer schon spricht, wird nicht abgeschnitten. Beendet der Browser das
 * Zuhören vorzeitig wegen Stille, startet es neu, bis die Wartezeit um ist.
 */
export function listen(lang: Lang, opts: ListenOptions = {}): Listening {
  const { waitMs = 10000, speakMs = 8000, hints = [] } = opts;
  let cancelled = false;
  let current: Rec | null = null;
  let announced = false;
  type Attempt = Heard & { localFailed?: boolean; listened: number };

  const attempt = (tryLocal: boolean, budget: number) =>
    new Promise<Attempt>((resolve) => {
      const Ctor = recCtor();
      if (!Ctor) {
        resolve({ alts: [], error: 'unsupported', listened: 0 });
        return;
      }
      let alts: string[] = [];
      let interim = '';
      let error: string | undefined;
      let usedLocal = false;
      let done = false;
      let timer = 0;
      let readyTimer = 0;
      let readyAt = 0;
      let micMs: number | undefined;
      let speech = false;
      const t0 = performance.now();
      const finish = () => {
        if (done) return;
        done = true;
        window.clearTimeout(timer);
        window.clearTimeout(readyTimer);
        const listened = readyAt ? performance.now() - readyAt : 0;
        if (cancelled) return resolve({ alts: [], listened });
        // Fehler der lokalen Erkennung, bevor etwas gehört wurde: einmal online wiederholen.
        const localFailed =
          usedLocal && !alts.length && (error === 'language-not-supported' || error === 'service-not-allowed' || error === 'phrases-not-supported');
        if (localFailed) localOff.add(lang);
        const onlyInterim = !alts.length && !!interim;
        resolve({
          alts: onlyInterim ? [interim] : alts,
          error: localFailed ? undefined : error,
          localFailed,
          local: usedLocal,
          micMs,
          speech: speech || alts.length > 0 || onlyInterim,
          interim: onlyInterim,
          listened,
        });
      };
      void (async () => {
        try {
          const rec = new Ctor();
          current = rec;
          rec.lang = BCP47[lang];
          rec.continuous = false;
          // Zwischenstände dienen nur als Rückfall, falls die Erkennung endet, bevor sie den Text bestätigt.
          rec.interimResults = true;
          rec.maxAlternatives = 4;
          if (tryLocal) usedLocal = await prepareLocal(Ctor, rec, lang, hints);
          if (cancelled) return finish();
          const stop = () => {
            try {
              rec.stop();
            } catch {
              finish();
            }
            // Manche Browser melden das Ende nach stop() nicht; dann endet das Zuhören hier.
            timer = window.setTimeout(finish, 1500);
          };
          const ready = () => {
            if (readyAt || done) return;
            readyAt = performance.now();
            micMs = Math.round(readyAt - t0);
            window.clearTimeout(readyTimer);
            if (!announced) {
              announced = true;
              opts.onReady?.();
            }
            timer = window.setTimeout(stop, budget);
          };
          const speaking = () => {
            if (speech || done) return;
            ready();
            speech = true;
            opts.onSpeech?.();
            window.clearTimeout(timer);
            timer = window.setTimeout(stop, speakMs);
          };
          rec.onaudiostart = ready;
          rec.onspeechstart = speaking;
          rec.onresult = (e) => {
            speaking();
            const last = e.results[e.results.length - 1];
            if (!last) return;
            const got = Array.from({ length: last.length }, (_, i) => (last[i]?.transcript ?? '').trim()).filter(Boolean);
            if (last.isFinal === false) interim = got[0] ?? interim;
            else alts = got;
          };
          rec.onerror = (e) => {
            if (e.error !== 'no-speech' && e.error !== 'aborted') error = e.error;
          };
          rec.onend = finish;
          rec.start();
          // Meldet der Browser das offene Mikrofon nicht, gilt es nach kurzer Zeit als offen.
          readyTimer = window.setTimeout(ready, 1500);
        } catch {
          error = 'start-failed';
          finish();
        }
      })();
    });

  const promise = (async (): Promise<Heard> => {
    const t0 = performance.now();
    let left = waitMs;
    let restarts = 0;
    let micMs: number | undefined;
    let r = await attempt(true, left);
    if (r.localFailed && !cancelled) r = await attempt(false, left);
    micMs = r.micMs;
    // Der Browser hat wegen Stille von sich aus aufgehört, die Wartezeit ist aber noch nicht um: weiter zuhören.
    while (!cancelled && !r.alts.length && !r.error && !r.speech && restarts < 3) {
      left -= Math.max(r.listened, 300);
      if (left < 2000) break;
      restarts++;
      r = await attempt(true, left);
      if (r.localFailed && !cancelled) r = await attempt(false, left);
    }
    return { alts: r.alts, error: r.error, local: r.local, micMs, speech: r.speech, interim: r.interim, restarts, ms: Math.round(performance.now() - t0) };
  })();

  return {
    promise,
    cancel: () => {
      cancelled = true;
      try {
        current?.abort();
      } catch {
        /* schon beendet */
      }
    },
  };
}

export interface Speaking {
  promise: Promise<void>;
  cancel: () => void;
}

/** Liest einen Text vor. Endet auch, wenn der Browser das Ende nicht meldet. */
export function speak(text: string, lang: Lang): Speaking {
  let cancelled = false;
  let finishNow: () => void = () => undefined;
  const promise = new Promise<void>((resolve) => {
    if (!speechOutputSupported()) {
      resolve();
      return;
    }
    let done = false;
    let timer = 0;
    finishNow = () => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      resolve();
    };
    try {
      const synth = window.speechSynthesis;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = BCP47[lang];
      u.rate = 0.95;
      u.onend = finishNow;
      u.onerror = finishNow;
      // Chrome meldet das Ende bei manchen Stimmen nicht: Zeitgrenze nach Länge des Textes.
      timer = window.setTimeout(finishNow, 2500 + text.length * 110);
      if (!cancelled) synth.speak(u);
      else finishNow();
    } catch {
      finishNow();
    }
  });
  return {
    promise,
    cancel: () => {
      cancelled = true;
      try {
        if (speechOutputSupported()) window.speechSynthesis.cancel();
      } catch {
        /* nichts zu stoppen */
      }
      finishNow();
    },
  };
}

interface Sentinel {
  release(): Promise<void>;
  addEventListener(type: 'release', cb: () => void): void;
}

/** Hält den Bildschirm an, solange die Übung läuft (sonst bricht die Spracherkennung bei Sperrung ab). */
export function keepAwake(): () => void {
  let sentinel: Sentinel | null = null;
  let stopped = false;
  const nav = navigator as unknown as { wakeLock?: { request(type: 'screen'): Promise<Sentinel> } };
  const request = async () => {
    if (stopped || !nav.wakeLock) return;
    try {
      sentinel = await nav.wakeLock.request('screen');
    } catch {
      sentinel = null;
    }
  };
  // Die Sperre endet, wenn die Seite verdeckt wird; beim Zurückkommen neu anfordern.
  const onVisible = () => {
    if (document.visibilityState === 'visible') void request();
  };
  document.addEventListener('visibilitychange', onVisible);
  void request();
  return () => {
    stopped = true;
    document.removeEventListener('visibilitychange', onVisible);
    void sentinel?.release().catch(() => undefined);
  };
}
