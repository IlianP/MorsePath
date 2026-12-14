import { describe, expect, it } from 'vitest';
import { CODE, DIGITS, LETTERS, TREE_CODES, UMLAUTS, decode, didah, prefixes, tokenize } from '../src/core/morse';
import { CENTER, RING_R, edgePath, nodePos } from '../src/core/layout';
import { MNEMONICS, ROUTE_DE, mnemonic } from '../src/core/mnemonics';
import { buildTimeline, classify, keyTiming, pace, rhythm, unit, type Mark } from '../src/core/timing';

describe('Morse-Tabelle', () => {
  it('hat eindeutige, gültige Codes', () => {
    const codes = Object.values(CODE);
    expect(new Set(codes).size).toBe(codes.length);
    for (const c of codes) expect(c).toMatch(/^[.-]{1,6}$/);
    expect(Object.keys(LETTERS)).toHaveLength(26);
    expect(Object.keys(DIGITS)).toHaveLength(10);
  });

  it('kennt die bekannten Codes', () => {
    expect(CODE.S + CODE.O + CODE.S).toBe('...---...');
    expect(CODE.P).toBe('.--.');
    expect(CODE.Q).toBe('--.-');
    expect(CODE['5']).toBe('.....');
    expect(CODE['0']).toBe('-----');
    expect(CODE['?']).toBe('..--..');
  });

  it('folgt bei Ziffern dem Zählmuster', () => {
    for (let d = 1; d <= 5; d++) expect(DIGITS[String(d)]).toBe('.'.repeat(d) + '-'.repeat(5 - d));
    for (let d = 6; d <= 9; d++) expect(DIGITS[String(d)]).toBe('-'.repeat(d - 5) + '.'.repeat(10 - d));
  });

  it('belegt jeden Baumknoten bis Tiefe 3 mit einem Buchstaben', () => {
    const byCode = new Map(Object.entries(LETTERS).map(([ch, c]) => [c, ch]));
    for (const code of TREE_CODES.filter((c) => c.length <= 3)) expect(byCode.has(code), code).toBe(true);
  });

  it('füllt Ring 4 mit Buchstaben und deutschen Zusatzzeichen vollständig', () => {
    expect(TREE_CODES).toHaveLength(30);
    const all = new Set([...Object.values(LETTERS), ...Object.values(UMLAUTS)]);
    for (const code of TREE_CODES) expect(all.has(code), code).toBe(true);
    expect(all.size).toBe(30);
  });

  it('dekodiert sprachabhängig', () => {
    expect(decode('.-', 'en')).toBe('A');
    expect(decode('----', 'de')).toBe('CH');
    expect(decode('----', 'en')).toBeNull();
    expect(decode('.-.-', 'en')).toBeNull();
    expect(decode('......', 'de')).toBeNull();
    for (const [ch, code] of Object.entries(CODE)) expect(decode(code, 'de')).toBe(ch);
  });

  it('bildet Wegstationen und Sprechweise', () => {
    expect(prefixes('.--.')).toEqual(['.', '.-', '.--', '.--.']);
    expect(didah('.--.')).toBe('di-dah-dah-dit');
    expect(didah('-')).toBe('dah');
    expect(didah('.')).toBe('dit');
  });
});

describe('tokenize', () => {
  it('zerlegt Text und fasst Leerraum zusammen', () => {
    const t = tokenize('  so  s ', 'en');
    expect(t.map((x) => x.ch)).toEqual(['S', 'O', ' ', 'S']);
    expect(t[2].space).toBe(true);
    expect(t[0].code).toBe('...');
  });

  it('schreibt ß als SS und Umlaute im Englischen um', () => {
    expect(tokenize('Maß', 'de').map((x) => x.ch).join('')).toBe('MASS');
    expect(tokenize('Tür', 'de').map((x) => x.code)).toEqual(['-', '..--', '.-.']);
    expect(tokenize('Tür', 'en').map((x) => x.ch).join('')).toBe('TUER');
  });

  it('markiert Unbekanntes mit code null', () => {
    const t = tokenize('A#1.', 'en');
    expect(t.map((x) => x.code)).toEqual(['.-', null, '.----', '.-.-.-']);
  });
});

describe('Ring-Layout', () => {
  const pts = TREE_CODES.map((code) => ({ code, ...nodePos(code) }));

  it('hat 30 verschiedene Positionen mit genug Abstand', () => {
    expect(pts).toHaveLength(30);
    let min = Infinity;
    for (let i = 0; i < pts.length; i++)
      for (let j = i + 1; j < pts.length; j++) min = Math.min(min, Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y));
    expect(min).toBeGreaterThanOrEqual(30);
    for (const p of pts) expect(Math.hypot(p.x - CENTER, p.y - CENTER)).toBeGreaterThanOrEqual(30);
  });

  it('legt den Ring nach der Zeichenzahl fest und bleibt im Bild', () => {
    for (const p of pts) {
      expect(Math.hypot(p.x - CENTER, p.y - CENTER)).toBeCloseTo(RING_R[p.code.length], 6);
      expect(p.x).toBeGreaterThan(0);
      expect(p.x).toBeLessThan(360);
    }
  });

  it('Punkt links, Strich rechts, dann Punkt oben und Strich unten', () => {
    const at = (ch: string) => nodePos(CODE[ch]);
    expect(at('E').x).toBeLessThan(CENTER);
    expect(at('T').x).toBeGreaterThan(CENTER);
    expect(at('E').y).toBeCloseTo(CENTER, 6);
    expect(at('I').y).toBeLessThan(at('A').y);
    expect(at('N').y).toBeLessThan(at('M').y);
    expect(at('H').y).toBeLessThan(CENTER);
    expect(at('H').x).toBeLessThan(CENTER);
    expect(at('CH').y).toBeGreaterThan(CENTER);
    expect(at('CH').x).toBeGreaterThan(CENTER);
    for (const code of TREE_CODES) expect(Math.sign(nodePos(code).x - CENTER)).toBe(code[0] === '.' ? -1 : 1);
  });

  it('setzt Spiegelbilder genau gegenüber', () => {
    for (const code of TREE_CODES) {
      const inv = code.replace(/[.-]/g, (s) => (s === '.' ? '-' : '.'));
      const a = nodePos(code);
      const b = nodePos(inv);
      expect(a.x + b.x).toBeCloseTo(2 * CENTER, 6);
      expect(a.y + b.y).toBeCloseTo(2 * CENTER, 6);
    }
  });

  it('zeichnet Leitungen vom Elternknoten zum Knoten', () => {
    for (const code of TREE_CODES) {
      const d = edgePath(code);
      const parent = nodePos(code.slice(0, -1));
      const child = nodePos(code);
      expect(d.startsWith(`M${parent.x.toFixed(2)} ${parent.y.toFixed(2)}`)).toBe(true);
      expect(d.endsWith(`${child.x.toFixed(2)} ${child.y.toFixed(2)}`)).toBe(true);
      expect(d).not.toContain('NaN');
    }
  });
});

describe('Merkwörter', () => {
  it('haben je Zeichen des Codes eine Silbe', () => {
    for (const lang of ['de', 'en'] as const)
      for (const [ch, word] of Object.entries(MNEMONICS[lang])) {
        expect(CODE[ch], `${lang} ${ch}`).toBeDefined();
        expect(word.split('-'), `${lang} ${ch}`).toHaveLength(CODE[ch].length);
        expect(mnemonic(ch, lang)).toEqual(word.split('-'));
      }
  });

  it('Deutsch: Silbe mit O oder Ö ist ein Strich', () => {
    for (const [ch, word] of Object.entries(MNEMONICS.de)) {
      const code = word.split('-').map((s) => (/[oö]/i.test(s) ? '-' : '.')).join('');
      expect(code, `${ch} ${word}`).toBe(CODE[ch]);
    }
  });

  it('Englisch: groß geschriebene Silbe ist ein Strich', () => {
    for (const [ch, word] of Object.entries(MNEMONICS.en)) {
      const code = word
        .split('-')
        .map((s) => {
          const upper = s === s.toUpperCase();
          const lower = s === s.toLowerCase();
          expect(upper || lower, `${ch} ${s}: gemischte Schreibweise`).toBe(true);
          return upper ? '-' : '.';
        })
        .join('');
      expect(code, `${ch} ${word}`).toBe(CODE[ch]);
    }
  });

  it('decken alle Buchstaben ab', () => {
    for (const ch of Object.keys(LETTERS)) {
      expect(MNEMONICS.de[ch], ch).toBeTruthy();
      expect(MNEMONICS.en[ch], ch).toBeTruthy();
    }
    for (const ch of Object.keys(UMLAUTS)) expect(MNEMONICS.de[ch], ch).toBeTruthy();
    expect(mnemonic('1', 'de')).toBeNull();
    expect(mnemonic('Ä', 'en')).toBeNull();
  });

  it('beginnen mit ihrem Buchstaben', () => {
    for (const [ch, word] of Object.entries(MNEMONICS.de)) expect(word.toUpperCase().startsWith(ch), word).toBe(true);
  });
});

describe('Zeitmaß', () => {
  const paris = tokenize('PARIS', 'en');

  it('PARIS dauert bei 20 WpM samt Wortpause 3 Sekunden', () => {
    const p = pace(20, 20);
    expect(unit(20)).toBeCloseTo(0.06, 10);
    const tl = buildTimeline(paris, p);
    expect(tl.total / p.u).toBeCloseTo(43, 6);
    expect(tl.total + p.wordGap).toBeCloseTo(60 / 20, 6);
  });

  it('Farnsworth: Gesamtdauer entspricht dem effektiven Tempo', () => {
    for (const [c, e] of [[15, 7], [20, 5], [18, 12], [25, 3]]) {
      const p = pace(c, e);
      expect(p.u).toBeCloseTo(1.2 / c, 10);
      expect(p.letterGap).toBeGreaterThan(3 * p.u);
      expect(p.wordGap / p.letterGap).toBeCloseTo(7 / 3, 6);
      expect(buildTimeline(paris, p).total + p.wordGap).toBeCloseTo(60 / e, 6);
    }
  });

  it('streckt nichts, wenn das Gesamttempo nicht langsamer ist', () => {
    expect(pace(15, 15)).toEqual({ u: 0.08, letterGap: 3 * 0.08, wordGap: 7 * 0.08 });
    expect(pace(15, 20).letterGap).toBeCloseTo(0.24, 10);
  });

  it('baut Töne und Zeichenspannen lückenlos auf', () => {
    const p = pace(20, 20);
    const tl = buildTimeline(tokenize('E T', 'en'), p);
    expect(tl.tones).toHaveLength(2);
    expect(tl.tones[1].start).toBeCloseTo(p.u + p.wordGap, 10);
    expect(tl.chars.map((c) => c.token)).toEqual([0, 2]);
    const a = buildTimeline(tokenize('A', 'en'), p);
    expect(a.tones.map((t) => [t.sym, +(t.start / p.u).toFixed(3), +(t.dur / p.u).toFixed(3)])).toEqual([['.', 0, 1], ['-', 2, 3]]);
    expect(a.total).toBeCloseTo(5 * p.u, 10);
  });

  it('überspringt unbekannte Zeichen', () => {
    const tl = buildTimeline(tokenize('E#E', 'en'), pace(20, 20));
    expect(tl.chars.map((c) => c.token)).toEqual([0, 2]);
  });

  it('bewertet das Tasten im selben Tempo, in dem abgespielt wird', () => {
    // Standard: Abspielen mit 15 WpM, Bedenkzeit 8 WpM
    const k = keyTiming(15, 8);
    const played = pace(15, 7);
    expect(k.u).toBeCloseTo(played.u, 10);
    expect(classify(3 * played.u, k.ditMax)).toBe('-'); // gehörter Strich (0,24 s) zählt als Strich
    expect(classify(0.28, k.ditMax)).toBe('-');
    expect(classify(played.u, k.ditMax)).toBe('.');
    expect(k.letterGap).toBeCloseTo(0.6, 10); // Bedenkzeit bleibt großzügig
  });

  it('ordnet Tastendrücke nach der Schwelle ein', () => {
    const k = keyTiming(8);
    expect(k.u).toBeCloseTo(0.15, 10);
    expect(k.ditMax).toBeCloseTo(2 * k.u, 10);
    expect(k.letterGap).toBeLessThan(k.wordGap);
    expect(classify(k.u, k.ditMax)).toBe('.');
    expect(classify(k.ditMax - 0.001, k.ditMax)).toBe('.');
    expect(classify(k.ditMax, k.ditMax)).toBe('-');
    expect(classify(3 * k.u, k.ditMax)).toBe('-');
  });

  it('bewertet den Rhythmus', () => {
    const m = (sym: '.' | '-', dur: number): Mark => ({ start: 0, dur, sym });
    expect(rhythm([m('.', 0.1), m('-', 0.3)])).toEqual({ ratio: expect.closeTo(3, 6), verdict: 'ok' });
    expect(rhythm([m('.', 0.1), m('-', 0.16)]).verdict).toBe('dahShort');
    expect(rhythm([m('.', 0.1), m('-', 0.7)]).verdict).toBe('dahLong');
    expect(rhythm([m('.', 0.1), m('.', 0.1)])).toEqual({ ratio: null, verdict: 'none' });
    expect(rhythm([])).toEqual({ ratio: null, verdict: 'none' });
    expect(rhythm([m('.', 0.1), m('.', 0.2), m('-', 0.4), m('-', 0.5)]).ratio).toBeCloseTo(3, 6);
  });
});

import { adaptiveThreshold, classifyLetter, initialFist, learnFist } from '../src/core/timing';

describe('anpassende Tastenbewertung', () => {
  const u = unit(15); // 0,08 s
  const th = adaptiveThreshold(initialFist(u), u);

  it('liegt im Lehrbuchtempo zwischen Punkt und Strich', () => {
    expect(th).toBeGreaterThan(u);
    expect(th).toBeLessThan(3 * u);
  });

  it('erkennt kurz-kurz-lang am Verhältnis, auch wenn der lange Ton unter der Grenze bleibt', () => {
    expect(classifyLetter([0.05, 0.05, 0.11], th).join('')).toBe('..-');
  });

  it('zählt einen mittellangen Ton so, wie er allein gezählt hätte (kurz, lang, mittel)', () => {
    // Aus der Praxis: R gesendet, der dritte Ton lag mit 0,12 s unter der Grenze und wurde trotzdem Strich.
    expect(0.12).toBeLessThan(th);
    expect(classifyLetter([0.065, 0.21, 0.12], th).join('')).toBe('.-.');
    expect(classifyLetter([0.065, 0.21, 0.17], th).join('')).toBe('.--');
  });

  it('wertet gleich lange Töne nach der Grenze', () => {
    expect(classifyLetter([0.07, 0.08, 0.07], th).join('')).toBe('...');
    expect(classifyLetter([0.26, 0.25, 0.27], th).join('')).toBe('---');
  });

  it('wandert mit, wenn jemand langsamer tastet', () => {
    let f = initialFist(u);
    for (let i = 0; i < 8; i++) {
      f = learnFist(f, [{ start: 0, dur: 0.15, sym: '.' }, { start: 0, dur: 0.45, sym: '-' }], u);
    }
    const slow = adaptiveThreshold(f, u);
    expect(slow).toBeGreaterThan(0.22);
    // Ein langsamer Punkt (0,15 s) zählt jetzt als Punkt, obwohl er über der Lehrbuchgrenze liegt.
    expect(classifyLetter([0.15], slow)).toEqual(['.']);
    expect(classifyLetter([0.45], slow)).toEqual(['-']);
  });

  it('lässt sich von Ausreißern nicht aus der Bahn werfen', () => {
    let f = initialFist(u);
    for (let i = 0; i < 20; i++) f = learnFist(f, [{ start: 0, dur: 3, sym: '-' }], u);
    expect(adaptiveThreshold(f, u)).toBeLessThanOrEqual(4 * u + 1e-9);
  });
});

describe('Merkwörter von innen nach außen', () => {
  it('gibt es für jeden Buchstaben des deutschen Baums', () => {
    for (const ch of [...Object.keys(LETTERS), ...Object.keys(UMLAUTS)]) expect(ROUTE_DE[ch], ch).toBeTruthy();
  });
  it('jedes Wort beginnt mit dem nächsten Buchstaben auf dem Weg', () => {
    for (const [ch, phrase] of Object.entries(ROUTE_DE)) {
      const words = phrase.split('-');
      const route = prefixes(CODE[ch]).map((c) => decode(c, 'de')!);
      expect(words.length, phrase).toBe(route.length);
      words.forEach((w, i) => expect(w.toUpperCase().startsWith(route[i]), `${ch}: ${w} / ${route[i]}`).toBe(true));
    }
  });
  it('sind eindeutig und werden nur auf Wunsch und nur auf Deutsch benutzt', () => {
    expect(new Set(Object.values(ROUTE_DE)).size).toBe(Object.keys(ROUTE_DE).length);
    expect(mnemonic('D', 'de', true)).toEqual(['Tante', 'Nina', 'dirigiert']);
    expect(mnemonic('D', 'de')).toEqual(MNEMONICS.de.D.split('-'));
    expect(mnemonic('D', 'en', true)).toEqual(MNEMONICS.en.D.split('-'));
  });
});

import { DEEP_CODES } from '../src/core/morse';
import { CELL, cardLayout } from '../src/core/layout';

describe('rechteckige Karte', () => {
  const all = [...TREE_CODES, ...DEEP_CODES];
  const from = (l: ReturnType<typeof cardLayout>, code: string) => (code.length > 1 ? l.pos.get(code.slice(0, -1))! : { x: CENTER, y: 0 });
  it('kein Platz ist doppelt belegt, auch nicht mit Ziffern und Satzzeichen', () => {
    const l = cardLayout(all);
    const seen = new Set<string>();
    for (const code of all) {
      const p = l.pos.get(code);
      expect(p, code).toBeTruthy();
      const key = `${p!.x}/${p!.y}`;
      expect(seen.has(key), `${code} ${key}`).toBe(false);
      seen.add(key);
    }
  });
  it('Buchstaben bleiben an ihrem Platz, wenn Ziffern und Satzzeichen dazukommen', () => {
    const small = cardLayout(TREE_CODES);
    const mid = cardLayout(all.filter((c) => c.length <= 5));
    const big = cardLayout(all);
    for (const code of TREE_CODES) {
      expect(mid.pos.get(code), code).toEqual(small.pos.get(code));
      expect(big.pos.get(code), code).toEqual(small.pos.get(code));
    }
    for (const code of all.filter((c) => c.length === 5)) expect(big.pos.get(code), code).toEqual(mid.pos.get(code));
  });
  it('die Leitungen der Buchstaben laufen gerade', () => {
    const l = cardLayout(TREE_CODES);
    for (const code of TREE_CODES) {
      const p = l.pos.get(code)!;
      const q = from(l, code);
      expect(p.x === q.x || p.y === q.y, code).toBe(true);
    }
  });
  it('keine Leitung läuft über einen fremden Knoten', () => {
    const l = cardLayout(all);
    for (const code of all) {
      const p = l.pos.get(code)!;
      const q = from(l, code);
      const len = Math.hypot(p.x - q.x, p.y - q.y);
      for (const other of all) {
        if (other === code || other === code.slice(0, -1)) continue;
        const o = l.pos.get(other)!;
        // Abstand des fremden Knotens von der Strecke
        const t = Math.max(0, Math.min(1, ((o.x - q.x) * (p.x - q.x) + (o.y - q.y) * (p.y - q.y)) / (len * len)));
        const d = Math.hypot(o.x - (q.x + t * (p.x - q.x)), o.y - (q.y + t * (p.y - q.y)));
        expect(d, `${code} über ${other}`).toBeGreaterThanOrEqual(CELL / 2);
      }
    }
  });
  it('folgt dem Vorbild: E I S H nach rechts, T M O nach links, A unter E, N unter T', () => {
    const at = (ch: string) => cardLayout(TREE_CODES).pos.get(CODE[ch])!;
    expect(['E', 'I', 'S', 'H'].map((c) => at(c).x - CENTER)).toEqual([1, 2, 3, 4].map((n) => n * CELL));
    expect(['T', 'M', 'O'].map((c) => at(c).x - CENTER)).toEqual([-1, -2, -3].map((n) => n * CELL));
    expect(at('A').x).toBe(at('E').x);
    expect(at('A').y).toBeGreaterThan(at('E').y);
    expect(at('N').x).toBe(at('T').x);
    // Spiegelbilder liegen sich gegenüber.
    expect(at('A').y).toBe(at('N').y);
    expect(at('U').x - CENTER).toBe(CENTER - at('G').x);
  });
});
