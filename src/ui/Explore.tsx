/** Die Karte: Buchstaben antippen, Text abspielen, selbst morsen und dem Weg durch den Baum zusehen. */

import { signal } from '@preact/signals';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import '../styles/explore.css';
import { audio } from '../core/audio';
import { CODE, decode, depthFor, didah, prefixes, tokenize, type Token } from '../core/morse';
import { mnemonic } from '../core/mnemonics';
import { progress, settings } from '../core/store';
import { strings } from '../i18n';
import { Board } from './Board';
import { CodeMarks } from './CodeMarks';
import { useKeyer, usePlayer } from './hooks';
import { Icon, IconButton, Segmented } from './kit';
import { charName } from './Lesson';
import { MorseKey } from './MorseKey';
import { settingsOpen } from './Settings';
import { tab } from './shell';
import { NO_CHAR, Tape } from './Tape';

const tr = strings({
  heading: ['Karte des Morse-Baums', 'Map of the Morse tree'],
  invite: [
    'Tippe einen Buchstaben an und hör dir an, welchen Weg er nimmt.',
    'Tap a letter and hear the route it takes.',
  ],
  startCourse: ['Kurs starten', 'Start course'],
  tools: ['Werkzeug', 'Tool'],
  toolPlay: ['Text abspielen', 'Play text'],
  toolKey: ['Selbst morsen', 'Key it yourself'],
  textLabel: ['Text zum Abspielen', 'Text to play'],
  textPlaceholder: ['Wort oder Satz', 'Word or sentence'],
  play: ['Abspielen', 'Play'],
  stop: ['Anhalten', 'Stop'],
  replay: ['{ch} noch einmal anhören', 'Hear {ch} again'],
  skipped: ['Zeichen ohne Morsecode werden übersprungen.', 'Characters without a Morse code are skipped.'],
  emptyText: ['Schreib etwas, dann kannst du es hören.', 'Type something to hear it.'],
  mnemonic: ['Merkwort', 'Mnemonic'],
  noLetter: ['kein Zeichen', 'no character'],
  keyHint: [
    'Jeder Punkt und jeder Strich führt dich einen Schritt weiter durch den Baum. Nach einer kurzen Pause steht der Buchstabe fest.',
    'Every dot and dash takes you one step further through the tree. After a short pause the letter is settled.',
  ],
  decoded: ['Dein Text', 'Your text'],
  clear: ['Leeren', 'Clear'],
  onRoute: ['Unterwegs zu', 'On the way to'],
  legend: ['So liest du die Karte', 'How to read the map'],
  legDit: ['Ein Kreis ist ein Punkt, gesprochen „dit“: ein kurzer Ton.', 'A circle is a dot, spoken "dit": a short tone.'],
  legDah: ['Ein Balken ist ein Strich, gesprochen „dah“: dreimal so lang.', 'A bar is a dash, spoken "dah": three times as long.'],
  legFirst: [
    'Los geht es an der Antenne in der Mitte. Im ersten Schritt führt ein Punkt nach links und ein Strich nach rechts.',
    'You start at the antenna in the centre. For the first symbol a dot goes left and a dash goes right.',
  ],
  legNext: ['In jedem weiteren Schritt führt ein Punkt nach oben und ein Strich nach unten.', 'For every further symbol a dot goes up and a dash goes down.'],
  legFirstCard: [
    'Los geht es an der Antenne oben in der Mitte. Punkte laufen nach rechts los, Striche nach links.',
    'You start at the antenna at the top centre. Dots set off to the right, dashes to the left.',
  ],
  legNextCard: [
    'Rechts führt jeder weitere Punkt nach rechts und ein Strich nach unten. Links ist es gespiegelt: Strich nach links, Punkt nach unten.',
    'On the right every further dot goes right and a dash goes down. The left side is mirrored: dash goes left, dot goes down.',
  ],
  legMirror: [
    'Tauschst du Punkte und Striche, landest du beim Spiegelbild auf der anderen Seite: A liegt gegenüber von N, U gegenüber von G.',
    'Swap dots and dashes and you land on the mirror image on the other side: A sits opposite N, U opposite G.',
  ],
  legRing: [
    'Der Ring verrät, aus wie vielen Punkten und Strichen ein Buchstabe besteht. Häufige Buchstaben liegen innen.',
    'The ring tells you how many symbols a letter has. Common letters sit near the centre.',
  ],
});

type Tool = 'play' | 'key';

// Bleibt erhalten, wenn man zwischen den Bereichen wechselt.
const tool = signal<Tool>('play');
const text = signal('SOS');
const keyed = signal('');
let poweredUp = false;

/** Richtungspfeile für die Legende. */
function Arrows({ dir }: { dir: 'lr' | 'ud' | 'ring' | 'rd' | 'rl' }) {
  return (
    <svg class="ex-leg-svg" viewBox="0 0 40 24" aria-hidden="true" focusable="false">
      {dir === 'lr' && (
        <>
          <path class="ex-leg-dit" d="M17 12H5M9 8l-4 4 4 4" />
          <path class="ex-leg-dah" d="M23 12h12M31 8l4 4-4 4" />
          <circle class="ex-leg-mast" cx="20" cy="12" r="2" />
        </>
      )}
      {dir === 'ud' && (
        <>
          <path class="ex-leg-dit" d="M13 20V4M9 8l4-4 4 4" />
          <path class="ex-leg-dah" d="M27 4v16M23 16l4 4 4-4" />
        </>
      )}
      {dir === 'rl' && (
        <>
          <path class="ex-leg-dah" d="M17 12H5M9 8l-4 4 4 4" />
          <path class="ex-leg-dit" d="M23 12h12M31 8l4 4-4 4" />
          <circle class="ex-leg-mast" cx="20" cy="12" r="2" />
        </>
      )}
      {dir === 'rd' && (
        <>
          <path class="ex-leg-dit" d="M8 6h16M20 2l4 4-4 4" />
          <path class="ex-leg-dah" d="M30 6v14M26 16l4 4 4-4" />
          <circle class="ex-leg-mast" cx="6" cy="6" r="2" />
        </>
      )}
      {dir === 'ring' && (
        <>
          <circle class="ex-leg-ring" cx="20" cy="12" r="10" />
          <circle class="ex-leg-ring" cx="20" cy="12" r="5.5" />
          <circle class="ex-leg-mast" cx="20" cy="12" r="1.6" />
        </>
      )}
    </svg>
  );
}

function Legend() {
  const card = settings.value.map === 'card';
  return (
    <section class="ex-legend" aria-labelledby="ex-legend-title">
      <h2 class="ex-legend-title" id="ex-legend-title">
        {tr('legend')}
      </h2>
      <ul class="ex-leg-list">
        <li class="ex-leg-item">
          <span class="ex-leg-fig">
            <CodeMarks code="." size="l" />
          </span>
          <span>{tr('legDit')}</span>
        </li>
        <li class="ex-leg-item">
          <span class="ex-leg-fig">
            <CodeMarks code="-" size="l" />
          </span>
          <span>{tr('legDah')}</span>
        </li>
        <li class="ex-leg-item">
          <span class="ex-leg-fig">
            <Arrows dir={card ? 'rl' : 'lr'} />
          </span>
          <span>{tr(card ? 'legFirstCard' : 'legFirst')}</span>
        </li>
        <li class="ex-leg-item">
          <span class="ex-leg-fig">
            <Arrows dir={card ? 'rd' : 'ud'} />
          </span>
          <span>{tr(card ? 'legNextCard' : 'legNext')}</span>
        </li>
        <li class="ex-leg-item">
          <span class="ex-leg-fig">
            <Arrows dir={card ? 'rl' : 'ring'} />
          </span>
          <span>{tr(card ? 'legMirror' : 'legRing')}</span>
        </li>
      </ul>
    </section>
  );
}

/** Der große Buchstabe mit Zeichen, Sprechrhythmus und Merkwort. */
function Detail({ ch, code, symbol, onReplay, compact }: { ch: string; code: string; symbol: number; onReplay?: () => void; compact?: boolean }) {
  const s = settings.value;
  const syllables = s.mnemonics ? mnemonic(ch, s.lang, s.routeMnemonics) : null;
  // Satzzeichen tragen ihren Namen, sonst liest sich ein einzelner Punkt wie eine Morsemarke.
  const name = charName(ch);
  return (
    <div class={`ex-detail${compact ? ' ex-detail-compact' : ''}`}>
      <span class={`ex-big${ch.length > 1 ? ' ex-big-s' : ''}${name !== ch ? ' ex-big-cap' : ''}`} aria-hidden={name !== ch ? 'true' : undefined}>
        {ch}
      </span>
      <div class="ex-detail-body">
        {name !== ch && <span class="ex-charname">{name}</span>}
        <div class="ex-detail-code">
          <CodeMarks code={code} size="l" active={symbol >= 0 ? symbol : undefined} />
          <span class="ex-didah">{didah(code)}</span>
        </div>
        {syllables && (
          <p class="ex-mnemo">
            <span class="ex-mnemo-label">{tr('mnemonic')}</span>
            <span class="ex-mnemo-word">
              {syllables.map((syl, i) => (
                <span key={i} class={code[i] === '-' ? 'ex-syl-dah' : 'ex-syl-dit'}>
                  {syl}
                </span>
              ))}
            </span>
          </p>
        )}
      </div>
      {onReplay && <IconButton icon="replay" label={tr('replay', { ch: name })} variant="ring" onClick={onReplay} />}
    </div>
  );
}

export function Explore() {
  const s = settings.value;
  const lang = s.lang;
  const player = usePlayer();
  const [picked, setPicked] = useState<string | null>(null);
  const [mode, setMode] = useState<'char' | 'text'>('char');
  const [flash, setFlash] = useState('');
  const flashTimer = useRef(0);
  const [power] = useState(() => {
    const first = !poweredUp;
    poweredUp = true;
    return first;
  });
  const active = tool.value;
  const tokens = useMemo(() => tokenize(text.value, lang), [text.value, lang]);
  const playable = tokens.some((t) => t.code);
  const skipped = tokens.some((t) => !t.space && !t.code);
  const textPlaying = player.playing && mode === 'text';

  // Ein Sprachwechsel zerlegt den Text neu (Ü wird zu UE); eine laufende Wiedergabe passte dann nicht mehr zu den Feldern.
  const firstLang = useRef(true);
  useEffect(() => {
    if (firstLang.current) {
      firstLang.current = false;
      return;
    }
    player.stop();
  }, [lang]);

  const keyer = useKeyer({
    enabled: active === 'key' && !settingsOpen.value,
    onSymbol: () => {
      window.clearTimeout(flashTimer.current);
      setFlash('');
      setPicked(null);
      if (player.playing || player.lit.length) player.stop();
    },
    onLetter: (seq) => {
      keyed.value = (keyed.value + (decode(seq, settings.value.lang) ?? NO_CHAR)).slice(-60);
      // Der fertige Buchstabe leuchtet noch einen Moment nach.
      setFlash(seq);
      window.clearTimeout(flashTimer.current);
      flashTimer.current = window.setTimeout(() => setFlash(''), 900);
    },
    onWord: () => {
      if (keyed.value && !keyed.value.endsWith(' ')) keyed.value += ' ';
    },
  });
  useEffect(() => () => window.clearTimeout(flashTimer.current), []);

  const playChar = (ch: string) => {
    const code = CODE[ch];
    if (!code) return;
    audio.wake();
    setMode('char');
    setPicked(ch);
    player.play([{ ch, code }], { keepLit: true });
  };
  const toggleText = () => {
    if (textPlaying) {
      player.stop();
      return;
    }
    if (!playable) return;
    audio.wake();
    setPicked(null);
    setMode('text');
    player.play(tokens);
  };
  const setTool = (t: Tool) => {
    player.stop();
    setPicked(null);
    tool.value = t;
  };

  const current: Token | null = textPlaying && player.token >= 0 ? (tokens[player.token] ?? null) : null;
  const shownCh = current?.code ? current.ch : picked;
  const keying = active === 'key' && (keyer.seq !== '' || keyer.down);
  const candidate = keyer.seq ? decode(keyer.seq, lang) : null;

  // Die Karte zeigt entweder die Wiedergabe oder den eigenen Weg beim Tasten.
  const lit = keying ? prefixes(keyer.seq) : flash ? prefixes(flash) : player.lit;
  const cursor = active === 'key' && !shownCh ? (keyer.seq || (flash ? null : '')) : null;
  const noCourseYet = Object.keys(progress.value.lessons).length === 0;

  return (
    <div class={`ex ex-tool-${active}${active === 'key' ? ` ex-km-${settings.value.keyMode}` : ''}`}>
      <h2 class="sr-only">{tr('heading')}</h2>
      <div class="ex-stage">
        <div class="ex-board">
          <Board
            lang={lang}
            lit={lit}
            sounding={keying ? null : player.sounding}
            cursor={cursor}
            depth={active === 'play' ? depthFor(tokens.map((t) => t.ch)) : 4}
            onPick={(ch) => playChar(ch)}
            powerUp={power}
          />
        </div>
      </div>

      <div class="ex-panel">
        {active === 'play' && (
        <div class="ex-slot" aria-live="polite">
          {shownCh ? (
            <Detail
              ch={shownCh}
              code={CODE[shownCh]}
              symbol={player.playing ? player.symbol : -1}
              onReplay={textPlaying ? undefined : () => playChar(shownCh)}
            />
          ) : (
            <div class="ex-invite">
              <p class="ex-invite-text">{tr('invite')}</p>
              {noCourseYet && (
                <button type="button" class="btn btn-primary" onClick={() => (tab.value = 'course')}>
                  {tr('startCourse')}
                </button>
              )}
            </div>
          )}
        </div>
        )}

        <Segmented
          label={tr('tools')}
          value={active}
          onChange={setTool}
          options={[
            { value: 'play', label: tr('toolPlay') },
            { value: 'key', label: tr('toolKey') },
          ]}
        />

        {active === 'play' ? (
          <div class="ex-play">
            <form
              class="ex-form"
              onSubmit={(e) => {
                e.preventDefault();
                toggleText();
              }}
            >
              <input
                class="field ex-input"
                type="text"
                value={text.value}
                maxLength={40}
                aria-label={tr('textLabel')}
                placeholder={tr('textPlaceholder')}
                autocomplete="off"
                autocapitalize="characters"
                autocorrect="off"
                spellcheck={false}
                enterkeyhint="go"
                onInput={(e) => {
                  if (textPlaying) player.stop();
                  text.value = (e.currentTarget as HTMLInputElement).value;
                }}
              />
              <button type="submit" class="btn btn-primary ex-go" disabled={!playable && !textPlaying}>
                <Icon name={textPlaying ? 'stop' : 'play'} />
                {textPlaying ? tr('stop') : tr('play')}
              </button>
            </form>
            {tokens.length ? (
              <ol class="ex-cells" aria-label={text.value}>
                {tokens.map((t, i) =>
                  t.space ? (
                    <li key={i} class="ex-cell-gap" aria-hidden="true" />
                  ) : (
                    <li
                      key={i}
                      class={`ex-cell${textPlaying && player.token === i ? ' ex-cell-on' : ''}${t.code ? '' : ' ex-cell-none'}`}
                      aria-current={textPlaying && player.token === i ? 'true' : undefined}
                    >
                      <span class="ex-cell-ch">{t.ch}</span>
                      {t.code ? (
                        <CodeMarks code={t.code} size="s" active={textPlaying && player.token === i && player.symbol >= 0 ? player.symbol : undefined} />
                      ) : (
                        <span class="ex-cell-dash" aria-hidden="true" />
                      )}
                    </li>
                  ),
                )}
              </ol>
            ) : (
              <p class="ex-note">{tr('emptyText')}</p>
            )}
            {skipped && <p class="ex-note">{tr('skipped')}</p>}
          </div>
        ) : (
          <div class="ex-key">
            <Tape keyer={keyer} live />
            <div class="ex-key-row">
              <MorseKey keyer={keyer} />
              <div class="ex-side" aria-live="polite">
                {shownCh ? (
                  <Detail ch={shownCh} code={CODE[shownCh]} symbol={player.playing ? player.symbol : -1} compact />
                ) : keyed.value || keyer.seq ? (
                  <>
                    <p class="ex-keyed-text" aria-label={tr('decoded')}>
                      {keyed.value}
                      {keyer.seq && (
                        <span class="ex-keyed-open" aria-label={`${tr('onRoute')} ${candidate ?? tr('noLetter')}`}>
                          {candidate ?? '…'}
                        </span>
                      )}
                    </p>
                    <button
                      type="button"
                      class="btn btn-quiet ex-clear"
                      disabled={!keyed.value}
                      onClick={() => {
                        keyed.value = '';
                        keyer.reset();
                      }}
                    >
                      <Icon name="backspace" />
                      {tr('clear')}
                    </button>
                  </>
                ) : (
                  <p class="ex-note">{tr('keyHint')}</p>
                )}
              </div>
            </div>
          </div>
        )}

        <Legend />
      </div>
    </div>
  );
}
