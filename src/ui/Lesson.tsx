/** Der Lektionsablauf: Vollbild über den Bereichen, ein Schritt nach dem anderen, am Ende die Auswertung. */

import type { ComponentChildren } from 'preact';
import { createPortal } from 'preact/compat';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import '../styles/lesson.css';
import { audio, playFx, type Fx } from '../core/audio';
import { stepChars, type DrillStep, type Step } from '../core/course';
import { mnemonic } from '../core/mnemonics';
import { CODE, decode, depthFor, didah, isLetter, prefixes, type Lang, type Token } from '../core/morse';
import { completeLesson, mastery, recordAnswer, settings } from '../core/store';
import { rhythm, type KeyTiming, type Mark } from '../core/timing';
import { num, strings } from '../i18n';
import { Board, boardDepth } from './Board';
import { CodeMarks } from './CodeMarks';
import { useKeyer, usePlayer, type Player } from './hooks';
import { Icon, IconButton, Sheet } from './kit';
import { MorseKey } from './MorseKey';
import { RhythmStrip, Tape } from './Tape';

const tr = strings({
  close: ['Schließen', 'Close'],
  progress: ['Fortschritt', 'Progress'],
  stepOf: ['Schritt {i} von {n}', 'Step {i} of {n}'],
  quitTitle: ['Jetzt aufhören?', 'Stop now?'],
  quitText: [
    'Die Lektion ist noch nicht zu Ende. Was du bisher geübt hast, bleibt gespeichert, die Lektion selbst zählt aber erst am Schluss.',
    'The lesson is not finished yet. What you have practised so far is saved, but the lesson only counts once you reach the end.',
  ],
  quitTextPractice: [
    'Die Runde ist noch nicht zu Ende. Was du bisher geübt hast, bleibt gespeichert.',
    'This round is not finished yet. What you have practised so far is saved.',
  ],
  quitStay: ['Weitermachen', 'Keep going'],
  quitLeave: ['Aufhören', 'Stop'],
  next: ['Weiter', 'Continue'],
  listen: ['Anhören', 'Listen'],
  again: ['Nochmal hören', 'Hear it again'],
  playCh: ['{ch} anhören', 'Listen to {ch}'],
  right: ['Richtig', 'Correct'],
  rightIs: ['Richtig, das ist {ch}', 'Correct, that is {ch}'],
  notQuite: ['Nicht ganz', 'Not quite'],
  tiles: ['Ziffern und Satzzeichen', 'Digits and punctuation'],
  backspace: ['Letztes Zeichen löschen', 'Delete last character'],
  period: ['Punkt (Satzzeichen)', 'Full stop'],
  comma: ['Komma', 'Comma'],
  question: ['Fragezeichen', 'Question mark'],

  // Hören
  rxAsk: ['Welches Zeichen hörst du?', 'Which character do you hear?'],
  rxHowBoard: ['Tippe es auf der Karte an.', 'Tap it on the map.'],
  rxHowTiles: ['Tippe es auf der Karte oder in der Reihe darunter an.', 'Tap it on the map or in the row below.'],
  played: ['Gespielt', 'Played'],
  chosen: ['Du hast gewählt', 'You chose'],
  rxWordAsk: ['Welches Wort hörst du?', 'Which word do you hear?'],
  rxWordHow: ['Tippe die Zeichen der Reihe nach an.', 'Tap the characters in order.'],
  slot: ['Stelle {i}', 'Position {i}'],
  slotEmpty: ['Stelle {i}, noch leer', 'Position {i}, still empty'],
  wordWas: ['Gespielt wurde {word}', 'The word was {word}'],
  wordRight: ['Richtig, {word}', 'Correct, {word}'],
  lettersRight: ['{k} von {n} Zeichen stimmen.', '{k} of {n} characters are right.'],
  lettersRight1: ['1 von {n} Zeichen stimmt.', '1 of {n} characters is right.'],
  diffFirst: [
    '{a} beginnt mit einem {sa}, {b} mit einem {sb}.',
    '{a} starts with a {sa}, {b} with a {sb}.',
  ],
  diffAt: [
    'Die ersten {i} Töne sind gleich. Danach kommt bei {a} ein {sa}, bei {b} ein {sb}.',
    'The first {i} tones are the same. Then {a} has a {sa} where {b} has a {sb}.',
  ],
  diffAt1: [
    'Der erste Ton ist gleich. Danach kommt bei {a} ein {sa}, bei {b} ein {sb}.',
    'The first tone is the same. Then {a} has a {sa} where {b} has a {sb}.',
  ],
  diffLonger1: [
    '{long} klingt wie {short} mit einem {s} mehr am Ende.',
    '{long} sounds like {short} with one more {s} at the end.',
  ],
  diffLonger: [
    '{long} beginnt wie {short} und geht dann noch {n} Töne weiter.',
    '{long} starts like {short} and then goes on for {n} more tones.',
  ],
  dit: ['Punkt', 'dot'],
  dah: ['Strich', 'dash'],

  // Senden
  send: ['Sende', 'Send'],
  sendWord: ['Sende das Wort', 'Send the word'],
  hintOn: ['Weg zeigen', 'Show the route'],
  hintOff: ['Weg ausblenden', 'Hide the route'],
  wanted: ['Gesucht', 'Target'],
  sent: ['Gesendet', 'Sent'],
  noChar: ['kein Zeichen', 'no character'],
  retry: ['Nochmal', 'Try again'],
  txOk: ['Richtig gesendet', 'Sent correctly'],
  tipRatioShort: [
    'Deine Striche waren nur {r}-mal so lang wie deine Punkte. Halte den Strich etwa dreimal so lang.',
    'Your dashes were only {r} times as long as your dots. Hold a dash about three times as long.',
  ],
  tipRatioLong: [
    'Deine Striche waren {r}-mal so lang wie deine Punkte. Dreimal so lang genügt, dann wird dein Rhythmus flüssiger.',
    'Your dashes were {r} times as long as your dots. Three times is enough and keeps your rhythm flowing.',
  ],
  tipNeedDah: [
    'An Stelle {i} gehört ein Strich. Du hast nur {t} s gehalten; ein Strich braucht bei deinem Tempo mindestens {d} s. Halte, bis der Ring bernsteinfarben wird.',
    'Position {i} should be a dash. You held for only {t} s; at your pace a dash takes at least {d} s. Hold until the ring turns amber.',
  ],
  tipNeedDit: [
    'An Stelle {i} gehört ein Punkt. Du hast {t} s gehalten; ein Punkt ist bei deinem Tempo kürzer als {d} s. Nur kurz antippen.',
    'Position {i} should be a dot. You held for {t} s; at your pace a dot is shorter than {d} s. Just a short tap.',
  ],
  tipNeedDahRel: [
    'An Stelle {i} gehört ein Strich. Dein Ton ({t} s) war kaum länger als dein Punkt ({d} s). Halte den Strich etwa dreimal so lang wie den Punkt.',
    'Position {i} should be a dash. Your tone ({t} s) was barely longer than your dot ({d} s). Hold a dash about three times as long as a dot.',
  ],
  tipNeedDitRel: [
    'An Stelle {i} gehört ein Punkt. Dein Ton ({t} s) war fast so lang wie dein Strich ({d} s). Mach den Punkt deutlich kürzer als den Strich.',
    'Position {i} should be a dot. Your tone ({t} s) was almost as long as your dash ({d} s). Make the dot clearly shorter than the dash.',
  ],
  tipPaddleDah: ['An Stelle {i} gehört ein Strich, also die rechte Taste.', 'Position {i} should be a dash, so the right button.'],
  tipPaddleDit: ['An Stelle {i} gehört ein Punkt, also die linke Taste.', 'Position {i} should be a dot, so the left button.'],
  tipTooFew: [
    'Nach {k} von {n} Tönen war Schluss: Nach {g} s Stille gilt ein Zeichen als beendet. Lass die Töne dichter aufeinander folgen.',
    'It ended after {k} of {n} tones: after {g} s of silence a character counts as finished. Keep the tones closer together.',
  ],
  tipTooMany1: [
    'Das war ein Ton zu viel. {ch} endet nach {n} Tönen; danach loslassen und kurz warten.',
    'That was one tone too many. {ch} ends after {n} tones; then let go and wait a moment.',
  ],
  tipTooMany1One: [
    'Das war ein Ton zu viel. {ch} besteht aus einem einzigen Ton; danach loslassen und kurz warten.',
    'That was one tone too many. {ch} is a single tone; then let go and wait a moment.',
  ],
  tipTooManyOne: [
    'Das waren {k} Töne zu viel. {ch} besteht aus einem einzigen Ton; danach loslassen und kurz warten.',
    'That was {k} tones too many. {ch} is a single tone; then let go and wait a moment.',
  ],
  tipTooMany: [
    'Das waren {k} Töne zu viel. {ch} endet nach {n} Tönen; danach loslassen und kurz warten.',
    'That was {k} tones too many. {ch} ends after {n} tones; then let go and wait a moment.',
  ],
  tipCount: [
    'Du hast {k} Töne gesendet, {ch} hat {n}. Hör es dir noch einmal an und sprich den Rhythmus mit: {didah}.',
    'You sent {k} tones, {ch} has {n}. Listen again and say the rhythm out loud: {didah}.',
  ],
  wordSlip: ['Das war {sent}. Gesucht ist {ch}, gleich nochmal.', 'That was {sent}. You need {ch}, try it again.'],
  wordSlipNone: ['Das war kein Zeichen. Gesucht ist {ch}, gleich nochmal.', 'That was not a character. You need {ch}, try it again.'],
  wordDone: ['{word} gesendet', '{word} sent'],
  letterOf: ['Zeichen {i} von {n}: {ch}', 'Character {i} of {n}: {ch}'],

  // Neues Zeichen
  newChar: ['Neu', 'New'],
  yourTurn: ['Jetzt du', 'Your turn'],
  keyOnce: ['Taste {ch} einmal. Der Weg ist auf der Karte markiert.', 'Key {ch} once. The route is marked on the map.'],
  introSlip: ['Das war {sent}. Schau auf den markierten Weg und versuch es nochmal.', 'That was {sent}. Look at the marked route and try again.'],
  introSlipNone: ['Das war kein Zeichen. Schau auf den markierten Weg und versuch es nochmal.', 'That was not a character. Look at the marked route and try again.'],
  mnemonic: ['Merkwort', 'Mnemonic'],
  mnRule: ['Silben mit O sind Striche, alle anderen Punkte.', 'Capitalised syllables are dashes, the others dots.'],
  mnRuleRoute: ['Jedes Wort beginnt mit dem nächsten Buchstaben auf dem Weg.', 'Each word starts with the next letter on the route.'],
  keyOnceVia: [
    'Taste {ch} einmal. Die Karte zeigt den Weg bis {via}. Danach noch: {rest}.',
    'Key {ch} once. The map shows the route as far as {via}. After that: {rest}.',
  ],
  keyOnceFar: [
    'Taste {ch} einmal. Die Karte zeigt die ersten vier Schritte. Danach noch: {rest}.',
    'Key {ch} once. The map shows the first four steps. After that: {rest}.',
  ],
  rest1Dit: ['ein Punkt', 'one more dot'],
  rest1Dah: ['ein Strich', 'one more dash'],
  restAnd: ['{a} und {b}', '{a} and {b}'],
  skip: ['Überspringen', 'Skip'],
  periodIn: ['das Satzzeichen Punkt', 'the full stop'],
  commaIn: ['das Komma', 'the comma'],
  questionIn: ['das Fragezeichen', 'the question mark'],
  pct: ['{p} %', '{p}%'],
  introSay: ['Neues Zeichen: {ch}', 'New character: {ch}'],

  // Grundlagen
  sosTitle: ['Ein Morsewort kennst du schon', 'You already know one Morse word'],
  sosText: [
    'SOS: dreimal kurz, dreimal lang, dreimal kurz. Hör zu und sieh, wie die Karte jeden Buchstaben nachzeichnet.',
    'SOS: three short, three long, three short. Listen and watch the map trace each letter.',
  ],
  sosPlay: ['SOS abspielen', 'Play SOS'],
  ditdahTitle: ['Kurz ist ein Punkt, lang ein Strich', 'Short is a dot, long is a dash'],
  ditdahText: [
    'Funker sagen dit und dah. Halte die Taste: Der Ring füllt sich erst türkis (Punkt), dann bernsteinfarben (Strich).',
    'Operators say dit and dah. Hold the key: the ring fills aqua first (dot), then amber (dash).',
  ],
  ditdahTextPaddles: [
    'Funker sagen dit und dah. Die linke Taste sendet einen Punkt, die rechte einen Strich.',
    'Operators say dit and dah. The left button sends a dot, the right one a dash.',
  ],
  taskDit: ['Ein Punkt: kurz antippen', 'One dot: a short tap'],
  taskDah: ['Ein Strich: etwa dreimal so lang halten', 'One dash: hold about three times as long'],
  taskDitPaddles: ['Ein Punkt: linke Taste', 'One dot: left button'],
  taskDahPaddles: ['Ein Strich: rechte Taste', 'One dash: right button'],
  done: ['erledigt', 'done'],
  open: ['offen', 'to do'],
  routeTitle: ['Jedes Zeichen ist ein Weg', 'Every character is a route'],
  routeText: [
    'Alle Wege beginnen an der Antenne in der Mitte. Erster Schritt: Punkt nach links, Strich nach rechts. Jeder weitere Schritt: Punkt nach oben, Strich nach unten.',
    'Every route starts at the antenna in the centre. First symbol: dot goes left, dash goes right. Each symbol after that: dot goes up, dash goes down.',
  ],
  routeTextCard: [
    'Alle Wege beginnen an der Antenne oben in der Mitte. Punkte laufen nach rechts los, Striche nach links. Rechts geht es mit jedem Punkt weiter nach rechts und mit jedem Strich nach unten, links gespiegelt.',
    'Every route starts at the antenna at the top centre. Dots set off to the right, dashes to the left. On the right each dot goes further right and each dash goes down; the left side is mirrored.',
  ],
  whyECard: ['ein Punkt, also ein Schritt nach rechts', 'one dot, so one step to the right'],
  whyTCard: ['ein Strich, also ein Schritt nach links', 'one dash, so one step to the left'],
  tapCh: ['Tippe {ch} an', 'Tap {ch}'],
  tapChWhy: ['{ch}: {why}', '{ch}: {why}'],
  whyE: ['ein Punkt, also ein Schritt nach links', 'one dot, so one step to the left'],
  whyT: ['ein Strich, also ein Schritt nach rechts', 'one dash, so one step to the right'],
  gapTitle: ['Stille beendet ein Zeichen', 'Silence ends a character'],
  gapText: [
    'Nach dem letzten Ton lässt du einfach los und wartest. Der schmale Ring um die Taste läuft ab, dann steht das Zeichen auf dem Papierstreifen.',
    'After the last tone, simply let go and wait. The thin ring around the key runs down, then the character appears on the paper tape.',
  ],
  gapTextPaddles: [
    'Nach dem letzten Ton wartest du einfach. Der Balken unter den Tasten läuft ab, dann steht das Zeichen auf dem Papierstreifen.',
    'After the last tone, simply wait. The bar below the buttons runs down, then the character appears on the paper tape.',
  ],
  gapE: ['Sende E: einmal kurz, dann warten', 'Send E: one short tap, then wait'],
  gapT: ['Sende T: einmal lang, dann warten', 'Send T: one long press, then wait'],
  gapSlip: ['Das wurde {sent}. Zwei Töne ohne Pause dazwischen ergeben ein anderes Zeichen.', 'That became {sent}. Two tones without a pause make a different character.'],
  gapSlipNone: ['Das war kein Zeichen. Probier es in Ruhe noch einmal.', 'That was not a character. Take your time and try again.'],
  gapDone: ['Genau so. Die Pause gehört zum Zeichen.', 'Exactly. The pause is part of the character.'],

  // Auswertung
  sumGreat: ['Ausgezeichnet', 'Excellent'],
  sumGood: ['Gut gemacht', 'Well done'],
  sumDone: ['Geschafft', 'Done'],
  sumPractice: ['Runde beendet', 'Round complete'],
  sumBasics: [
    'Du kennst jetzt die Taste, die Karte und die Pause. Weiter geht es mit den ersten beiden Buchstaben.',
    'You now know the key, the map and the pause. Next come the first two letters.',
  ],
  sumAcc: ['Auf Anhieb richtig', 'Right first time'],
  sumAccOf: ['{k} von {n} Aufgaben', '{k} of {n} items'],
  sumStars: ['{n} von 3 Sternen', '{n} of 3 stars'],
  sumChars: ['Geübte Zeichen', 'Characters practised'],
  sumCharsHint: ['Der Ring zeigt, wie sicher du bist. Antippen spielt das Zeichen.', 'The ring shows how confident you are. Tap to hear the character.'],
  sumConf: ['Verwechselt', 'Mixed up'],
  sumConfHint: ['Hör dir beide nacheinander an.', 'Listen to both, one after the other.'],
  sumNext: ['Nächste Lektion', 'Next lesson'],
  sumFinish: ['Fertig', 'Done'],
  sumAgain: ['Noch eine Runde', 'Another round'],
  masteryOf: ['{ch}, Sicherheit {p} %', '{ch}, confidence {p}%'],
  confTimes: ['{n}-mal', '{n} times'],
  confPair: ['{a} und {b}', '{a} and {b}'],
});

/* ---------- Kleine Bausteine, auch für Kurs und Üben ---------- */

/** Zeichen als kleiner Knoten wie auf der Karte: Kreis endet auf Punkt, Balken auf Strich. Optional mit Sicherheitsring. */
export function CharBadge({ ch, ring, dim, class: cls }: { ch: string; ring?: number; dim?: boolean; class?: string }) {
  const dah = (CODE[ch] ?? '.').endsWith('-');
  const wide = ch.length > 1;
  return (
    <svg
      class={`ls-badge ${dah ? 'ls-badge-dah' : 'ls-badge-dit'}${dim ? ' ls-badge-dim' : ''}${cls ? ' ' + cls : ''}`}
      viewBox="0 0 44 44"
      aria-hidden="true"
      focusable="false"
    >
      {ring !== undefined && (
        <>
          <circle class="ls-badge-track" cx="22" cy="22" r="19.5" />
          {ring > 0.005 && (
            <circle
              class="ls-badge-ring"
              cx="22"
              cy="22"
              r="19.5"
              pathLength={1}
              stroke-dasharray={`${Math.min(1, ring).toFixed(3)} 1`}
              transform="rotate(-90 22 22)"
            />
          )}
        </>
      )}
      {dah ? <rect class="ls-badge-glass" x="7" y="12" width="30" height="20" rx="10" /> : <circle class="ls-badge-glass" cx="22" cy="22" r="13" />}
      <text class={`ls-badge-letter${wide ? ' ls-badge-letter-s' : ''}`} x="22" y="22" text-anchor="middle" dominant-baseline="central">
        {ch}
      </text>
    </svg>
  );
}

export function Stars({ n, class: cls }: { n: number; class?: string }) {
  return (
    <span class={`ls-stars${cls ? ' ' + cls : ''}`} role="img" aria-label={tr('sumStars', { n })}>
      {[1, 2, 3].map((i) => (
        <svg key={i} class={`ls-star${i <= n ? ' ls-star-on' : ''}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 17.1 6.6 20l1.1-6.1L3.200 9.6l6.1-.800z" />
        </svg>
      ))}
    </span>
  );
}

const tok = (ch: string): Token => ({ ch, code: CODE[ch] ?? null });

/** Zeichen mit Sicherheitsring als Schaltfläche; Antippen spielt es ab. */
export function CharButton({ ch, player, onPlay, dim }: { ch: string; player: Player; onPlay?: (ch: string) => void; dim?: boolean }) {
  const p = Math.round(mastery(ch) * 100);
  return (
    <button
      type="button"
      class="ls-charbtn"
      aria-label={`${tr('masteryOf', { ch: charName(ch), p })}. ${tr('listen')}`}
      onClick={() => {
        audio.wake();
        player.play([tok(ch)]);
        onPlay?.(ch);
      }}
    >
      <CharBadge ch={ch} ring={mastery(ch)} dim={dim} />
    </button>
  );
}

/** Verwechslungspaare mit je einer Schaltfläche zum Anhören. */
export function ConfusionList({ pairs, player }: { pairs: { a: string; b: string; count?: number }[]; player: Player }) {
  const listen = (ch: string) => (
    <button
      type="button"
      class="btn ls-conf-btn"
      aria-label={tr('playCh', { ch: charName(ch) })}
      onClick={() => {
        audio.wake();
        player.play([tok(ch)]);
      }}
    >
      <Icon name="play" class="ls-conf-icon" />
      <span class={`ls-conf-ch${isPunct(ch) ? ' ls-keycap ls-keycap-s' : ''}`}>{ch}</span>
      <CodeMarks code={CODE[ch] ?? ''} size="s" />
    </button>
  );
  return (
    <ul class="ls-conf">
      {pairs.map((p) => (
        <li key={`${p.a}${p.b}`} class="ls-conf-row" aria-label={tr('confPair', { a: charName(p.a), b: charName(p.b) })}>
          {listen(p.a)}
          {listen(p.b)}
          {p.count !== undefined && p.count > 1 && <span class="ls-conf-n muted text-s">{tr('confTimes', { n: p.count })}</span>}
        </li>
      ))}
    </ul>
  );
}

/** Name eines Satzzeichens, wie er neben dem Zeichen steht und vorgelesen wird; Buchstaben und Ziffern bleiben, wie sie sind. */
export function charName(ch: string): string {
  return ch === '.' ? tr('period') : ch === ',' ? tr('comma') : ch === '?' ? tr('question') : ch;
}

const isPunct = (ch: string) => ch === '.' || ch === ',' || ch === '?';

/** Dasselbe für den Fließtext: „das Komma“ statt eines nackten Beistrichs. */
function charIn(ch: string): string {
  return ch === '.' ? tr('periodIn') : ch === ',' ? tr('commaIn') : ch === '?' ? tr('questionIn') : ch;
}

/** Satzanfänge groß, falls ein eingesetzter Name („das Komma“) am Anfang steht. */
function sc(text: string): string {
  return text.replace(/(^|\. )(\p{Ll})/gu, (_, lead: string, c: string) => lead + c.toLocaleUpperCase());
}

/** Großes Zeichen der Aufgabe. Satzzeichen stehen in einem Kästchen mit ihrem Namen, sonst gingen sie unter. */
function Glyph({ ch, class: cls }: { ch: string; class?: string }) {
  if (!isPunct(ch)) return <span class={`glyph ls-glyph${cls ? ' ' + cls : ''}`}>{ch}</span>;
  return (
    <span class="ls-cap">
      <span class={`glyph ls-glyph ls-keycap${cls ? ' ' + cls : ''}`} aria-hidden="true">
        {ch}
      </span>
      <span class="ls-cap-name">{charName(ch)}</span>
    </span>
  );
}

/** Platzhalter für „das war kein Zeichen“: ein durchgestrichenes Kästchen, nie ein Fragezeichen. */
function NoChar() {
  return (
    <svg class="ls-nochar" viewBox="0 0 24 24" role="img" aria-label={tr('noChar')}>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="M6.5 17.5l11-11" />
    </svg>
  );
}

function Mnemonic({ ch, lang }: { ch: string; lang: Lang }) {
  const parts = mnemonic(ch, lang, settings.value.routeMnemonics);
  const code = CODE[ch] ?? '';
  if (!parts || parts.length !== code.length) return null;
  return (
    <span class="ls-mn" aria-label={`${tr('mnemonic')}: ${parts.join('-')}`}>
      {parts.map((p, i) => (
        <span key={i} class={`ls-mn-syl ${code[i] === '-' ? 'ls-mn-dah' : 'ls-mn-dit'}`} aria-hidden="true">
          <span>{p}</span>
          <CodeMarks code={code[i]} size="s" />
        </span>
      ))}
    </span>
  );
}

/* ---------- Hilfen für die Schritte ---------- */

/** Ansagen für Screenreader; der Bereich dazu liegt im Rahmen des Ablaufs. */
const liveText = signal('');
function announce(text: string) {
  // Derselbe Text zweimal hintereinander würde nicht noch einmal vorgelesen; ein geschütztes Leerzeichen macht ihn neu.
  liveText.value = text === liveText.value ? text + '\u00a0' : text;
}

/** Sagt die Aufgabe eines neuen Schritts an; der Fokus bleibt, wo er ist. */
function useSay(text: string) {
  useEffect(() => {
    announce(text);
  }, []);
}

/** Solange die Rückfrage „Jetzt aufhören?“ offen ist, ruht die Taste. */
const paused = signal(false);

/**
 * Schutz vor dem Tippen ins Leere: Erscheint eine Rückmeldung dort, wo eben noch die Taste lag,
 * nehmen ihre Schaltflächen kurz nichts an. Sonst träfe der nächste Tastendruck „Weiter“.
 */
function useGuard(active: boolean, ms = 750): boolean {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!active) {
      setArmed(false);
      return;
    }
    const id = window.setTimeout(() => setArmed(true), ms);
    return () => window.clearTimeout(id);
  }, [active, ms]);
  return active && armed;
}

function lettersRight(k: number, n: number): string {
  return k === 1 ? tr('lettersRight1', { n }) : tr('lettersRight', { k, n });
}

/** Zeitgeber, die mit dem Schritt verschwinden. */
function useLater() {
  const ids = useRef<number[]>([]);
  useEffect(() => () => ids.current.forEach((id) => window.clearTimeout(id)), []);
  return useCallback((ms: number, fn: () => void) => {
    ids.current.push(window.setTimeout(fn, ms));
  }, []);
}

/** Antworten über die Tastatur: Buchstaben, Ziffern, Satzzeichen; Rücktaste löscht. */
function useAnswerKeys(enabled: boolean, pool: Set<string>, onChar: (ch: string) => void, onBack?: () => void) {
  const ref = useRef({ pool, onChar, onBack });
  ref.current = { pool, onChar, onBack };
  useEffect(() => {
    if (!enabled) return;
    const down = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Backspace' && ref.current.onBack) {
        e.preventDefault();
        ref.current.onBack();
        return;
      }
      if (e.key.length !== 1) return;
      const ch = e.key.toLocaleUpperCase('de');
      if (ref.current.pool.has(ch)) {
        e.preventDefault();
        ref.current.onChar(ch);
      }
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, [enabled]);
}

/** Der Fokus springt auf die wichtigste Schaltfläche, sobald sie erscheint; Enter genügt dann. */
function useFocusWhen<T extends HTMLElement>(when: boolean) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (when) ref.current?.focus({ preventScroll: true });
  }, [when]);
  return ref;
}

/** Geräusch zur Rückmeldung, wenn in den Einstellungen eingeschaltet. */
const fx = (kind: Fx) => {
  if (settings.value.sounds) playFx(kind);
};

const whyE = () => tr(settings.value.map === 'card' ? 'whyECard' : 'whyE');
const whyT = () => tr(settings.value.map === 'card' ? 'whyTCard' : 'whyT');

const symName = (s: string) => (s === '-' ? tr('dah') : tr('dit'));

/** Ein Satz dazu, worin sich zwei Zeichen im Klang unterscheiden. */
function diffNote(a: string, b: string): string | null {
  const ca = CODE[a];
  const cb = CODE[b];
  if (!ca || !cb || ca === cb) return null;
  let i = 0;
  while (i < ca.length && i < cb.length && ca[i] === cb[i]) i++;
  if (i === ca.length || i === cb.length) {
    const [long, short, cl, cs] = ca.length > cb.length ? [a, b, ca, cb] : [b, a, cb, ca];
    const n = cl.length - cs.length;
    const v = { long: charIn(long), short: charIn(short) };
    return sc(n === 1 ? tr('diffLonger1', { ...v, s: symName(cl[cl.length - 1]) }) : tr('diffLonger', { ...v, n }));
  }
  const vars = { a: charIn(a), b: charIn(b), sa: symName(ca[i]), sb: symName(cb[i]), i };
  return sc(i === 0 ? tr('diffFirst', vars) : i === 1 ? tr('diffAt1', vars) : tr('diffAt', vars));
}

/** Der eine konkrete Hinweis nach einem falsch gesendeten Zeichen. */
function txTip(ch: string, seq: string, marks: Mark[], timing: KeyTiming, straight: boolean): string {
  const code = CODE[ch] ?? '';
  const sec = (s: number) => num(s, 2);
  if (straight) {
    const tip = ratioTip(marks);
    if (tip) return tip;
  }
  if (seq.length === code.length) {
    const i = [...code].findIndex((s, k) => s !== seq[k]);
    const m = marks[i];
    // Gewertet wird im Buchstaben auch das Verhältnis der Töne zueinander. Lag der Ton auf der richtigen Seite
    // der Tempo-Grenze und zählte trotzdem anders, erklärt der Hinweis den Vergleich statt der Grenze.
    const others = (sym: string) => marks.filter((x, k) => k !== i && x.sym === sym).map((x) => x.dur);
    if (i >= 0 && code[i] === '-') {
      if (!straight || !m) return tr('tipPaddleDah', { i: i + 1 });
      const dits = others('.');
      if (m.dur >= timing.ditMax && dits.length) return tr('tipNeedDahRel', { i: i + 1, t: sec(m.dur), d: sec(Math.max(...dits)) });
      return tr('tipNeedDah', { i: i + 1, t: sec(m.dur), d: sec(Math.max(timing.ditMax, m.dur + 0.01)) });
    }
    if (i >= 0) {
      if (!straight || !m) return tr('tipPaddleDit', { i: i + 1 });
      const dahs = others('-');
      if (m.dur < timing.ditMax && dahs.length) return tr('tipNeedDitRel', { i: i + 1, t: sec(m.dur), d: sec(Math.min(...dahs)) });
      return tr('tipNeedDit', { i: i + 1, t: sec(m.dur), d: sec(Math.min(timing.ditMax, m.dur)) });
    }
  }
  if (seq.length < code.length && code.startsWith(seq)) {
    return tr('tipTooFew', { k: seq.length, n: code.length, g: num(timing.letterGap, 1) });
  }
  if (seq.length > code.length && seq.startsWith(code)) {
    const k = seq.length - code.length;
    const name = charIn(ch);
    if (k === 1) return sc(code.length === 1 ? tr('tipTooMany1One', { ch: name }) : tr('tipTooMany1', { ch: name, n: code.length }));
    return sc(code.length === 1 ? tr('tipTooManyOne', { k, ch: name }) : tr('tipTooMany', { k, ch: name, n: code.length }));
  }
  return sc(tr('tipCount', { k: seq.length, ch: charIn(ch), n: code.length, didah: didah(code) }));
}

function ratioTip(marks: Mark[]): string | null {
  const r = rhythm(marks);
  if (r.ratio === null) return null;
  if (r.verdict === 'dahShort') return tr('tipRatioShort', { r: num(r.ratio, 1) });
  if (r.verdict === 'dahLong') return tr('tipRatioLong', { r: num(r.ratio, 1) });
  return null;
}

/** Was gesendet wurde, als Text: das erkannte Zeichen oder der Rhythmus. */
function sentName(seq: string, lang: Lang): string | null {
  return decode(seq, lang);
}

/* ---------- Rahmen eines Schritts ---------- */

/** dupPrompt: Die Rückmeldung darunter nennt das Zeichen selbst; auf niedrigen Bildschirmen weicht die Aufgabe dann der Karte. */
/**
 * Rahmen eines Schritts: Aufgabe, Karte, Bedienung. Aufgabe und Bedienung geben Höhe, die sie einmal gebraucht
 * haben, innerhalb des Schritts nicht wieder her. So bleibt die Karte an ihrem Platz, wenn ein Hinweis
 * verschwindet oder eine Antwort erscheint.
 */
function Frame({ prompt, board, children, dupPrompt }: { prompt: ComponentChildren; board: ComponentChildren; children?: ComponentChildren; dupPrompt?: boolean }) {
  const promptRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    for (const el of [promptRef.current, controlsRef.current]) {
      if (!el) continue;
      const h = Math.ceil(el.getBoundingClientRect().height);
      if (h > (parseFloat(el.style.minHeight) || 0)) el.style.minHeight = `${h}px`;
    }
  });
  useEffect(() => {
    // Nach Drehen oder Größenänderung gilt die alte Höhe nicht mehr.
    const reset = () => {
      for (const el of [promptRef.current, controlsRef.current]) if (el) el.style.minHeight = '';
    };
    window.addEventListener('resize', reset);
    return () => window.removeEventListener('resize', reset);
  }, []);
  return (
    <div class="ls-step">
      <div ref={promptRef} class={`ls-prompt${dupPrompt ? ' ls-prompt-dup' : ''}`}>
        {prompt}
      </div>
      <div class="ls-board">
        <div class="ls-board-in">{board}</div>
      </div>
      <div ref={controlsRef} class="ls-controls">
        {children}
      </div>
    </div>
  );
}

/** Reihe mit Ziffern und Satzzeichen, die nicht auf der Karte liegen. */
function Tiles({ chars, onPick, disabled, onBack }: { chars: string[]; onPick: (ch: string) => void; disabled?: boolean; onBack?: () => void }) {
  if (!chars.length && !onBack) return null;
  return (
    <div class="ls-tiles" role="group" aria-label={tr('tiles')}>
      {chars.map((ch) => (
        <button key={ch} type="button" class="ls-tile" aria-label={charName(ch)} disabled={disabled} onClick={() => onPick(ch)}>
          {ch}
        </button>
      ))}
      {onBack && (
        <button type="button" class="ls-tile ls-tile-back" aria-label={tr('backspace')} disabled={disabled} onClick={onBack}>
          <Icon name="backspace" />
        </button>
      )}
    </div>
  );
}

function Verdict({ ok, children }: { ok: boolean; children: ComponentChildren }) {
  return (
    <p class={`ls-verdict ${ok ? 'ok' : 'bad'}`}>
      <Icon name={ok ? 'check' : 'alert'} />
      <span>{children}</span>
    </p>
  );
}

/** Zeile im Vergleich: Bezeichnung, Zeichen, Code, Anhören. */
function CompareRow({ label, ch, code, onPlay, tone }: { label: string; ch: string | null; code: string; onPlay?: () => void; tone?: 'ok' | 'bad' }) {
  return (
    <div class="ls-cmp-row">
      <span class="ls-cmp-label muted text-s">
        {label}
        {(ch === null || isPunct(ch)) && <span class="ls-cmp-name">{ch === null ? tr('noChar') : charName(ch)}</span>}
      </span>
      {ch === null ? (
        <span class="ls-cmp-ch">
          <NoChar />
        </span>
      ) : (
        <span class={`ls-cmp-ch${isPunct(ch) ? ' ls-keycap ls-keycap-s' : ''}${ch.length > 1 ? ' ls-cmp-ch-s' : ''}${tone ? ' ' + tone : ''}`} aria-hidden={isPunct(ch) ? 'true' : undefined}>
          {ch}
        </span>
      )}
      <CodeMarks
        code={code}
        size={(ch !== null && ch.length > 1) || code.length >= 4 ? 's' : 'm'}
        class={`ls-cmp-marks${code.length > 4 ? ' ls-cmp-marks-xs' : ''}`}
      />
      {onPlay && ch !== null && <IconButton icon="play" variant="ring" label={tr('playCh', { ch: charName(ch) })} onClick={onPlay} />}
    </div>
  );
}

interface StepResult {
  ok: boolean;
  /** Zählt für die Quote „auf Anhieb richtig“ (nicht bei Hilfe oder Erklärseiten) */
  counted?: boolean;
  /** Verwechslungen dieses Schritts: [gespielt, gewählt] */
  pairs?: [string, string][];
}

interface DrillProps {
  step: DrillStep;
  lang: Lang;
  pool: string[];
  onDone: (r: StepResult) => void;
}

/* ---------- Hören: ein Zeichen ---------- */

function RxChar({ step, lang, pool, onDone }: DrillProps) {
  const ch = step.text;
  const code = CODE[ch] ?? '';
  const player = usePlayer();
  const later = useLater();
  const [phase, setPhase] = useState<'ask' | 'ok' | 'wrong'>('ask');
  const [chosen, setChosen] = useState<string | null>(null);
  const poolSet = useMemo(() => new Set(pool), [pool]);
  // Nur was auch auf der erweiterten Karte keinen Platz hat, bekommt eine Taste darunter.
  const tiles = useMemo(() => pool.filter((c) => (CODE[c]?.length ?? 0) > boardDepth.value), [pool, boardDepth.value]);
  const contRef = useFocusWhen<HTMLButtonElement>(phase === 'wrong');
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  useSay(tr('rxAsk'));

  useEffect(() => {
    // Wer schon geantwortet hat, bekommt den Ton nicht mehr nachgeliefert.
    later(450, () => {
      if (phaseRef.current === 'ask') player.play([tok(ch)]);
    });
  }, []);

  const answer = (c: string) => {
    if (phase !== 'ask') return;
    const ok = c === ch;
    recordAnswer(ch, 'rx', ok, c);
    setChosen(c);
    player.stop();
    setPhase(ok ? 'ok' : 'wrong');
    fx(ok ? 'ok' : 'bad');
    fx(ok ? 'ok' : 'bad');
    if (ok) {
      announce(tr('rightIs', { ch: charName(ch) }));
      later(900, () => onDone({ ok: true, counted: true }));
    } else {
      announce(`${tr('notQuite')}. ${tr('played')}: ${charName(ch)}. ${tr('chosen')}: ${charName(c)}.`);
    }
  };
  useAnswerKeys(phase === 'ask', poolSet, answer);

  const marks: Record<string, 'ok' | 'bad'> = {};
  if (phase !== 'ask') marks[ch] = 'ok';
  if (phase === 'wrong' && chosen) marks[chosen] = 'bad';
  const note = phase === 'wrong' && chosen ? diffNote(ch, chosen) : null;

  return (
    <Frame
      prompt={
        phase === 'ok' ? (
          <div class="ls-ask">
            <span class="ls-answer ok">
              <Icon name="check" />
              {isPunct(ch) ? <Glyph ch={ch} class="ok" /> : <span class="ls-answer-ch">{ch}</span>}
            </span>
            <CodeMarks code={code} size="l" />
          </div>
        ) : (
          <div class="ls-ask">
            <IconButton
              icon="replay"
              variant="solid"
              size="l"
              label={tr('again')}
              onClick={() => {
                audio.wake();
                player.play([tok(ch)], { keepLit: phase === 'wrong' });
              }}
            />
            <div class="ls-ask-text">
              <h2 class="ls-q">{tr('rxAsk')}</h2>
              {phase === 'ask' && <p class="muted text-s">{tiles.length ? tr('rxHowTiles') : tr('rxHowBoard')}</p>}
            </div>
          </div>
        )
      }
      board={
        <Board
          lang={lang}
          lit={phase === 'ok' ? prefixes(code) : phase === 'wrong' ? player.lit : []}
          sounding={phase === 'wrong' ? player.sounding : null}
          enabled={poolSet}
          known={poolSet}
          marks={marks}
          onPick={phase === 'ask' ? (c) => answer(c) : undefined}
        />
      }
    >
      {phase === 'ask' && <Tiles chars={tiles} onPick={answer} />}
      {phase === 'ok' && !isLetter(ch) && <Tiles chars={tiles} onPick={answer} disabled />}
      {phase === 'wrong' && chosen && (
        <div class="ls-fb">
          <Verdict ok={false}>{tr('notQuite')}</Verdict>
          <CompareRow label={tr('played')} ch={ch} code={code} tone="ok" onPlay={() => player.play([tok(ch)], { keepLit: true })} />
          <CompareRow label={tr('chosen')} ch={chosen} code={CODE[chosen] ?? ''} tone="bad" onPlay={() => player.play([tok(chosen)], { keepLit: true })} />
          {note && <p class="ls-tip">{note}</p>}
          <button
            ref={contRef}
            type="button"
            class="btn btn-primary btn-block"
            onClick={() => onDone({ ok: false, counted: true, pairs: [[ch, chosen]] })}
          >
            {tr('next')}
          </button>
        </div>
      )}
    </Frame>
  );
}

/* ---------- Hören: ein Wort ---------- */

function RxWord({ step, lang, pool, onDone }: DrillProps) {
  const chars = useMemo(() => stepChars(step), [step]);
  const tokens = useMemo(() => chars.map(tok), [chars]);
  const player = usePlayer();
  const later = useLater();
  const [entered, setEntered] = useState<string[]>([]);
  const [phase, setPhase] = useState<'ask' | 'ok' | 'wrong'>('ask');
  const poolSet = useMemo(() => new Set(pool), [pool]);
  // Nur was auch auf der erweiterten Karte keinen Platz hat, bekommt eine Taste darunter.
  const tiles = useMemo(() => pool.filter((c) => (CODE[c]?.length ?? 0) > boardDepth.value), [pool, boardDepth.value]);
  const contRef = useFocusWhen<HTMLButtonElement>(phase === 'wrong');
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  useSay(tr('rxWordAsk'));

  useEffect(() => {
    later(450, () => {
      if (phaseRef.current === 'ask') player.play(tokens);
    });
  }, []);

  const check = (answer: string[]) => {
    const pairs: [string, string][] = [];
    let right = 0;
    chars.forEach((c, i) => {
      const ok = answer[i] === c;
      recordAnswer(c, 'rx', ok, answer[i]);
      if (ok) right++;
      else pairs.push([c, answer[i]]);
    });
    player.stop();
    if (right === chars.length) {
      setPhase('ok');
      fx('ok');
      announce(tr('wordRight', { word: step.text }));
      later(1000, () => onDone({ ok: true, counted: true }));
    } else {
      setPhase('wrong');
      fx('bad');
      announce(`${tr('notQuite')}. ${tr('wordWas', { word: step.text })}. ${lettersRight(right, chars.length)}`);
    }
    return pairs;
  };
  const pairsRef = useRef<[string, string][]>([]);

  const add = (c: string) => {
    if (phase !== 'ask' || entered.length >= chars.length) return;
    const next = [...entered, c];
    setEntered(next);
    if (next.length === chars.length) pairsRef.current = check(next);
  };
  const back = () => {
    if (phase === 'ask') setEntered((e) => e.slice(0, -1));
  };
  useAnswerKeys(phase === 'ask', poolSet, add, back);

  const right = chars.filter((c, i) => entered[i] === c).length;
  const cur = player.playing && phase !== 'ask' ? player.token : -1;

  return (
    <Frame
      prompt={
        <div class="ls-ask ls-ask-word">
          <IconButton
            icon="replay"
            variant="solid"
            size="l"
            label={tr('again')}
            onClick={() => {
              audio.wake();
              player.play(tokens);
            }}
          />
          <div class="ls-ask-text">
            <h2 class={`ls-q${phase === 'ask' ? '' : ' sr-only'}`}>{tr('rxWordAsk')}</h2>
            {phase === 'ok' && <Verdict ok>{tr('right')}</Verdict>}
            {phase === 'wrong' && <Verdict ok={false}>{lettersRight(right, chars.length)}</Verdict>}
            <ol class="ls-slots">
              {chars.map((c, i) => {
                const val = entered[i];
                const state = phase === 'ask' ? (i === entered.length ? 'cur' : val ? 'set' : 'empty') : val === c ? 'ok' : 'bad';
                return (
                  <li
                    key={i}
                    class={`ls-slot ls-slot-${state}${cur === i ? ' ls-slot-snd' : ''}`}
                    aria-label={val ? `${tr('slot', { i: i + 1 })}: ${charName(val)}` : tr('slotEmpty', { i: i + 1 })}
                  >
                    <span class="ls-slot-ch">{val ?? ''}</span>
                    {/* Die Zeile für die Auflösung ist von Anfang an da, damit die Karte darunter nicht springt. */}
                    <span class="ls-slot-fix">{phase === 'ask' ? null : val === c ? <Icon name="check" /> : c}</span>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      }
      board={
        <Board
          lang={lang}
          lit={phase === 'ask' ? [] : player.lit}
          sounding={phase === 'ask' ? null : player.sounding}
          enabled={poolSet}
          known={poolSet}
          onPick={phase === 'ask' ? (c) => add(c) : undefined}
        />
      }
    >
      {phase === 'ask' && (
        <>
          <Tiles chars={tiles} onPick={add} onBack={back} />
          {!entered.length && <p class="muted text-s ls-how">{tr('rxWordHow')}</p>}
        </>
      )}
      {phase === 'wrong' && (
        <div class="ls-fb">
          <p class="ls-tip">{tr('wordWas', { word: step.text })}</p>
          <div class="ls-fb-actions">
            <button type="button" class="btn" onClick={() => player.play(tokens)}>
              <Icon name="replay" />
              {tr('listen')}
            </button>
            <button
              ref={contRef}
              type="button"
              class="btn btn-primary"
              onClick={() => onDone({ ok: false, counted: true, pairs: pairsRef.current })}
            >
              {tr('next')}
            </button>
          </div>
        </div>
      )}
    </Frame>
  );
}

/* ---------- Senden: ein Zeichen ---------- */

interface Miss {
  seq: string;
  marks: Mark[];
}

function TxChar({ step, lang, onDone }: DrillProps) {
  const ch = step.text;
  const code = CODE[ch] ?? '';
  const player = usePlayer();
  const later = useLater();
  const [phase, setPhase] = useState<'key' | 'ok' | 'wrong'>('key');
  const [miss, setMiss] = useState<Miss | null>(null);
  const [hint, setHint] = useState(false);
  const [okTip, setOkTip] = useState<string | null>(null);
  const first = useRef(true);
  const failed = useRef(false);
  const assisted = useRef(false);

  const result = (): StepResult => ({ ok: !failed.current, counted: !assisted.current });

  useSay(`${tr('send')} ${charName(ch)}`);
  const keyer = useKeyer({
    enabled: phase === 'key' && !paused.value,
    onLetter: (seq, marks) => {
      const ok = seq === code;
      if (first.current) {
        first.current = false;
        if (!assisted.current) recordAnswer(ch, 'tx', ok);
        if (!ok) failed.current = true;
      }
      if (ok) {
        const tip = settings.value.keyMode === 'straight' ? ratioTip(marks) : null;
        setOkTip(tip);
        setPhase('ok');
        fx('ok');
        announce(tip ? `${tr('txOk')}. ${tip}` : tr('txOk'));
        if (!tip) later(900, () => onDone(result()));
      } else {
        setMiss({ seq, marks });
        setPhase('wrong');
        fx('bad');
        const sent = sentName(seq, lang);
        announce(`${tr('notQuite')}. ${tr('wanted')}: ${charName(ch)}. ${tr('sent')}: ${sent ? charName(sent) : tr('noChar')}.`);
      }
    },
  });
  const straight = keyer.mode === 'straight';
  const retryRef = useFocusWhen<HTMLButtonElement>(phase === 'wrong');
  const contRef = useFocusWhen<HTMLButtonElement>(phase === 'ok' && !!okTip);
  const armed = useGuard(phase === 'wrong' || (phase === 'ok' && !!okTip));

  const toggleHint = () => {
    if (!hint && first.current) assisted.current = true;
    setHint(!hint);
  };

  return (
    <Frame
      dupPrompt={phase === 'wrong'}
      prompt={
        <div class="ls-send">
          <div class="ls-send-main">
            <span class="ls-send-label muted">{tr('send')}</span>
            <Glyph ch={ch} class={phase === 'ok' ? 'ok' : undefined} />
            {phase === 'ok' && <Icon name="check" class="ls-send-check ok" />}
            {(hint || phase === 'ok') && <CodeMarks code={code} size="l" />}
          </div>
          {phase === 'key' && (
            <IconButton icon="hint" variant="ring" label={hint ? tr('hintOff') : tr('hintOn')} pressed={hint} onClick={toggleHint} />
          )}
        </div>
      }
      board={
        <Board
          lang={lang}
          cursor={phase === 'key' ? keyer.seq : null}
          lit={phase === 'ok' ? prefixes(code) : phase === 'wrong' ? player.lit : prefixes(keyer.seq)}
          sounding={phase === 'wrong' ? player.sounding : null}
          hint={hint && phase === 'key' ? code : null}
          marks={phase === 'ok' ? { [ch]: 'ok' } : undefined}
        />
      }
    >
      {phase === 'key' && (
        <>
          <Tape keyer={keyer} live class="ls-tape" />
          <MorseKey keyer={keyer} class="ls-key" />
        </>
      )}
      {phase === 'ok' && okTip && (
        <div class="ls-fb">
          <Verdict ok>{tr('txOk')}</Verdict>
          <p class="ls-tip">{okTip}</p>
          <button
            ref={contRef}
            type="button"
            class={`btn btn-primary btn-block${armed ? '' : ' ls-wait'}`}
            onClick={() => {
              if (armed) onDone(result());
            }}
          >
            {tr('next')}
          </button>
        </div>
      )}
      {phase === 'wrong' && miss && (
        <div class="ls-fb ls-fb-tx">
          <Verdict ok={false}>{tr('notQuite')}</Verdict>
          <CompareRow label={tr('wanted')} ch={ch} code={code} tone="ok" onPlay={() => player.play([tok(ch)], { keepLit: true })} />
          <CompareRow label={tr('sent')} ch={sentName(miss.seq, lang)} code={miss.seq} tone="bad" />
          {straight && <RhythmStrip ideal={code} marks={miss.marks} class="ls-rhythm" />}
          <p class="ls-tip">{txTip(ch, miss.seq, miss.marks, keyer.timing, straight)}</p>
          <div class={`ls-fb-actions${armed ? '' : ' ls-wait'}`}>
            <button
              type="button"
              class="btn"
              onClick={() => {
                if (armed) onDone(result());
              }}
            >
              {tr('next')}
            </button>
            <button
              ref={retryRef}
              type="button"
              class="btn btn-primary"
              onClick={() => {
                if (!armed) return;
                player.stop();
                keyer.reset();
                setMiss(null);
                setPhase('key');
              }}
            >
              {tr('retry')}
            </button>
          </div>
        </div>
      )}
    </Frame>
  );
}

/**
 * Ab dem dritten Fehlversuch am selben Zeichen: ein Tipp, ein Ausweg und der Rhythmus im Vergleich.
 * Der Vergleich nimmt den Platz des Papierstreifens ein, damit die Taste im Blick bleibt.
 */
const STUCK_AFTER = 3;

function Stuck({ ch, miss, keyer, onSkip }: { ch: string; miss: Miss; keyer: { mode: 'straight' | 'paddles'; timing: KeyTiming }; onSkip: () => void }) {
  const straight = keyer.mode === 'straight';
  const armed = useGuard(true);
  return (
    <div class="ls-help">
      <p class="ls-tip">{txTip(ch, miss.seq, miss.marks, keyer.timing, straight)}</p>
      <button
        type="button"
        class={`btn btn-quiet ls-help-skip${armed ? '' : ' ls-wait'}`}
        onClick={() => {
          if (armed) onSkip();
        }}
      >
        {tr('skip')}
      </button>
      {straight && <RhythmStrip ideal={CODE[ch] ?? ''} marks={miss.marks} />}
    </div>
  );
}

/* ---------- Senden: ein Wort ---------- */

function TxWord({ step, lang, onDone }: DrillProps) {
  const chars = useMemo(() => stepChars(step), [step]);
  const later = useLater();
  const [pos, setPos] = useState(0);
  const [slip, setSlip] = useState<string | null>(null);
  const [hint, setHint] = useState(false);
  const [done, setDone] = useState(false);
  const firstAt = useRef(0);
  const failed = useRef(false);
  const assisted = useRef(false);
  const hintAt = useRef(-1);

  const target = chars[Math.min(pos, chars.length - 1)];
  const code = CODE[target] ?? '';

  const [misses, setMisses] = useState(0);
  const [miss, setMiss] = useState<Miss | null>(null);
  useSay(`${tr('sendWord')}: ${step.text}`);

  /** Weiter zum nächsten Zeichen, nach einem Treffer oder wenn eines übersprungen wird. */
  const advance = () => {
    setSlip(null);
    setHint(false);
    setMisses(0);
    setMiss(null);
    if (pos + 1 >= chars.length) {
      setPos(pos + 1);
      setDone(true);
      announce(tr('wordDone', { word: step.text }));
      later(1000, () => onDone({ ok: !failed.current, counted: !assisted.current }));
    } else {
      setPos(pos + 1);
    }
  };

  const keyer = useKeyer({
    enabled: !done && !paused.value,
    onLetter: (seq, marks) => {
      const ok = seq === code;
      // Nur der erste Versuch je Buchstabe zählt; mit eingeblendetem Weg gar nicht.
      if (firstAt.current === pos) {
        firstAt.current = pos + 1;
        if (hintAt.current !== pos) recordAnswer(target, 'tx', ok);
        if (!ok) failed.current = true;
      }
      if (!ok) {
        const sent = sentName(seq, lang);
        const text = sc(sent ? tr('wordSlip', { sent: charIn(sent), ch: charIn(target) }) : tr('wordSlipNone', { ch: charIn(target) }));
        setSlip(text);
        setMiss({ seq, marks });
        setMisses(misses + 1);
        announce(text);
        return;
      }
      advance();
    },
  });

  const stuck = !done && !!miss && misses >= STUCK_AFTER;

  const toggleHint = () => {
    if (!hint) {
      if (firstAt.current === pos) {
        hintAt.current = pos;
        assisted.current = true;
      }
    }
    setHint(!hint);
  };

  return (
    <Frame
      prompt={
        <div class="ls-send">
          <div class="ls-send-word">
            <span class="ls-send-label muted">{tr('sendWord')}</span>
            <ol class="ls-word" aria-label={step.text}>
              {chars.map((c, i) => (
                <li
                  key={i}
                  class={`ls-word-ch${i < pos ? ' ls-word-done' : i === pos ? ' ls-word-cur' : ''}`}
                  aria-current={i === pos ? 'step' : undefined}
                >
                  {c}
                </li>
              ))}
              {done && (
                <li class="ls-word-check ok" aria-hidden="true">
                  <Icon name="check" />
                </li>
              )}
            </ol>
            {hint && !done && <CodeMarks code={code} />}
          </div>
          {!done && <IconButton icon="hint" variant="ring" label={hint ? tr('hintOff') : tr('hintOn')} pressed={hint} onClick={toggleHint} />}
        </div>
      }
      board={
        <Board
          lang={lang}
          cursor={done ? null : keyer.seq}
          lit={done ? prefixes(CODE[chars[chars.length - 1]] ?? '') : prefixes(keyer.seq)}
          hint={hint && !done ? code : null}
        />
      }
    >
      {!stuck && (
        <p class={`ls-slip${slip ? ' bad' : ''}`}>
          {slip ? (
            <>
              <Icon name="alert" />
              <span>{slip}</span>
            </>
          ) : (
            <span class="muted text-s">{done ? '' : tr('letterOf', { i: pos + 1, n: chars.length, ch: charName(target) })}</span>
          )}
        </p>
      )}
      {stuck && miss && (
        <Stuck
          key={misses}
          ch={target}
          miss={miss}
          keyer={keyer}
          onSkip={() => {
            failed.current = true;
            keyer.reset();
            advance();
          }}
        />
      )}
      {!(stuck && keyer.mode === 'straight') && <Tape keyer={keyer} live class="ls-tape" />}
      <MorseKey keyer={keyer} class="ls-key" />
    </Frame>
  );
}

/* ---------- Neues Zeichen ---------- */

function Intro({ ch, lang, onDone }: { ch: string; lang: Lang; onDone: (r: StepResult) => void }) {
  const code = CODE[ch] ?? '';
  const player = usePlayer();
  const later = useLater();
  const [phase, setPhase] = useState<'listen' | 'key' | 'ok'>('listen');
  const [slip, setSlip] = useState<string | null>(null);
  const [misses, setMisses] = useState(0);
  const [miss, setMiss] = useState<Miss | null>(null);
  const turnRef = useRef<HTMLButtonElement>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  useSay(tr('introSay', { ch: charName(ch) }));

  useEffect(() => {
    // Wer sofort „Jetzt du“ wählt, tastet ohne nachgereichten Ton.
    later(500, () => {
      if (phaseRef.current === 'listen') player.play([tok(ch)], { keepLit: true });
    });
    turnRef.current?.focus({ preventScroll: true });
  }, []);

  const keyer = useKeyer({
    enabled: phase === 'key' && !paused.value,
    onLetter: (seq, marks) => {
      if (seq === code) {
        setSlip(null);
        setMiss(null);
        setPhase('ok');
        fx('ok');
        announce(tr('right'));
        later(900, () => onDone({ ok: true }));
        return;
      }
      const sent = sentName(seq, lang);
      const text = sc(sent ? tr('introSlip', { sent: charIn(sent) }) : tr('introSlipNone'));
      setSlip(text);
      setMiss({ seq, marks });
      setMisses(misses + 1);
      announce(text);
    },
  });

  const stuck = phase === 'key' && !!miss && misses >= STUCK_AFTER;

  // Zeichen jenseits des vierten Rings (Ziffern, Satzzeichen): Die Karte reicht nur bis dorthin.
  let task = tr('keyOnce', { ch: charIn(ch) });
  if (code.length > boardDepth.value) {
    const via = decode(code.slice(0, 4), lang);
    const tail = code.slice(4);
    const rest =
      tail.length === 1 ? tr(tail === '-' ? 'rest1Dah' : 'rest1Dit') : tr('restAnd', { a: symName(tail[0]), b: symName(tail[1]) });
    task = via ? tr('keyOnceVia', { ch: charIn(ch), via, rest }) : tr('keyOnceFar', { ch: charIn(ch), rest });
  }

  return (
    <Frame
      prompt={
        <div class="ls-intro">
          <div class="ls-intro-glyph">
            <span class="ls-new text-s">{tr('newChar')}</span>
            <Glyph ch={ch} class={phase === 'ok' ? 'ok' : undefined} />
          </div>
          <div class="ls-intro-info">
            <CodeMarks code={code} size={code.length > 5 ? 'm' : 'l'} active={player.playing && player.symbol >= 0 ? player.symbol : undefined} />
            <span class="ls-didah">{didah(code)}</span>
            {settings.value.mnemonics && <Mnemonic ch={ch} lang={lang} />}
            {settings.value.mnemonics && (ch === 'E' || ch === 'T') && <span class="ls-mn-rule muted text-s">{tr(settings.value.routeMnemonics && lang === 'de' ? 'mnRuleRoute' : 'mnRule')}</span>}
          </div>
        </div>
      }
      board={
        phase === 'listen' ? (
          <Board lang={lang} lit={player.lit} sounding={player.sounding} />
        ) : (
          <Board
            lang={lang}
            cursor={phase === 'key' ? keyer.seq : null}
            lit={phase === 'ok' ? prefixes(code) : prefixes(keyer.seq)}
            hint={phase === 'key' ? code : null}
            marks={phase === 'ok' ? { [ch]: 'ok' } : undefined}
          />
        )
      }
    >
      {phase === 'listen' ? (
        <div class="ls-fb-actions">
          <button
            type="button"
            class="btn"
            onClick={() => {
              audio.wake();
              player.play([tok(ch)], { keepLit: true });
            }}
          >
            <Icon name="play" />
            {tr('listen')}
          </button>
          <button
            ref={turnRef}
            type="button"
            class="btn btn-primary"
            onClick={() => {
              audio.wake();
              player.stop();
              setPhase('key');
            }}
          >
            {tr('yourTurn')}
          </button>
        </div>
      ) : (
        <>
          {stuck && miss ? (
            <Stuck key={misses} ch={ch} miss={miss} keyer={keyer} onSkip={() => onDone({ ok: false })} />
          ) : (
          <p class={`ls-slip${slip ? ' bad' : phase === 'ok' ? ' ok' : ''}`}>
            {slip ? (
              <>
                <Icon name="cross" />
                <span>{slip}</span>
              </>
            ) : phase === 'ok' ? (
              <>
                <Icon name="check" />
                <span>{tr('right')}</span>
              </>
            ) : (
              <span>{task}</span>
            )}
          </p>
          )}
          {!(stuck && keyer.mode === 'straight') && <Tape keyer={keyer} live class="ls-tape" />}
          <MorseKey keyer={keyer} class="ls-key" />
        </>
      )}
    </Frame>
  );
}

/* ---------- Grundlagen: vier Mitmach-Seiten ---------- */

function Task({ done, children }: { done: boolean; children: ComponentChildren }) {
  return (
    <li class={`ls-task${done ? ' ls-task-done' : ''}`}>
      <span class="ls-task-box" aria-hidden="true">
        {done && <Icon name="check" />}
      </span>
      <span>{children}</span>
      <span class="sr-only">{done ? tr('done') : tr('open')}</span>
    </li>
  );
}

function InfoHead({ title, text }: { title: string; text: string }) {
  useSay(`${title}. ${text}`);
  return (
    <div class="ls-info">
      <h2 class="ls-info-title">{title}</h2>
      <p class="ls-info-text">{text}</p>
    </div>
  );
}

/**
 * noFocus: solange daneben noch getastet wird, bleibt der Fokus bei der Taste (sonst drückte die Leertaste „Weiter“).
 * guard: die Schaltfläche erscheint an der Stelle der Taste und nimmt deshalb kurz nichts an.
 */
function NextButton({ ready, onClick, noFocus, guard }: { ready: boolean; onClick: () => void; noFocus?: boolean; guard?: boolean }) {
  const ref = useFocusWhen<HTMLButtonElement>(ready && !noFocus);
  const armed = useGuard(ready && !!guard) || !guard;
  return (
    <button
      ref={ref}
      type="button"
      class={`btn btn-block${ready ? ' btn-primary' : ' btn-quiet'}${armed ? '' : ' ls-wait'}`}
      onClick={() => {
        if (armed) onClick();
      }}
    >
      {tr('next')}
    </button>
  );
}

function InfoSos({ lang, onDone }: { lang: Lang; onDone: () => void }) {
  const player = usePlayer();
  const later = useLater();
  const [heard, setHeard] = useState(false);
  const tokens = useMemo(() => ['S', 'O', 'S'].map(tok), []);
  const play = () => {
    audio.wake();
    player.play(tokens, { keepLit: true, onDone: () => setHeard(true) });
  };
  useEffect(() => {
    later(700, play);
  }, []);
  return (
    <Frame prompt={<InfoHead title={tr('sosTitle')} text={tr('sosText')} />} board={<Board lang={lang} lit={player.lit} sounding={player.sounding} />}>
      <ol class="ls-cells" aria-label="SOS">
        {tokens.map((t, i) => (
          <li key={i} class={`ls-cell${player.token === i ? ' ls-cell-on' : ''}`}>
            <span class="ls-cell-ch">{t.ch}</span>
            <CodeMarks code={t.code ?? ''} size="s" active={player.token === i && player.symbol >= 0 ? player.symbol : undefined} />
          </li>
        ))}
      </ol>
      <div class="ls-fb-actions ls-fb-actions-lead">
        <button type="button" class={`btn${heard ? '' : ' btn-primary'}`} onClick={play}>
          <Icon name={heard ? 'replay' : 'play'} />
          {tr('sosPlay')}
        </button>
        <NextButton ready={heard} onClick={onDone} />
      </div>
    </Frame>
  );
}

function InfoDitDah({ lang, onDone }: { lang: Lang; onDone: () => void }) {
  const [dit, setDit] = useState(false);
  const [dah, setDah] = useState(false);
  const keyer = useKeyer({
    enabled: !paused.value,
    onSymbol: (sym) => {
      if (sym === '.') setDit(true);
      else setDah(true);
    },
    onLetter: () => undefined,
  });
  const paddles = keyer.mode === 'paddles';
  const ready = dit && dah;
  useEffect(() => {
    if (ready) announce(tr('done'));
  }, [ready]);
  return (
    <Frame
      prompt={<InfoHead title={tr('ditdahTitle')} text={paddles ? tr('ditdahTextPaddles') : tr('ditdahText')} />}
      board={<Board lang={lang} cursor={keyer.seq} lit={prefixes(keyer.seq)} />}
    >
      <ul class="ls-tasks">
        <Task done={dit}>
          <CodeMarks code="." /> {paddles ? tr('taskDitPaddles') : tr('taskDit')}
        </Task>
        <Task done={dah}>
          <CodeMarks code="-" /> {paddles ? tr('taskDahPaddles') : tr('taskDah')}
        </Task>
      </ul>
      <MorseKey keyer={keyer} noCaption class="ls-key" />
      <NextButton ready={ready} onClick={onDone} noFocus />
    </Frame>
  );
}

function InfoRoute({ lang, onDone }: { lang: Lang; onDone: () => void }) {
  const player = usePlayer();
  const [got, setGot] = useState<string[]>([]);
  const want = got.includes('E') ? (got.includes('T') ? null : 'T') : 'E';
  const enabled = useMemo(() => new Set(['E', 'T']), []);
  const pick = (ch: string) => {
    audio.wake();
    player.play([tok(ch)], { keepLit: true });
    if (ch === want) {
      setGot([...got, ch]);
      announce(tr('tapChWhy', { ch, why: ch === 'E' ? whyE() : whyT() }));
    }
  };
  const marks: Record<string, 'ok' | 'bad'> = {};
  got.forEach((c) => (marks[c] = 'ok'));
  return (
    <Frame
      prompt={<InfoHead title={tr('routeTitle')} text={tr(settings.value.map === 'card' ? 'routeTextCard' : 'routeText')} />}
      board={
        <Board
          lang={lang}
          lit={player.lit}
          sounding={player.sounding}
          enabled={enabled}
          hint={want ? CODE[want] : null}
          marks={marks}
          onPick={pick}
        />
      }
    >
      <ul class="ls-tasks">
        <Task done={got.includes('E')}>{got.includes('E') ? tr('tapChWhy', { ch: 'E', why: whyE() }) : tr('tapCh', { ch: 'E' })}</Task>
        <Task done={got.includes('T')}>{got.includes('T') ? tr('tapChWhy', { ch: 'T', why: whyT() }) : tr('tapCh', { ch: 'T' })}</Task>
      </ul>
      <NextButton ready={!want} onClick={onDone} />
    </Frame>
  );
}

function InfoGap({ lang, onDone }: { lang: Lang; onDone: () => void }) {
  const [got, setGot] = useState(0);
  const [slip, setSlip] = useState<string | null>(null);
  const want = got === 0 ? '.' : '-';
  const keyer = useKeyer({
    enabled: got < 2 && !paused.value,
    onLetter: (seq) => {
      if (seq === want) {
        setSlip(null);
        setGot(got + 1);
        announce(got === 1 ? tr('gapDone') : tr('done'));
        return;
      }
      const sent = sentName(seq, lang);
      const text = sent ? tr('gapSlip', { sent: charName(sent) }) : tr('gapSlipNone');
      setSlip(text);
      announce(text);
    },
  });
  const paddles = keyer.mode === 'paddles';
  return (
    <Frame
      prompt={<InfoHead title={tr('gapTitle')} text={paddles ? tr('gapTextPaddles') : tr('gapText')} />}
      board={<Board lang={lang} cursor={got < 2 ? keyer.seq : null} lit={got >= 2 ? ['-'] : prefixes(keyer.seq)} hint={got < 2 ? want : null} />}
    >
      <ul class="ls-tasks">
        <Task done={got > 0}>{tr('gapE')}</Task>
        <Task done={got > 1}>{tr('gapT')}</Task>
      </ul>
      {(slip || got >= 2) && (
        <p class={`ls-slip ${slip ? 'bad' : 'ok'}`}>
          <Icon name={slip ? 'alert' : 'check'} />
          <span>{slip ?? tr('gapDone')}</span>
        </p>
      )}
      <Tape keyer={keyer} live class="ls-tape" />
      {got < 2 ? <MorseKey keyer={keyer} noCaption class="ls-key" /> : <NextButton ready onClick={onDone} guard />}
    </Frame>
  );
}

/* ---------- Auswertung ---------- */

interface SummaryData {
  kind: 'lesson' | 'practice';
  basics: boolean;
  total: number;
  right: number;
  acc: number;
  stars: number;
  chars: string[];
  pairs: { a: string; b: string; count: number }[];
}

function Summary({ data, onClose, onNext, onAgain }: { data: SummaryData; onClose: () => void; onNext?: (() => void) | null; onAgain?: (() => void) | null }) {
  const player = usePlayer();
  const mainRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    mainRef.current?.focus({ preventScroll: true });
    const pct = Math.round(data.acc * 100);
    announce(data.total ? `${tr('sumAcc')}: ${tr('pct', { p: pct })}` : tr('sumDone'));
  }, []);
  const title =
    data.kind === 'practice' ? tr('sumPractice') : data.basics ? tr('sumDone') : data.stars === 3 ? tr('sumGreat') : data.stars === 2 ? tr('sumGood') : tr('sumDone');
  const chars = [...data.chars].sort((a, b) => mastery(a) - mastery(b));
  const primary = onNext ?? onAgain ?? null;
  return (
    <div class="ls-sum">
      <div class="ls-sum-in">
        <div class="ls-sum-head">
          {data.kind === 'lesson' && <Stars n={data.stars} class="ls-stars-l" />}
          <h2 class="ls-sum-title">{title}</h2>
          {data.total > 0 ? (
            <p class="ls-sum-acc">
              <span class="ls-sum-pct">{tr('pct', { p: Math.round(data.acc * 100) })}</span>
              <span class="muted">
                {tr('sumAcc')}, {tr('sumAccOf', { k: data.right, n: data.total })}
              </span>
            </p>
          ) : (
            data.basics && <p class="muted ls-sum-text">{tr('sumBasics')}</p>
          )}
        </div>

        {chars.length > 0 && (
          <section class="ls-sum-sec">
            <h3>{tr('sumChars')}</h3>
            <p class="muted text-s">{tr('sumCharsHint')}</p>
            <div class="ls-charrow">
              {chars.map((c) => (
                <CharButton key={c} ch={c} player={player} />
              ))}
            </div>
          </section>
        )}

        {data.pairs.length > 0 && (
          <section class="ls-sum-sec">
            <h3>{tr('sumConf')}</h3>
            <p class="muted text-s">{tr('sumConfHint')}</p>
            <ConfusionList pairs={data.pairs} player={player} />
          </section>
        )}

        <div class="ls-sum-actions">
          {primary ? (
            <>
              <button ref={mainRef} type="button" class="btn btn-primary btn-l btn-block" onClick={primary}>
                {onNext ? tr('sumNext') : tr('sumAgain')}
              </button>
              <button type="button" class="btn btn-block" onClick={onClose}>
                {tr('sumFinish')}
              </button>
            </>
          ) : (
            <button ref={mainRef} type="button" class="btn btn-primary btn-l btn-block" onClick={onClose}>
              {tr('sumFinish')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------- Der Ablauf ---------- */

/** Testschalter (tests/e2e.mjs setzt ihn im localStorage); ohne ihn steht die Lösung nie im DOM. */
const TEST_HOOKS = (() => {
  if (import.meta.env.DEV) return true;
  try {
    return localStorage.getItem('morsepath.e2e') === '1';
  } catch {
    return false;
  }
})();

/**
 * Ein eigener Eintrag im Browserverlauf, solange ein Ablauf offen ist. „Zurück“ verbraucht ihn und
 * meldet sich beim Ablauf; schließt der Ablauf auf normalem Weg, wird der Eintrag wieder entfernt.
 * Auf Modulebene, weil beim Wechsel zur nächsten Lektion ein Ablauf endet und sofort der nächste beginnt.
 */
export const backTrap = (() => {
  let onBack: (() => void) | null = null;
  let entry = false;
  let skip = 0;
  let listening = false;
  const push = () => {
    try {
      history.pushState({ ...(history.state ?? {}), mpRunner: true }, '');
      entry = true;
    } catch {
      entry = false;
    }
  };
  const listen = () => {
    if (listening) return;
    listening = true;
    window.addEventListener('popstate', () => {
      if (skip > 0) {
        skip--;
        return;
      }
      if (!entry) return;
      entry = false;
      onBack?.();
    });
  };
  return {
    enter(fn: () => void) {
      listen();
      onBack = fn;
      if (!entry) push();
    },
    /** Der Ablauf bleibt nach „Zurück“ offen (Rückfrage): Der Eintrag wird neu angelegt. */
    rearm() {
      if (onBack && !entry) push();
    },
    leave() {
      onBack = null;
      // Erst nach dem Umbau prüfen: Startet gleich der nächste Ablauf, übernimmt er den Eintrag.
      window.setTimeout(() => {
        if (onBack || !entry) return;
        entry = false;
        skip++;
        history.back();
      }, 0);
    },
  };
})();

export interface RunnerProps {
  kind: 'lesson' | 'practice';
  /** Bei Lektionen: wird am Ende als abgeschlossen verbucht */
  lessonId?: string;
  title: string;
  steps: Step[];
  /** Zeichen, die als Antwort zur Wahl stehen */
  pool: string[];
  onClose: () => void;
  /** Lektion: die nächste starten */
  onNext?: (() => void) | null;
  /** Üben: noch eine Runde */
  onAgain?: (() => void) | null;
}

interface Item {
  key: number;
  step: Step;
  again?: boolean;
}

interface Tally {
  total: number;
  right: number;
  chars: string[];
  pairs: Map<string, number>;
}

/** Wiederholung eines verpatzten Schritts: ein paar Schritte später, aber vor dem Abschlusswort. */
function requeue(queue: Item[], idx: number, key: number): Item[] {
  const item = queue[idx];
  if (item.again || idx === queue.length - 1) return queue;
  const last = queue[queue.length - 1].step;
  const end = last.kind !== 'info' && last.kind !== 'intro' && last.finale ? queue.length - 1 : queue.length;
  const at = Math.min(idx + 4, end);
  const next = [...queue];
  next.splice(at, 0, { key, step: item.step, again: true });
  return next;
}

export function LessonRunner(props: RunnerProps) {
  const { kind, lessonId, title, steps, onClose, onNext, onAgain } = props;
  const lang = settings.value.lang;
  const [state, setState] = useState<{ queue: Item[]; idx: number }>(() => ({ queue: steps.map((step, key) => ({ key, step })), idx: 0 }));
  const [summary, setSummary] = useState<SummaryData | null>(null);
  const [confirm, setConfirm] = useState(false);
  const tally = useRef<Tally>({ total: 0, right: 0, chars: [], pairs: new Map() });
  const nextKey = useRef(steps.length);

  // Die Antwortauswahl enthält sicher alle Zeichen, die in den Schritten vorkommen.
  const pool = useMemo(() => {
    const out = [...props.pool];
    for (const s of steps) for (const c of stepChars(s)) if (!out.includes(c)) out.push(c);
    return out;
  }, [props.pool, steps]);

  // Kommen Ziffern oder Satzzeichen vor, bekommt die Karte für den ganzen Ablauf die äußeren Ringe.
  const depth = useMemo(() => depthFor(pool), [pool]);
  useLayoutEffect(() => {
    boardDepth.value = depth;
    return () => {
      boardDepth.value = 4;
    };
  }, [depth]);

  // Solange der Ablauf offen ist, ruht die App dahinter.
  useEffect(() => {
    const app = document.getElementById('app');
    const root = document.documentElement;
    const before = root.style.overflow;
    app?.setAttribute('inert', '');
    root.style.overflow = 'hidden';
    liveText.value = '';
    return () => {
      app?.removeAttribute('inert');
      root.style.overflow = before;
    };
  }, []);

  const finish = (key: number, r: StepResult) => {
    const { queue, idx } = state;
    const item = queue[idx];
    if (!item || item.key !== key || summary) return;
    const t = tally.current;
    const drill = item.step.kind === 'rx' || item.step.kind === 'tx';
    let nextQueue = queue;
    if (drill) {
      for (const c of stepChars(item.step)) if (!t.chars.includes(c)) t.chars.push(c);
      for (const [a, b] of r.pairs ?? []) {
        const [x, y] = [a, b].sort();
        t.pairs.set(`${x}>${y}`, (t.pairs.get(`${x}>${y}`) ?? 0) + 1);
      }
      if (!item.again) {
        if (r.counted !== false) {
          t.total++;
          if (r.ok) t.right++;
        }
        if (!r.ok) nextQueue = requeue(queue, idx, nextKey.current++);
      }
    } else if (item.step.kind === 'intro' && !t.chars.includes(item.step.ch)) {
      t.chars.push(item.step.ch);
    }
    if (idx + 1 < nextQueue.length) {
      setState({ queue: nextQueue, idx: idx + 1 });
      return;
    }
    const acc = t.total ? t.right / t.total : 1;
    const stars = kind === 'lesson' && lessonId ? completeLesson(lessonId, acc) : 0;
    fx('done');
    setSummary({
      kind,
      basics: t.total === 0 && t.chars.length === 0,
      total: t.total,
      right: t.right,
      acc,
      stars,
      chars: t.chars,
      pairs: [...t.pairs.entries()]
        .map(([k, count]) => ({ a: k.split('>')[0], b: k.split('>')[1], count }))
        .sort((p, q) => q.count - p.count),
    });
  };

  const { queue, idx } = state;
  const item = queue[idx];
  const frac = summary ? 1 : queue.length ? idx / queue.length : 0;
  const askClose = () => {
    if (summary || idx === 0) onClose();
    else setConfirm(true);
  };
  const askRef = useRef(askClose);
  askRef.current = askClose;

  // Rückfrage offen: Die Taste ruht, ein angefangenes Zeichen verfällt.
  useEffect(() => {
    paused.value = confirm;
    return () => {
      paused.value = false;
    };
  }, [confirm]);

  // Esc und die Zurück-Geste (Android) schließen wie der Schließen-Knopf, mit Rückfrage.
  // Solange die Rückfrage offen ist, übernimmt deren <dialog> beides selbst.
  useEffect(() => {
    if (confirm) return;
    const CW = (window as unknown as { CloseWatcher?: new () => { onclose: (() => void) | null; destroy: () => void } }).CloseWatcher;
    if (typeof CW === 'function') {
      try {
        const watcher = new CW();
        watcher.onclose = () => askRef.current();
        return () => watcher.destroy();
      } catch {
        // Ohne CloseWatcher bleibt die Esc-Taste unten.
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      askRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirm]);

  // Zurück im Browserverlauf verlässt nicht die App, sondern landet bei derselben Rückfrage.
  useEffect(() => {
    backTrap.enter(() => askRef.current());
    return () => backTrap.leave();
  }, []);
  useEffect(() => {
    if (confirm) backTrap.rearm();
  }, [confirm]);

  let body: ComponentChildren = null;
  if (summary) {
    body = <Summary data={summary} onClose={onClose} onNext={onNext} onAgain={onAgain} />;
  } else if (item) {
    const step = item.step;
    const done = (r: StepResult) => finish(item.key, r);
    const info = () => finish(item.key, { ok: true, counted: false });
    if (step.kind === 'info') {
      body =
        step.id === 'sos' ? (
          <InfoSos key={item.key} lang={lang} onDone={info} />
        ) : step.id === 'ditdah' ? (
          <InfoDitDah key={item.key} lang={lang} onDone={info} />
        ) : step.id === 'route' ? (
          <InfoRoute key={item.key} lang={lang} onDone={info} />
        ) : (
          <InfoGap key={item.key} lang={lang} onDone={info} />
        );
    } else if (step.kind === 'intro') {
      body = <Intro key={item.key} ch={step.ch} lang={lang} onDone={info} />;
    } else if (step.kind === 'rx') {
      body =
        step.unit === 'char' ? (
          <RxChar key={item.key} step={step} lang={lang} pool={pool} onDone={done} />
        ) : (
          <RxWord key={item.key} step={step} lang={lang} pool={pool} onDone={done} />
        );
    } else {
      body =
        step.unit === 'char' ? (
          <TxChar key={item.key} step={step} lang={lang} pool={pool} onDone={done} />
        ) : (
          <TxWord key={item.key} step={step} lang={lang} pool={pool} onDone={done} />
        );
    }
  }

  // Kennung des Schritts für automatische Durchläufe: in der Entwicklung und wenn der Testschalter gesetzt ist.
  const stepTag = TEST_HOOKS && item && !summary ? JSON.stringify(item.step) : undefined;

  return createPortal(
    <div class="ls" role="dialog" aria-modal="true" aria-label={title}>
      <header class="ls-head">
        <IconButton icon="close" label={tr('close')} onClick={askClose} />
        <div
          class="ls-bar"
          role="progressbar"
          aria-label={tr('progress')}
          aria-valuemin={0}
          aria-valuemax={queue.length}
          aria-valuenow={summary ? queue.length : idx}
          aria-valuetext={tr('stepOf', { i: Math.min(idx + 1, queue.length), n: queue.length })}
        >
          <span class="ls-bar-fill" style={{ transform: `scaleX(${frac.toFixed(4)})` }} />
        </div>
        <span class="ls-title text-s muted">{title}</span>
      </header>
      <main class="ls-main" data-step={stepTag} data-step-key={stepTag ? item?.key : undefined}>
        {body}
      </main>
      <div class="sr-only" aria-live="polite" aria-atomic="true">
        {liveText.value}
      </div>
      <Sheet open={confirm} onClose={() => setConfirm(false)} title={tr('quitTitle')}>
        <div class="stack">
          <p>{kind === 'lesson' ? tr('quitText') : tr('quitTextPractice')}</p>
          <div class="ls-fb-actions">
            <button type="button" class="btn" onClick={onClose}>
              {tr('quitLeave')}
            </button>
            <button type="button" class="btn btn-primary" onClick={() => setConfirm(false)}>
              {tr('quitStay')}
            </button>
          </div>
        </div>
      </Sheet>
    </div>,
    document.body,
  );
}
