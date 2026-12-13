/**
 * Automodus: Üben ohne Tippen und ohne Tasten. Die App spielt eine Tonfolge, man antwortet laut
 * (Buchstabe oder ein Wort dazu), und die App sagt, ob es stimmt.
 */

import { createPortal } from 'preact/compat';
import { useEffect, useRef, useState } from 'preact/hooks';
import '../styles/carmode.css';
import { audio, playTokens } from '../core/audio';
import type { Step } from '../core/course';
import { CODE, depthFor, prefixes, tokenize } from '../core/morse';
import { keepAwake, listen, recognitionSupported, speak, type Heard } from '../core/speech';
import { completeLesson, recordAnswer, settings } from '../core/store';
import { pace } from '../core/timing';
import { SPELL, interpretCommand, judgeChar, interpretWord, phraseHints, spoken } from '../core/voice';
import { strings } from '../i18n';
import { Board } from './Board';
import { CodeMarks } from './CodeMarks';
import { Icon } from './kit';
import { backTrap, Stars } from './Lesson';

const tr = strings({
  title: ['Automodus', 'Car mode'],
  close: ['Beenden', 'End'],
  introText: [
    'Du hörst eine Tonfolge und antwortest laut: den Buchstaben oder ein Wort, das damit beginnt, zum Beispiel „Anton“ für A. Die App sagt dir, ob es stimmt. Es gibt nichts zu tippen und nichts zu tasten.',
    'You hear a sequence of tones and answer out loud: the letter, or a word that starts with it, for example “Alpha” for A. The app tells you whether you were right. There is nothing to tap and nothing to key.',
  ],
  introCommands: [
    'Sag „nochmal“, „langsamer“, „weiß nicht“ oder „stopp“, wenn du etwas brauchst.',
    'Say “again”, “slower”, “don’t know” or “stop” whenever you need to.',
  ],
  introNet: [
    'Die Spracherkennung läuft, wenn dein Gerät es kann, direkt darauf, sonst über deinen Browser mit Internet. Beim ersten Mal fragt der Browser nach dem Mikrofon.',
    'Speech recognition runs on your device when it can, otherwise through your browser with internet. The first time, the browser asks for the microphone.',
  ],
  go: ['Starten', 'Start'],
  spellTitle: ['Buchstabierwörter', 'Spelling words'],
  items: ['{n} Aufgaben', '{n} items'],
  of: ['{i} von {n}', '{i} of {n}'],
  playing: ['Ich spiele die Tonfolge', 'Playing the tones'],
  listening: ['Jetzt sprechen', 'Speak now'],
  micWait: ['Mikrofon startet …', 'Starting microphone …'],
  sayNext: ['Weiter.', 'Next.'],
  sayUnclear: ['Das habe ich nicht verstanden. Nochmal.', 'I did not catch that. Once more.'],
  listeningHint: ['Sag den Buchstaben oder ein Wort dazu.', 'Say the letter or a word with it.'],
  teaching: ['Neu: das hörst du jetzt', 'New: listen to this one'],
  heard: ['Gehört: „{t}“', 'Heard: “{t}”'],
  right: ['Richtig', 'Correct'],
  wrong: ['Das war es nicht', 'Not quite'],
  skipped: ['Die Lösung', 'The answer'],
  again: ['Nochmal hören', 'Hear again'],
  dunno: ['Weiß nicht', "Don't know"],
  errMic: [
    'Kein Zugriff auf das Mikrofon. Erlaube ihn in den Browser-Einstellungen für diese Seite und starte den Automodus neu.',
    'No access to the microphone. Allow it in the browser settings for this site and restart car mode.',
  ],
  errNoMic: ['Es wurde kein Mikrofon gefunden.', 'No microphone was found.'],
  errNet: [
    'Die Spracherkennung braucht eine Internetverbindung. Prüfe die Verbindung und starte neu.',
    'Speech recognition needs an internet connection. Check the connection and restart.',
  ],
  errUnsupported: [
    'Dieser Browser kann nicht zuhören. Chrome auf Android funktioniert.',
    'This browser cannot listen. Chrome on Android works.',
  ],
  errLang: ['Für diese Sprache gibt es keine Spracherkennung.', 'There is no speech recognition for this language.'],
  sumTitle: ['Geschafft', 'Done'],
  sumScore: ['{r} von {t} beim ersten Versuch richtig', '{r} of {t} right on the first try'],
  sumMissed: ['Hier warst du unsicher', 'Where you were unsure'],
  logCopy: ['Erkennungsprotokoll kopieren', 'Copy recognition log'],
  logCopied: ['Kopiert. Füge es in den Chat oder eine Nachricht ein.', 'Copied. Paste it into a chat or message.'],
  logFailed: ['Kopieren ging nicht. Markiere den Text unten.', 'Copying failed. Select the text below.'],
  logShow: ['Was die Spracherkennung gehört hat', 'What speech recognition heard'],
  sumNone: ['Keine Aufgabe beantwortet.', 'No item answered.'],
  lessonDone: ['Lektion nach Gehör abgeschlossen. Das Tasten kannst du später in der App üben.', 'Lesson completed by ear. You can practise keying later in the app.'],
  next: ['Nächste Lektion', 'Next lesson'],
  againRound: ['Noch eine Runde', 'Another round'],
  done: ['Fertig', 'Done'],
  // Gesprochen
  sayStart: [
    'Los geht’s. Du hörst eine Tonfolge. Sag den Buchstaben oder ein Wort dazu, zum Beispiel Anton für A.',
    'Here we go. You will hear a sequence of tones. Say the letter or a word with it, for example Alpha for A.',
  ],
  sayAgain: ['Nochmal.', 'Once more.'],
  sayOk1: ['Richtig.', 'Correct.'],
  sayOk2: ['Genau.', 'Exactly.'],
  sayOk3: ['Stimmt.', 'Right.'],
  sayBad: ['Nein, das war {x}.', 'No, that was {x}.'],
  saySkip: ['Das war {x}.', 'That was {x}.'],
  sayTeach: ['Das ist {x}.', 'This is {x}.'],
  sayDone: ['Fertig. {r} von {t} richtig.', 'Done. {r} of {t} right.'],
  sayNone: ['Okay, bis zum nächsten Mal.', 'Okay, see you next time.'],
});

/** Der automatische Test liest die Lösung aus der Seite, wenn er sie ausdrücklich einschaltet (wie in den Lektionen). */
function testHook(): boolean {
  try {
    return localStorage.getItem('morsepath.e2e') === '1';
  } catch {
    return false;
  }
}

/** Kurzform der Messwerte fürs Protokoll: Mikrofon offen nach …, Sprache bemerkt, Dauer, Neustarts. */
function diag(h: Heard): string {
  const parts = [
    h.micMs !== undefined ? `Mikro nach ${h.micMs} ms` : 'Mikro ?',
    `Sprache ${h.speech ? 'ja' : 'nein'}`,
    h.ms !== undefined ? `${(h.ms / 1000).toFixed(1)} s` : '',
    h.restarts ? `${h.restarts}× neu` : '',
    h.interim ? 'nur Zwischenstand' : '',
  ];
  return parts.filter(Boolean).join(', ');
}

export interface CarProps {
  kind: 'lesson' | 'practice';
  lessonId?: string;
  title: string;
  /** Alle Schritte; getastet wird im Automodus nie, solche Schritte werden übersprungen. */
  steps: Step[];
  onClose: () => void;
  onNext?: (() => void) | null;
  onAgain?: (() => void) | null;
}

type Item = { kind: 'teach'; ch: string; again?: boolean } | { kind: 'ask'; text: string; word: boolean; again?: boolean };

/** Aus den Schritten werden Hör-Aufgaben: Einführungen werden vorgespielt, Sende-Aufgaben entfallen. */
export function carItems(steps: Step[]): Item[] {
  const out: Item[] = [];
  for (const s of steps) {
    if (s.kind === 'intro') out.push({ kind: 'teach', ch: s.ch });
    else if (s.kind === 'rx') out.push({ kind: 'ask', text: s.text, word: s.unit === 'word' });
  }
  return out;
}

type Phase = 'intro' | 'playing' | 'listening' | 'feedback' | 'summary' | 'error';
type Verdict = 'ok' | 'bad' | 'skip' | 'teach';

interface View {
  phase: Phase;
  i: number;
  total: number;
  /** Die gesuchte Aufgabe; nur für den automatischen Test sichtbar */
  target?: string;
  shown?: string;
  verdict?: Verdict;
  heard?: string | null;
  /** Das Mikrofon ist offen */
  ready?: boolean;
  error?: 'mic' | 'nomic' | 'net' | 'unsupported' | 'lang';
}

/** Ein Eintrag im Erkennungsprotokoll: zum Kopieren, damit Verhörer nachgetragen werden können. */
interface LogEntry {
  target: string;
  alts: string[];
  result: string;
  local?: boolean;
  error?: string;
  /** Messwerte des Zuhörens, um Aussetzer einzuordnen */
  diag?: string;
}

interface Summary {
  right: number;
  total: number;
  missed: string[];
  stars: number | null;
  finished: boolean;
}

interface Ctl {
  aborted: boolean;
  cancels: Set<() => void>;
  override: 'repeat' | 'slower' | 'skip' | 'stop' | null;
  listenCancel: (() => void) | null;
}

const FATAL: Record<string, View['error']> = {
  'not-allowed': 'mic',
  'service-not-allowed': 'mic',
  'audio-capture': 'nomic',
  network: 'net',
  unsupported: 'unsupported',
  'language-not-supported': 'lang',
};

export function CarMode(props: CarProps) {
  const { kind, lessonId, title, steps, onClose, onNext, onAgain } = props;
  const [view, setView] = useState<View>({ phase: 'intro', i: 0, total: carItems(steps).length });
  const [summary, setSummary] = useState<Summary | null>(null);
  const ctl = useRef<Ctl | null>(null);
  const log = useRef<LogEntry[]>([]);
  const [copyState, setCopyState] = useState<'' | 'ok' | 'fail'>('');
  const viewRef = useRef(view);
  viewRef.current = view;
  const lang = settings.value.lang;
  const supported = recognitionSupported();

  const abort = () => {
    const c = ctl.current;
    if (!c) return;
    c.aborted = true;
    for (const f of [...c.cancels]) f();
    c.cancels.clear();
    c.listenCancel?.();
  };

  const run = async (c: Ctl) => {
    const s = settings.value;
    const L = s.lang;
    const items = carItems(steps);
    // Zeichen dieser Runde: nur deren ähnlich klingende Nachbarn müssen genau unterschieden werden.
    const pool = new Set(items.flatMap((it) => (it.kind === 'teach' ? [it.ch] : it.word ? [] : [it.text])));
    const sleep = (ms: number) =>
      new Promise<void>((res) => {
        const t = window.setTimeout(res, ms);
        c.cancels.add(() => {
          window.clearTimeout(t);
          res();
        });
      });
    // Langsam: Zeichen etwas gedehnt, die Pausen zwischen den Zeichen deutlich länger.
    const play = (text: string, slow = false) =>
      new Promise<void>((res) => {
        const p = slow ? pace(Math.max(8, Math.round(s.charWpm * 0.75)), Math.max(3, Math.min(s.effWpm, s.charWpm) * 0.45)) : pace(s.charWpm, s.effWpm);
        const stop = playTokens(tokenize(text, L), p, { onDone: res });
        c.cancels.add(() => {
          stop();
          res();
        });
      });
    // Kurze Pause nach jeder Ausgabe: Die eigene Stimme und der Ton sollen nicht mit abgehört werden, und
    // Bluetooth/Autoradio brauchen einen Moment, bis der Ton wirklich verklungen ist.
    const SETTLE_MS = 350;
    const say = async (text: string) => {
      const sp = speak(text, L);
      c.cancels.add(sp.cancel);
      await sp.promise;
      if (!c.aborted) await sleep(SETTLE_MS);
    };
    // Nach einer vorgespielten Lösung: deutliche Pause und ein gesprochenes „Weiter“, damit klar ist,
    // wo die Wiederholung endet und die nächste Aufgabe beginnt.
    const handover = async () => {
      await sleep(900);
      if (c.aborted) return;
      await say(tr('sayNext'));
      if (!c.aborted) await sleep(400);
    };
    const hints = phraseHints(L);
    const hear = async () => {
      await sleep(SETTLE_MS);
      if (c.aborted) return { alts: [] } as Heard;
      const l = listen(L, { hints, onReady: () => setView((v) => (v.phase === 'listening' ? { ...v, ready: true } : v)) });
      c.listenCancel = l.cancel;
      const h = await l.promise;
      c.listenCancel = null;
      return h;
    };

    // Mikrofon-Freigabe vorab holen, damit die Rückfrage des Browsers nicht in eine Aufgabe fällt.
    try {
      const md = navigator.mediaDevices;
      if (md?.getUserMedia) {
        const stream = await md.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
      }
    } catch (e) {
      const name = (e as { name?: string }).name;
      setView({ phase: 'error', i: 0, total: items.length, error: name === 'NotFoundError' ? 'nomic' : 'mic' });
      return;
    }

    const release = keepAwake();
    c.cancels.add(release);
    let right = 0;
    let total = 0;
    const missed: string[] = [];
    let finished = false;

    let spokenStop = false;
    const finish = async (natural: boolean) => {
      release();
      let stars: number | null = null;
      if (natural && kind === 'lesson' && lessonId && total > 0) stars = completeLesson(lessonId, right / total);
      setSummary({ right, total, missed, stars, finished: natural });
      setView({ phase: 'summary', i: items.length, total: items.length });
      if (!c.aborted || natural || spokenStop) {
        c.aborted = false;
        await say(total > 0 ? tr('sayDone', { r: right, t: total }) : tr('sayNone'));
      }
    };

    await say(tr('sayStart'));

    for (let i = 0; i < items.length && !c.aborted; i++) {
      const item = items[i];
      const base = { i, total: items.length, target: item.kind === 'ask' ? item.text : item.ch };

      if (item.kind === 'teach') {
        setView({ ...base, phase: 'playing', shown: item.ch, verdict: 'teach' });
        await play(item.ch);
        if (c.aborted) break;
        setView({ ...base, phase: 'feedback', shown: item.ch, verdict: 'teach' });
        await say(tr('sayTeach', { x: spoken(item.ch, L) }));
        if (c.aborted) break;
        await play(item.ch);
        if (c.aborted) break;
        await handover();
        continue;
      }

      let verdict: Verdict = 'bad';
      let heardShown: string | null = null;
      let answered: string | null = null;
      let silent = 0;
      // Einmal „langsamer“ gesagt, bleibt diese Aufgabe langsam.
      let slow = false;
      for (;;) {
        setView({ ...base, phase: 'playing' });
        await play(item.text, slow);
        if (c.aborted) break;
        setView({ ...base, phase: 'listening' });
        const h = await hear();
        if (c.aborted) break;
        let cmd = c.override;
        const byVoice = !cmd;
        c.override = null;
        if (!cmd) cmd = interpretCommand(h.alts, L);
        if (cmd) log.current.push({ target: item.text, alts: h.alts, result: byVoice ? `Befehl ${cmd}` : `Knopf ${cmd}`, local: h.local, error: h.error, diag: diag(h) });
        const fatal = h.error ? FATAL[h.error] : undefined;
        if (fatal && !cmd) {
          setView({ phase: 'error', i, total: items.length, error: fatal });
          c.aborted = true;
          release();
          return;
        }
        if (cmd === 'stop') {
          // Wer „Stopp“ sagt, schaut nicht auf den Bildschirm: das Ergebnis wird vorgelesen.
          spokenStop = byVoice;
          c.aborted = true;
          break;
        }
        if (cmd === 'slower') {
          slow = true;
          continue;
        }
        if (cmd === 'repeat') continue;
        if (cmd === 'skip') {
          verdict = 'skip';
          break;
        }
        const heardText = h.alts[0] ?? null;
        heardShown = heardText;
        let ok = false;
        let best: string | null = null;
        if (item.word) {
          const r = interpretWord(h.alts, item.text, L);
          ok = r.ok;
          best = r.heard;
        } else {
          const r = judgeChar(h.alts, item.text, L, pool);
          ok = r.ok;
          best = r.best;
        }
        log.current.push({
          target: item.text,
          alts: h.alts,
          result: !h.alts.length || (!ok && !best) ? '–' : `${best ?? '?'} ${ok ? '✓' : '✗'}`,
          local: h.local,
          error: h.error,
          diag: diag(h),
        });
        if (!h.alts.length || (!ok && !best)) {
          // Stille zählt voll, eine unverständliche Antwort nur halb: Wer spricht, bekommt mehr Versuche.
          silent += h.speech ? 0.5 : 1;
          if (silent < 2) {
            setView({ ...base, phase: 'feedback', verdict: undefined, heard: heardText });
            await say(tr(h.speech ? 'sayUnclear' : 'sayAgain'));
            if (c.aborted) break;
            continue;
          }
          verdict = 'skip';
          break;
        }
        silent = 0;
        answered = best;
        verdict = ok ? 'ok' : 'bad';
        break;
      }
      if (c.aborted) break;

      // Zählen und merken: nur der erste Versuch einer Aufgabe zählt.
      if (!item.again) {
        total++;
        if (verdict === 'ok') right++;
        else if (!missed.includes(item.kind === 'ask' ? item.text : '')) missed.push(item.text);
        if (item.word) {
          const letters = [...item.text];
          const got = answered && answered.replace(/[^A-Z0-9ÄÖÜ]/gi, '').toUpperCase();
          if (verdict === 'ok') letters.forEach((ch) => CODE[ch] && recordAnswer(ch, 'rx', true, ch));
          else if (got && got.length === letters.length) letters.forEach((ch, k) => CODE[ch] && recordAnswer(ch, 'rx', got[k] === ch, got[k]));
        } else if (CODE[item.text]) {
          recordAnswer(item.text, 'rx', verdict === 'ok', verdict === 'ok' ? item.text : answered);
        }
      }

      setView({ ...base, phase: 'feedback', shown: item.text, verdict, heard: heardShown });
      let replayed = false;
      if (verdict === 'ok') {
        await say(tr((['sayOk1', 'sayOk2', 'sayOk3'] as const)[i % 3]));
      } else {
        const x = item.word ? item.text.toLowerCase() : spoken(item.text, L);
        await say(tr(verdict === 'skip' ? 'saySkip' : 'sayBad', { x }));
        if (c.aborted) break;
        await play(item.text);
        replayed = true;
        if (!item.again) {
          // Ein verpatzter Ton kommt in ein paar Aufgaben noch einmal.
          items.splice(Math.min(i + 4, items.length), 0, { ...item, again: true });
          setView((v) => ({ ...v, total: items.length }));
        }
      }
      if (c.aborted) break;
      if (replayed) await handover();
      else await sleep(700);
    }

    finished = !c.aborted;
    await finish(finished);
  };

  const start = () => {
    if (ctl.current && !ctl.current.aborted) return;
    audio.wake();
    const c: Ctl = { aborted: false, cancels: new Set(), override: null, listenCancel: null };
    ctl.current = c;
    log.current = [];
    setCopyState('');
    setSummary(null);
    setView({ phase: 'playing', i: 0, total: carItems(steps).length });
    void run(c);
  };

  // Beenden: ein laufender Durchgang endet mit Zusammenfassung, sonst schließt das Fenster.
  const stop = () => {
    const v = viewRef.current;
    if (v.phase === 'intro' || v.phase === 'summary' || v.phase === 'error') {
      abort();
      onClose();
      return;
    }
    if (ctl.current) ctl.current.override = 'stop';
    abort();
  };
  const logText = () => {
    const build = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src.split('/').pop() ?? 'dev';
    const where = log.current.some((e) => e.local) ? (log.current.every((e) => e.local) ? 'Gerät' : 'Gerät/online') : 'online';
    const head = [
      `MorsePath Automodus · ${new Date().toLocaleString('de-DE')} · ${settings.value.lang} · ${build}`,
      `Runde: ${title} · Erkennung: ${where}`,
      navigator.userAgent,
    ];
    const lines = log.current.map((e, k) => {
      const heard = e.alts.length ? e.alts.map((a) => `„${a}“`).join(' | ') : '(nichts)';
      return `${k + 1}. Ziel ${e.target} · gehört: ${heard} → ${e.result}${e.error ? ` · Fehler ${e.error}` : ''}${e.diag ? ` · ${e.diag}` : ''}`;
    });
    return [...head, '', ...lines].join('\n');
  };
  const copyLog = async () => {
    const text = logText();
    try {
      await navigator.clipboard.writeText(text);
      setCopyState('ok');
    } catch {
      setCopyState('fail');
    }
  };

  const stopRef = useRef(stop);
  stopRef.current = stop;

  useEffect(() => {
    backTrap.enter(() => stopRef.current());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        stopRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      backTrap.leave();
      abort();
    };
  }, []);

  // „Stopp“ per Knopf oder Sprache beendet den Durchgang mit Zusammenfassung.
  useEffect(() => {
    if (view.phase !== 'summary') return;
  }, [view.phase]);

  const press = (cmd: 'repeat' | 'skip') => {
    const c = ctl.current;
    if (!c || viewRef.current.phase !== 'listening') return;
    c.override = cmd;
    c.listenCancel?.();
  };

  const v = view;
  const pct = v.total ? Math.min(1, v.i / v.total) : 0;
  const shown = v.shown;
  const code = shown && CODE[shown] ? CODE[shown] : '';
  const errText = v.error === 'mic' ? tr('errMic') : v.error === 'nomic' ? tr('errNoMic') : v.error === 'net' ? tr('errNet') : v.error === 'lang' ? tr('errLang') : tr('errUnsupported');

  let status = '';
  if (v.phase === 'playing') status = v.verdict === 'teach' ? tr('teaching') : tr('playing');
  else if (v.phase === 'listening') status = v.ready ? tr('listening') : tr('micWait');
  else if (v.phase === 'feedback') status = v.verdict === 'ok' ? tr('right') : v.verdict === 'bad' ? tr('wrong') : v.verdict === 'skip' ? tr('skipped') : v.verdict === 'teach' ? tr('teaching') : tr('listening');

  const body = (
    <div
      class="car"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-phase={v.phase}
      data-i={v.i}
      data-target={testHook() ? v.target : undefined}
    >
      <header class="car-head">
        <span class="car-badge">
          <Icon name="car" />
          <span class="car-title">{title}</span>
        </span>
        {v.phase !== 'intro' && v.phase !== 'summary' && v.phase !== 'error' && (
          <span class="car-count text-s muted">{tr('of', { i: Math.min(v.i + 1, v.total), n: v.total })}</span>
        )}
        <button type="button" class="btn btn-quiet car-close" onClick={stop}>
          {tr('close')}
        </button>
      </header>
      <div class="car-bar" aria-hidden="true">
        <span class="car-bar-fill" style={{ transform: `scaleX(${pct})` }} />
      </div>

      <main class="car-main">
        {v.phase === 'intro' && (
          <div class="car-intro">
            <p class="car-lead">{tr('introText')}</p>
            <p class="muted">{tr('introCommands')}</p>
            <p class="muted text-s">{tr('introNet')}</p>
            {!supported && <p class="car-warn" role="alert">{tr('errUnsupported')}</p>}
            <p class="muted text-s">{tr('items', { n: v.total })}</p>
            <button type="button" class="btn btn-primary btn-l btn-block" onClick={start} disabled={!supported || v.total === 0}>
              <Icon name="mic" /> {tr('go')}
            </button>
            <details class="car-spell">
              <summary>{tr('spellTitle')}</summary>
              <ul class="car-spell-list">
                {Object.entries(SPELL[lang]).map(([ch, w]) => (
                  <li key={ch}>
                    <b>{ch}</b> {w}
                  </li>
                ))}
              </ul>
            </details>
          </div>
        )}

        {(v.phase === 'playing' || v.phase === 'listening' || v.phase === 'feedback') && (
          <div class={`car-stage car-${v.phase}${v.verdict ? ' car-v-' + v.verdict : ''}`}>
            <div class="car-ring" aria-hidden="true">
              {v.phase === 'listening' ? v.ready ? <Icon name="mic" class="car-ring-icon" /> : null : v.phase === 'playing' ? <span class="car-wave"><i /><i /><i /><i /><i /></span> : v.verdict === 'ok' ? <Icon name="check" class="car-ring-icon" /> : null}
            </div>
            <p class="car-status" aria-live="assertive">
              {status}
            </p>
            {v.phase === 'listening' && v.ready && <p class="muted">{tr('listeningHint')}</p>}
            {v.phase === 'feedback' && shown && (
              <div class="car-reveal">
                <span class={`car-big${shown.length > 2 ? ' car-big-word' : ''}`}>{shown}</span>
                {code && <CodeMarks code={code} size="l" />}
                {code && (
                  <div class="car-board" aria-hidden="true">
                    <Board lang={lang} lit={prefixes(code)} depth={depthFor([shown])} />
                  </div>
                )}
              </div>
            )}
            {v.heard && v.phase === 'feedback' && <p class="car-heard muted">{tr('heard', { t: v.heard })}</p>}
          </div>
        )}

        {v.phase === 'error' && (
          <div class="car-intro">
            <p class="car-warn" role="alert">
              {errText}
            </p>
            <button type="button" class="btn btn-primary btn-l btn-block" onClick={onClose}>
              {tr('done')}
            </button>
          </div>
        )}

        {v.phase === 'summary' && summary && (
          <div class="car-intro">
            <h2 class="car-sum-title">{summary.total ? tr('sumTitle') : tr('sumNone')}</h2>
            {summary.total > 0 && <p class="car-lead">{tr('sumScore', { r: summary.right, t: summary.total })}</p>}
            {summary.stars !== null && <Stars n={summary.stars} />}
            {summary.stars !== null && <p class="muted text-s">{tr('lessonDone')}</p>}
            {summary.missed.length > 0 && (
              <div class="car-missed">
                <h3 class="text-s muted">{tr('sumMissed')}</h3>
                <ul>
                  {summary.missed.map((m) => (
                    <li key={m}>
                      <b>{m}</b> {CODE[m] && <CodeMarks code={CODE[m]} />}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {log.current.length > 0 && (
              <div class="car-log">
                <button type="button" class="btn btn-quiet" onClick={() => void copyLog()}>
                  <Icon name="copy" /> {tr('logCopy')}
                </button>
                {copyState && (
                  <p class="muted text-s" role="status">
                    {tr(copyState === 'ok' ? 'logCopied' : 'logFailed')}
                  </p>
                )}
                <details open={copyState === 'fail'}>
                  <summary class="text-s">{tr('logShow')}</summary>
                  <pre class="car-log-text">{logText()}</pre>
                </details>
              </div>
            )}
            <div class="car-actions">
              {kind === 'lesson' && onNext && summary.finished && (
                <button type="button" class="btn btn-primary btn-l" onClick={onNext}>
                  {tr('next')}
                </button>
              )}
              {kind === 'practice' && onAgain && (
                <button type="button" class="btn btn-primary btn-l" onClick={onAgain}>
                  {tr('againRound')}
                </button>
              )}
              <button type="button" class="btn btn-l" onClick={onClose}>
                {tr('done')}
              </button>
            </div>
          </div>
        )}
      </main>

      {(v.phase === 'listening' || v.phase === 'playing' || v.phase === 'feedback') && (
        <footer class="car-foot">
          <button type="button" class="btn btn-l" onClick={() => press('repeat')} disabled={v.phase !== 'listening'}>
            <Icon name="replay" /> {tr('again')}
          </button>
          <button type="button" class="btn btn-l" onClick={() => press('skip')} disabled={v.phase !== 'listening'}>
            {tr('dunno')}
          </button>
        </footer>
      )}
    </div>
  );
  return createPortal(body, document.body);
}
