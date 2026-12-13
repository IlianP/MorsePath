import { describe, expect, it } from 'vitest';
import { CODE } from '../src/core/morse';
import { SPELL, firstLetter, interpretChar, judgeChar, sentenceChar, interpretCommand, interpretWord, spoken, strictChar } from '../src/core/voice';

const ok = (alts: string[], target: string, lang: 'de' | 'en' = 'de') => interpretChar(alts, lang).accepted.has(target);

describe('Sprachauswertung: einzelne Zeichen', () => {
  it('jedes Buchstabierwort führt zu seinem Buchstaben', () => {
    for (const lang of ['de', 'en'] as const)
      for (const [ch, w] of Object.entries(SPELL[lang])) {
        expect(CODE[ch], `${lang} ${ch}`).toBeDefined();
        expect(interpretChar([w], lang).best, `${lang} ${w}`).toBe(ch);
      }
  });

  it('versteht Buchstabennamen und Einzelbuchstaben', () => {
    expect(strictChar('be', 'de')).toBe('B');
    expect(strictChar('B.', 'de')).toBe('B');
    expect(strictChar('Jot', 'de')).toBe('J');
    expect(strictChar('zet', 'de')).toBe('Z');
    expect(strictChar('c h', 'de')).toBe('CH');
    expect(strictChar('double u', 'en')).toBe('W');
    expect(strictChar('why', 'en')).toBe('Y');
    expect(strictChar('x-ray', 'en')).toBe('X');
  });

  it('ignoriert einleitende Füllwörter', () => {
    expect(strictChar('der Buchstabe B', 'de')).toBe('B');
    expect(strictChar('ich glaube Nordpol', 'de')).toBe('N');
    expect(strictChar('it is the letter k', 'en')).toBe('K');
  });

  it('nimmt bei irgendeinem Wort dessen Anfangsbuchstaben', () => {
    expect(ok(['Banane'], 'B')).toBe(true);
    expect(ok(['Banane'], 'N')).toBe(false);
    expect(firstLetter('Chor', 'de')).toBe('CH');
    expect(firstLetter('Charlie', 'en')).toBe('C');
    expect(firstLetter('Ärger', 'de')).toBe('Ä');
    expect(firstLetter('Ärger', 'en')).toBeNull();
  });

  it('nimmt Hörvarianten der Spracherkennung mit', () => {
    expect(ok(['de', 'be', 'pe'], 'B')).toBe(true);
    expect(ok(['de', 'be', 'pe'], 'D')).toBe(true);
    expect(ok(['de', 'be', 'pe'], 'T')).toBe(false);
  });

  it('versteht Ziffern und Satzzeichen', () => {
    expect(interpretChar(['5'], 'de').best).toBe('5');
    expect(interpretChar(['fünf'], 'de').best).toBe('5');
    expect(interpretChar(['null'], 'de').best).toBe('0');
    expect(interpretChar(['Punkt'], 'de').best).toBe('.');
    expect(interpretChar(['question mark'], 'en').best).toBe('?');
  });

  it('meldet nichts, wenn nichts verständlich war', () => {
    expect(interpretChar([], 'de').best).toBeNull();
    expect(interpretChar(['  '], 'de').best).toBeNull();
  });
});

describe('Sprachbefehle', () => {
  it('gelten nur als ganze Antwort', () => {
    expect(interpretCommand(['nochmal'], 'de')).toBe('repeat');
    expect(interpretCommand(['weiß nicht'], 'de')).toBe('skip');
    expect(interpretCommand(['Stopp'], 'de')).toBe('stop');
    expect(interpretCommand(['Nordpol'], 'de')).toBeNull();
    expect(interpretCommand(['again'], 'en')).toBe('repeat');
    expect(interpretCommand(["I don't know"], 'en')).toBe('skip');
  });

  it('verstehen Zusätze und „langsamer“', () => {
    expect(interpretCommand(['noch mal langsamer'], 'de')).toBe('slower');
    expect(interpretCommand(['langsamer'], 'de')).toBe('slower');
    expect(interpretCommand(['bitte langsamer'], 'de')).toBe('slower');
    expect(interpretCommand(['nochmal bitte'], 'de')).toBe('repeat');
    expect(interpretCommand(['noch mal hören'], 'de')).toBe('repeat');
    expect(interpretCommand(['again slower please'], 'en')).toBe('slower');
    // Ein Antwortwort bleibt eine Antwort.
    expect(interpretCommand(['langsam Ludwig'], 'de')).toBeNull();
    expect(interpretCommand(['das tat gut'], 'de')).toBeNull();
  });
});

describe('Wortaufgaben', () => {
  it('Wort sprechen oder buchstabieren', () => {
    expect(interpretWord(['Hallo'], 'HALLO', 'de').ok).toBe(true);
    expect(interpretWord(['h a l l o'], 'HALLO', 'de').ok).toBe(true);
    expect(interpretWord(['Hilfe'], 'HALLO', 'de').ok).toBe(false);
  });
  it('toleriert bei längeren Wörtern einen Verhörer', () => {
    expect(interpretWord(['Antennen'], 'ANTENNE', 'de').ok).toBe(true);
    expect(interpretWord(['Ton'], 'TOR', 'de').ok).toBe(false);
  });
  it('Ziffernfolgen', () => {
    expect(interpretWord(['eins eins zwei'], '112', 'de').ok).toBe(true);
    expect(interpretWord(['112'], '112', 'de').ok).toBe(true);
    expect(interpretWord(['one one three'], '112', 'en').ok).toBe(false);
  });
  it('gibt zurück, was gehört wurde', () => {
    expect(interpretWord(['Hilfe'], 'HALLO', 'de').heard).toBe('HILFE');
  });
});

describe('Vorlesen', () => {
  it('nennt Zeichen mit Buchstabierwort', () => {
    expect(spoken('N', 'de')).toBe('N wie Nordpol');
    expect(spoken('N', 'en')).toBe('N as in November');
    expect(spoken('5', 'de')).toBe('fünf');
    expect(spoken('.', 'de')).toBe('Punkt');
  });
});

describe('Verhörer und ganze Sätze', () => {
  it('versteht gleich klingende Schreibweisen der Buchstabennamen', () => {
    expect(ok(['Tee'], 'T')).toBe(true);
    expect(ok(['Zeh'], 'C')).toBe(true);
    expect(ok(['Jott'], 'J')).toBe(true);
    expect(ok(['tea'], 'T', 'en')).toBe(true);
  });

  it('findet den Buchstaben in kurzen Sätzen', () => {
    expect(ok(['das Getränk Tee'], 'T')).toBe(true);
    expect(ok(['das Getränk Tee'], 'G')).toBe(false);
    expect(ok(['T wie Theodor'], 'T')).toBe(true);
    expect(ok(['Tee glaube ich'], 'T')).toBe(true);
    expect(ok(['ich sage Berta'], 'B')).toBe(true);
    expect(sentenceChar('eine Tasse Tee', 'de')).toBe('T');
    expect(sentenceChar('heute fahren wir mit dem Auto nach Hause', 'de')).toBeNull();
  });

  it('verzeiht ähnlich klingende Namen nur, wenn der Nachbar in der Runde nicht vorkommt', () => {
    const et = new Set(['E', 'T']);
    expect(judgeChar(['de'], 'T', 'de', et).ok).toBe(true);
    expect(judgeChar(['e'], 'T', 'de', et).ok).toBe(false);
    expect(judgeChar(['de'], 'T', 'de', new Set(['D', 'T'])).ok).toBe(false);
    // Buchstabierwörter sind eindeutig und werden nie umgedeutet.
    expect(judgeChar(['Dora'], 'T', 'de', et).ok).toBe(false);
    expect(judgeChar(['em'], 'N', 'de', new Set(['N', 'A'])).ok).toBe(true);
  });

  it('nimmt gleich klingende Wörter und angehängte Endungen an', () => {
    expect(interpretWord(['mehr'], 'MEER', 'de').ok).toBe(true);
    expect(interpretWord(['Wal'], 'WAHL', 'de').ok).toBe(true);
    expect(interpretWord(['statt'], 'STADT', 'de').ok).toBe(true);
    expect(interpretWord(['rasende'], 'RASEN', 'de').ok).toBe(true);
    expect(interpretWord(['das Meer'], 'MEER', 'de').ok).toBe(true);
    // Andere Wörter bleiben falsch.
    expect(interpretWord(['Mai'], 'MEER', 'de').ok).toBe(false);
    expect(interpretWord(['Rose'], 'RASEN', 'de').ok).toBe(false);
    expect(interpretWord(['Tee'], 'TAT', 'de').ok).toBe(false);
  });

  it('erkennt Wörter auch in kurzen Sätzen', () => {
    expect(interpretWord(['das Wort Hallo'], 'HALLO', 'de').ok).toBe(true);
    expect(interpretWord(['Tee'], 'TEE', 'de').ok).toBe(true);
  });
});
