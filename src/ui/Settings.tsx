import { recognitionSupported } from '../core/speech';
import { hasRouteMnemonics } from '../core/mnemonics';
import { keyTiming } from '../core/timing';
/** Einstellungen als Blatt: Sprache, Ton, Tempo, Taste, Hilfen, Lernstand. */

import { signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { audio, stopPlayback } from '../core/audio';
import { progress, resetProgress, settings, setSetting } from '../core/store';
import { num, strings } from '../i18n';
import { Icon, IconButton, Segmented, Sheet, SliderRow, Toggle } from './kit';
import { usePlayer } from './hooks';

/** Offen oder zu; andere Bereiche schalten ihre Taste ab, solange das Blatt offen ist. */
export const settingsOpen = signal(false);

const tr = strings({
  title: ['Einstellungen', 'Settings'],
  language: ['Sprache', 'Language'],
  sound: ['Ton', 'Tone'],
  pitch: ['Tonhöhe', 'Pitch'],
  testTone: ['Testton abspielen', 'Play test tone'],
  volume: ['Lautstärke', 'Volume'],
  listening: ['Hören', 'Listening'],
  charSpeed: ['Tempo der Zeichen', 'Character speed'],
  effSpeed: ['Gesamttempo', 'Overall speed'],
  wpm: ['{n} WpM', '{n} wpm'],
  speedHint: [
    'Die Zeichen behalten ihren schnellen Klang, nur die Pausen dazwischen werden länger. So lernen es auch Funker: Du merkst dir den Klang, statt Punkte zu zählen.',
    'Characters keep their fast sound; only the pauses between them get longer. That is how operators learn it: you remember the sound instead of counting dots.',
  ],
  sample: ['Beispiel anhören', 'Hear a sample'],
  stop: ['Anhalten', 'Stop'],
  sending: ['Senden', 'Sending'],
  keyType: ['Art der Taste', 'Key type'],
  straight: ['Morsetaste', 'Straight key'],
  paddles: ['Zwei Tasten', 'Two buttons'],
  straightHint: [
    'Eine Taste: kurz drücken für einen Punkt, lang halten für einen Strich.',
    'One key: a short press is a dot, a long hold is a dash.',
  ],
  paddlesHint: [
    'Eine Taste für Punkte, eine für Striche. Die Länge stimmt dann von selbst.',
    'One button for dots, one for dashes. The lengths take care of themselves.',
  ],
  keySpeed: ['Bedenkzeit beim Tasten', 'Thinking time when keying'],
  keySpeedHint: [
    'Gehört: Punkt {dit} s, Strich {dah} s. Beim Tasten zählt das Verhältnis: Die Grenze passt sich deinem Tempo an, und ein Ton, der deutlich länger ist als deine Punkte, gilt als Strich. Nach {gap} s Stille ist dein Zeichen fertig. Weiter links lässt dir mehr Zeit.',
    'Heard: dot {dit} s, dash {dah} s. When keying, proportion is what counts: the limit adapts to your pace, and a tone clearly longer than your dots is a dash. After {gap} s of silence your character is done. Further left gives you more time.',
  ],
  aids: ['Hilfen', 'Aids'],
  mapShape: ['Form der Karte', 'Map shape'],
  mapRing: ['Ringe', 'Rings'],
  mapCard: ['Rechteck', 'Card'],
  mapHint: [
    'Ringe: Antenne in der Mitte, jeder Ring ein Zeichen mehr. Rechteck: Antenne oben, Punkte nach rechts, Striche nach unten, die linke Hälfte gespiegelt.',
    'Rings: antenna in the centre, one more symbol per ring. Card: antenna at the top, dots go right, dashes go down, the left half mirrored.',
  ],
  sounds: ['Geräusche', 'Sound effects'],
  soundsHint: ['Ein kurzer Klang für richtig, falsch und eine geschaffte Lektion.', 'A short sound for right, wrong and a finished lesson.'],
  vibrate: ['Vibration', 'Vibration'],
  vibrateHint: ['Das Telefon vibriert im Takt der Töne.', 'The phone vibrates in time with the tones.'],
  mnemonics: ['Merkwörter', 'Mnemonics'],
  pct: ['{p} %', '{p}%'],
  mnemonicsHint: [
    'Zu jedem Zeichen ein Wort, dessen Silben dem Rhythmus folgen: Silben mit O sind Striche, alle anderen Punkte.',
    'A word for each character whose syllables follow its rhythm: capitalised syllables are dashes, the others dots.',
  ],
  routeMn: ['Merkwörter von innen nach außen', 'Mnemonics from the centre out'],
  routeMnHint: [
    'Statt eines Merkworts ein kleiner Satz, der den Weg auf der Karte abläuft: Jedes Wort beginnt mit dem nächsten Buchstaben. Zu B geht es über T, N und D: Tante Nina dirigiert Bach.',
    'Only available in German for now: a short sentence whose words follow the route on the map.',
  ],
  carTitle: ['Automodus', 'Car mode'],
  car: ['Automodus anbieten', 'Offer car mode'],
  carHint: [
    'Zum Üben ohne Tippen, etwa im Auto: Die App spielt einen Ton, du antwortest laut (Buchstabe oder ein Wort dazu, etwa „Anton“ für A), und sie sagt dir, ob es stimmt. Getastet wird dabei nie. Danach erscheint bei Üben und im Kurs ein Auto-Knopf.',
    'For practising without tapping, for example in the car: the app plays a tone, you answer out loud (the letter or a word with it, such as “Alpha” for A), and it tells you whether you were right. You never key. After that, a car button appears in Practice and in the course.',
  ],
  carUnsupported: [
    'Dieser Browser kann nicht zuhören. Am besten funktioniert Chrome auf Android.',
    'This browser cannot listen. Chrome on Android works best.',
  ],
  timing: ['Das Zeitmaß', 'How timing works'],
  timingIntro: [
    'Alles in Morse misst sich an der Länge eines Punkts.',
    'Everything in Morse is measured in dot lengths.',
  ],
  tDit: ['Punkt', 'Dot'],
  tDah: ['Strich', 'Dash'],
  tGap1: ['Pause im Zeichen', 'Gap inside a character'],
  tGap3: ['Pause zwischen Zeichen', 'Gap between characters'],
  tGap7: ['Pause zwischen Wörtern', 'Gap between words'],
  unit1: ['1 Einheit', '1 unit'],
  units: ['{n} Einheiten', '{n} units'],
  progress: ['Lernstand', 'Progress'],
  progressNone: ['Du hast noch keinen Lernstand gespeichert.', 'There is no saved progress yet.'],
  progressSome: [
    'Gespeichert auf diesem Gerät: {l} abgeschlossene Lektionen, {c} geübte Zeichen.',
    'Saved on this device: {l} completed lessons, {c} practised characters.',
  ],
  progressOne: [
    'Gespeichert auf diesem Gerät: 1 abgeschlossene Lektion, {c} geübte Zeichen.',
    'Saved on this device: 1 completed lesson, {c} practised characters.',
  ],
  reset: ['Lernstand löschen', 'Reset progress'],
  resetAsk: [
    'Wirklich alles löschen? Lektionen, Sterne und Statistik sind dann weg. Deine Einstellungen bleiben.',
    'Really delete everything? Lessons, stars and statistics will be gone. Your settings stay.',
  ],
  resetYes: ['Ja, löschen', 'Yes, delete'],
  resetNo: ['Abbrechen', 'Cancel'],
  resetDone: ['Der Lernstand ist gelöscht.', 'Progress has been reset.'],
  offline: [
    'MorsePath läuft ohne Internet. Alles bleibt auf deinem Gerät.',
    'MorsePath works without internet. Everything stays on your device.',
  ],
});

const SAMPLE = [
  { ch: 'M', code: '--' },
  { ch: 'O', code: '---' },
  { ch: 'R', code: '.-.' },
  { ch: 'S', code: '...' },
  { ch: 'E', code: '.' },
];

function TimeRow({ label, n, kind }: { label: string; n: number; kind: 'dit' | 'dah' | 'gap' }) {
  return (
    <>
      <span class="sh-time-label">{label}</span>
      <span class="sh-time-bar">
        <span class={`sh-time-shape sh-time-${kind}`} style={{ '--n': n }} aria-hidden="true" />
        {n === 1 ? tr('unit1') : tr('units', { n })}
      </span>
    </>
  );
}

function Body() {
  const s = settings.value;
  const p = progress.value;
  const player = usePlayer();
  const [asking, setAsking] = useState(false);
  const [wiped, setWiped] = useState(false);
  const askRef = useRef<HTMLDivElement>(null);
  // Die Rückfrage soll samt Schaltflächen sichtbar sein.
  useEffect(() => {
    if (asking) askRef.current?.scrollIntoView({ block: 'nearest' });
  }, [asking]);
  const canVibrate = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

  const lessons = Object.keys(p.lessons).length;
  const chars = Object.keys(p.chars).length;
  const hasProgress = lessons > 0 || chars > 0 || Object.keys(p.confusions).length > 0;

  const testTone = () => {
    stopPlayback();
    audio.wake();
    void audio.ready().then(() => audio.blip(0.35));
  };
  const sample = () => {
    if (player.playing) {
      player.stop();
      return;
    }
    audio.wake();
    player.play(SAMPLE);
  };
  const wpm = (v: number) => tr('wpm', { n: v });
  const kt = keyTiming(s.charWpm, s.keyWpm);

  return (
    <div class="sh-set">
      <section class="sh-set-group">
        <div class="sh-set-row">
          <span class="kt-fieldlabel">{tr('language')}</span>
          <Segmented
            label={tr('language')}
            value={s.lang}
            onChange={(v) => setSetting('lang', v)}
            options={[
              { value: 'de', label: 'Deutsch' },
              { value: 'en', label: 'English' },
            ]}
          />
        </div>
        <div class="sh-set-row">
          <span class="kt-fieldlabel">{tr('mapShape')}</span>
          <Segmented
            label={tr('mapShape')}
            value={s.map}
            onChange={(v) => setSetting('map', v)}
            options={[
              { value: 'ring', label: tr('mapRing') },
              { value: 'card', label: tr('mapCard') },
            ]}
          />
        </div>
        <p class="kt-hint">{tr('mapHint')}</p>
      </section>

      <section class="sh-set-group">
        <h3 class="sh-set-title">{tr('sound')}</h3>
        <SliderRow
          label={tr('pitch')}
          value={s.freq}
          min={400}
          max={900}
          step={10}
          format={(v) => `${v} Hz`}
          onChange={(v) => setSetting('freq', v)}
          action={<IconButton icon="play" label={tr('testTone')} variant="ring" onClick={testTone} />}
        />
        <SliderRow
          label={tr('volume')}
          value={Math.round(s.volume * 100)}
          min={0}
          max={100}
          step={5}
          format={(v) => tr('pct', { p: v })}
          onChange={(v) => setSetting('volume', v / 100)}
        />
      </section>

      <section class="sh-set-group">
        <h3 class="sh-set-title">{tr('listening')}</h3>
        <SliderRow label={tr('charSpeed')} value={s.charWpm} min={5} max={25} format={wpm} onChange={(v) => setSetting('charWpm', v)} />
        <SliderRow
          label={tr('effSpeed')}
          value={s.effWpm}
          min={3}
          max={25}
          format={wpm}
          onChange={(v) => setSetting('effWpm', Math.min(v, settings.value.charWpm))}
          hint={tr('speedHint')}
        />
        <div>
          <button type="button" class="btn" onClick={sample}>
            <Icon name={player.playing ? 'stop' : 'play'} />
            {player.playing ? tr('stop') : tr('sample')}
          </button>
        </div>
      </section>

      <section class="sh-set-group">
        <h3 class="sh-set-title">{tr('sending')}</h3>
        <div class="sh-set-row">
          <span class="kt-fieldlabel">{tr('keyType')}</span>
          <Segmented
            label={tr('keyType')}
            value={s.keyMode}
            onChange={(v) => setSetting('keyMode', v)}
            options={[
              { value: 'straight', label: tr('straight') },
              { value: 'paddles', label: tr('paddles') },
            ]}
          />
          <p class="kt-hint">{s.keyMode === 'straight' ? tr('straightHint') : tr('paddlesHint')}</p>
        </div>
        <SliderRow
          label={tr('keySpeed')}
          value={s.keyWpm}
          min={5}
          max={20}
          format={wpm}
          onChange={(v) => setSetting('keyWpm', v)}
          hint={tr('keySpeedHint', { dit: num(kt.u, 2), dah: num(3 * kt.u, 2), gap: num(kt.letterGap, 1) })}
        />
      </section>

      <section class="sh-set-group">
        <h3 class="sh-set-title">{tr('aids')}</h3>
        <Toggle label={tr('mnemonics')} hint={tr('mnemonicsHint')} checked={s.mnemonics} onChange={(v) => setSetting('mnemonics', v)} />
        {s.mnemonics && hasRouteMnemonics(s.lang) && (
          <Toggle label={tr('routeMn')} hint={tr('routeMnHint')} checked={s.routeMnemonics} onChange={(v) => setSetting('routeMnemonics', v)} />
        )}
        <Toggle label={tr('sounds')} hint={tr('soundsHint')} checked={s.sounds} onChange={(v) => setSetting('sounds', v)} />
        {canVibrate && (
          <Toggle label={tr('vibrate')} hint={tr('vibrateHint')} checked={s.vibrate} onChange={(v) => setSetting('vibrate', v)} />
        )}
      </section>

      <section class="sh-set-group">
        <h3 class="sh-set-title">{tr('carTitle')}</h3>
        <Toggle label={tr('car')} hint={tr('carHint')} checked={s.voice} onChange={(v) => setSetting('voice', v)} />
        {!recognitionSupported() && <p class="kt-hint">{tr('carUnsupported')}</p>}
      </section>

      <section class="sh-set-group">
        <h3 class="sh-set-title">{tr('timing')}</h3>
        <p class="kt-hint">{tr('timingIntro')}</p>
        <div class="sh-time">
          <TimeRow label={tr('tDit')} n={1} kind="dit" />
          <TimeRow label={tr('tDah')} n={3} kind="dah" />
          <TimeRow label={tr('tGap1')} n={1} kind="gap" />
          <TimeRow label={tr('tGap3')} n={3} kind="gap" />
          <TimeRow label={tr('tGap7')} n={7} kind="gap" />
        </div>
      </section>

      <section class="sh-set-group">
        <h3 class="sh-set-title">{tr('progress')}</h3>
        <div class="sh-reset" aria-live="polite">
          <p class="kt-hint">
            {wiped && !hasProgress
              ? tr('resetDone')
              : hasProgress
                ? tr(lessons === 1 ? 'progressOne' : 'progressSome', { l: lessons, c: chars })
                : tr('progressNone')}
          </p>
          {asking ? (
            <div class="sh-reset-ask" ref={askRef}>
              <p>{tr('resetAsk')}</p>
              <div class="row-wrap">
                <button
                  type="button"
                  class="btn sh-danger"
                  onClick={() => {
                    resetProgress();
                    setAsking(false);
                    setWiped(true);
                  }}
                >
                  {tr('resetYes')}
                </button>
                <button type="button" class="btn btn-quiet" onClick={() => setAsking(false)}>
                  {tr('resetNo')}
                </button>
              </div>
            </div>
          ) : (
            <button type="button" class="btn" disabled={!hasProgress} onClick={() => setAsking(true)}>
              {tr('reset')}
            </button>
          )}
        </div>
        <p class="sh-version">{tr('offline')}</p>
      </section>
    </div>
  );
}

export function SettingsSheet() {
  const open = settingsOpen.value;
  // Beim Öffnen verstummt, was gerade läuft.
  useEffect(() => {
    if (open) stopPlayback();
  }, [open]);
  return (
    <Sheet open={open} onClose={() => (settingsOpen.value = false)} title={tr('title')}>
      <Body />
    </Sheet>
  );
}
