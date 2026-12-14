import { beforeEach, describe, expect, it } from 'vitest';
import {
  ALPHA, cleanProgress, cleanSettings, completeLesson, defaultSettings, ema, hasFlag, learnedChars, mastery, pickWeighted,
  progress, recordAnswer, resetProgress, setFlag, setSetting, settings, starsFor, topConfusions, weakest,
} from '../src/core/store';
import { strings, num } from '../src/i18n';

beforeEach(() => {
  resetProgress();
  settings.value = defaultSettings();
});

describe('Lernstand', () => {
  it('führt ein gleitendes Mittel mit Alpha 0,3', () => {
    expect(ALPHA).toBe(0.3);
    expect(ema(0, true)).toBeCloseTo(0.3, 10);
    expect(ema(0.3, true)).toBeCloseTo(0.51, 10);
    expect(ema(1, false)).toBeCloseTo(0.7, 10);
    recordAnswer('A', 'rx', true);
    recordAnswer('A', 'rx', true);
    recordAnswer('A', 'rx', false);
    const a = progress.value.chars.A;
    expect(a.rx).toBeCloseTo(0.51 * 0.7, 10);
    expect(a.tx).toBe(0);
    expect(a).toMatchObject({ n: 3, rxN: 3, txN: 0 });
  });

  it('mittelt die Sicherheit über die geübten Richtungen', () => {
    expect(mastery('Q')).toBe(0);
    recordAnswer('A', 'rx', true);
    expect(mastery('A')).toBeCloseTo(0.3, 10);
    recordAnswer('A', 'tx', false);
    expect(mastery('A')).toBeCloseTo(0.15, 10);
    for (let i = 0; i < 30; i++) {
      recordAnswer('A', 'rx', true);
      recordAnswer('A', 'tx', true);
    }
    expect(mastery('A')).toBeGreaterThan(0.99);
    expect(mastery('A')).toBeLessThanOrEqual(1);
  });

  it('zählt Verwechslungen nur bei falschen Hörantworten', () => {
    recordAnswer('A', 'rx', false, 'N');
    recordAnswer('A', 'rx', false, 'N');
    recordAnswer('N', 'rx', false, 'A');
    recordAnswer('S', 'rx', false, 'H');
    recordAnswer('S', 'rx', true, 'S');
    recordAnswer('U', 'tx', false, 'V');
    recordAnswer('K', 'rx', false);
    expect(progress.value.confusions).toEqual({ 'A>N': 2, 'N>A': 1, 'S>H': 1 });
    expect(topConfusions(5)).toEqual([{ a: 'A', b: 'N', count: 3 }, { a: 'S', b: 'H', count: 1 }]);
    expect(topConfusions(1)).toHaveLength(1);
    recordAnswer('N', 'rx', false, 'A');
    recordAnswer('N', 'rx', false, 'A');
    expect(topConfusions(1)).toEqual([{ a: 'N', b: 'A', count: 5 }]);
  });

  it('vergibt Sterne und behält das beste Ergebnis', () => {
    expect([1, 0.9, 0.89, 0.7, 0.69, 0].map(starsFor)).toEqual([3, 3, 2, 2, 1, 1]);
    expect(completeLesson('et', 0.75)).toBe(2);
    expect(completeLesson('et', 0.5)).toBe(1);
    expect(progress.value.lessons.et).toMatchObject({ stars: 2, acc: 0.75 });
    expect(completeLesson('et', 0.95)).toBe(3);
    expect(progress.value.lessons.et.stars).toBe(3);
    expect(completeLesson('an', NaN)).toBe(1);
  });

  it('nennt die Zeichen abgeschlossener Lektionen je Sprache', () => {
    expect(learnedChars('de')).toEqual([]);
    completeLesson('an', 1);
    completeLesson('et', 1);
    completeLesson('uml', 1);
    expect(learnedChars('de')).toEqual(['E', 'T', 'A', 'N', 'Ä', 'Ö', 'Ü', 'CH']);
    expect(learnedChars('en')).toEqual(['E', 'T', 'A', 'N']);
    resetProgress();
    expect(learnedChars('de')).toEqual([]);
    expect(progress.value).toEqual({ lessons: {}, chars: {}, confusions: {} });
  });

  it('findet die schwächsten Zeichen und gewichtet die Auswahl', () => {
    for (let i = 0; i < 10; i++) recordAnswer('E', 'rx', true);
    recordAnswer('T', 'rx', true);
    expect(weakest(['E', 'T', 'A'], 2)).toEqual(['A', 'T']);
    expect(weakest(['E', 'T', 'A'], 9)).toEqual(['A', 'T', 'E']);
    const seq = [0, 0.999999, 0.5];
    let i = 0;
    const rng = () => seq[i++ % seq.length];
    expect(pickWeighted(['E', 'T', 'A'], rng)).toBe('E');
    expect(pickWeighted(['E', 'T', 'A'], rng)).toBe('A');
    expect(pickWeighted(['E', 'T', 'A'], rng)).toBe('T');
    expect(() => pickWeighted([], rng)).toThrow();
  });
});

describe('Einstellungen', () => {
  it('haben sinnvolle Vorgaben', () => {
    expect(defaultSettings()).toMatchObject({
      freq: 620, volume: 0.8, charWpm: 15, effWpm: 7, keyWpm: 8, keyMode: 'straight', vibrate: false, mnemonics: true, routeMnemonics: false, voice: false, sounds: true, map: 'ring',
    });
    expect(['de', 'en']).toContain(defaultSettings().lang);
  });

  it('halten das Gesamttempo unter dem Zeichentempo', () => {
    setSetting('effWpm', 40);
    expect(settings.value.effWpm).toBe(15);
    setSetting('charWpm', 10);
    expect(settings.value).toMatchObject({ charWpm: 10, effWpm: 10 });
    setSetting('charWpm', 99);
    expect(settings.value).toMatchObject({ charWpm: 25, effWpm: 10 });
    setSetting('effWpm', 1);
    expect(settings.value.effWpm).toBe(3);
  });

  it('begrenzen Werte und verkraften kaputte Daten', () => {
    setSetting('freq', 5000);
    expect(settings.value.freq).toBe(900);
    setSetting('volume', -1);
    expect(settings.value.volume).toBe(0);
    setSetting('keyWpm', 2);
    expect(settings.value.keyWpm).toBe(5);
    expect(cleanSettings('quatsch')).toEqual(defaultSettings());
    expect(cleanSettings({ lang: 'fr', freq: 'laut', keyMode: 7, charWpm: null })).toEqual(defaultSettings());
    expect(cleanSettings({ lang: 'de', keyMode: 'paddles', mnemonics: false, vibrate: true })).toMatchObject({
      lang: 'de', keyMode: 'paddles', mnemonics: false, vibrate: true,
    });
    expect(cleanProgress(null)).toEqual({ lessons: {}, chars: {}, confusions: {} });
    expect(cleanProgress({ lessons: { et: { stars: 9, acc: 2 }, x: 3 }, chars: { A: { rx: 5, tx: 'x', n: 2 }, B: [] }, confusions: { 'A>N': 2, bad: 1, 'S>H': -4 } })).toEqual({
      lessons: { et: { stars: 3, acc: 1, at: 0 } },
      chars: { A: { rx: 1, tx: 0, n: 2, rxN: 0, txN: 0 } },
      confusions: { 'A>N': 2 },
    });
  });

  it('merkt sich Merker', () => {
    expect(hasFlag('test')).toBe(false);
    setFlag('test');
    expect(hasFlag('test')).toBe(true);
    setFlag('test', false);
    expect(hasFlag('test')).toBe(false);
  });
});

describe('Texte', () => {
  const tr = strings({ start: ['Kurs starten', 'Start course'], n: ['{n} von {m} Zeichen', '{n} of {m} characters'] });

  it('folgen der Sprache und füllen Platzhalter', () => {
    setSetting('lang', 'de');
    expect(tr('start')).toBe('Kurs starten');
    expect(tr('n', { n: 3, m: 5 })).toBe('3 von 5 Zeichen');
    expect(num(1.62, 1)).toBe('1,6');
    setSetting('lang', 'en');
    expect(tr('start')).toBe('Start course');
    expect(tr('n', { n: 3 })).toBe('3 of {m} characters');
    expect(num(1.62, 1)).toBe('1.6');
  });
});
