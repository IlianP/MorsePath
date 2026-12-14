/** Die Karte: der Morse-Baum als Ringplan. Lampen leuchten den Weg zu jedem Zeichen. */

import { signal } from '@preact/signals';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { DEEP_CODES, TREE_CODES, decode, prefixes, type Lang } from '../core/morse';
import { CENTER, RING_R, cardLayout, edgePath, nodePos, viewHalf } from '../core/layout';
import { settings } from '../core/store';

export interface BoardProps {
  lang: Lang;
  /** Codes der leuchtenden Knoten */
  lit?: string[];
  /** Code des Knotens, dessen Ton gerade klingt */
  sounding?: string | null;
  /** Position beim eigenen Tasten als Code-Anfang, '' = Antenne */
  cursor?: string | null;
  /** Zielcode: sein Weg wird gestrichelt angezeigt */
  hint?: string | null;
  /** Antippbare Zeichen, null = alle */
  enabled?: Set<string> | null;
  /** Bereits eingeführte Zeichen, null = alle */
  known?: Set<string> | null;
  marks?: Record<string, 'ok' | 'bad'>;
  onPick?: (ch: string, code: string) => void;
  /** Einmalige Einschalt-Animation */
  powerUp?: boolean;
  /** Anzahl der Ringe: 4 = Buchstaben, 5 = mit Ziffern, 6 = mit Satzzeichen. Ohne Angabe gilt boardDepth. */
  depth?: number;
  /** Form der Karte; ohne Angabe gilt die Einstellung */
  shape?: 'ring' | 'card';
  class?: string;
}

/**
 * Ringe der Karte, solange ein Ablauf läuft: Lektionen mit Ziffern oder Satzzeichen stellen hier 5 oder 6 ein,
 * damit die Karte während des ganzen Ablaufs gleich groß bleibt.
 */
export const boardDepth = signal(4);

interface Node {
  code: string;
  pos: { x: number; y: number; angle: number };
  d: string;
  dah: boolean;
  depth: number;
}

interface Layout {
  nodes: Node[];
  byCode: Map<string, Node>;
  /** Platz der Antenne */
  root: { x: number; y: number };
  box: [number, number, number, number];
}

const ALL_CODES = [...TREE_CODES, ...DEEP_CODES];
const layouts = new Map<string, Layout>();

/** Knoten, Leitungen und Ausschnitt für eine Kartenform und Ringzahl (einmal berechnet). */
function layoutFor(shape: 'ring' | 'card', depth: number): Layout {
  const key = `${shape}${depth}`;
  let l = layouts.get(key);
  if (l) return l;
  const codes = ALL_CODES.filter((c) => c.length <= depth);
  const card = shape === 'card' ? cardLayout(codes) : null;
  const nodes = codes.map((code) => ({
    code,
    pos: card ? card.pos.get(code)! : nodePos(code),
    d: card ? card.path.get(code)! : edgePath(code),
    dah: code.endsWith('-'),
    depth: code.length,
  }));
  const half = viewHalf(depth);
  l = {
    nodes,
    byCode: new Map(nodes.map((n) => [n.code, n])),
    root: { x: CENTER, y: card ? 0 : CENTER },
    box: card ? card.box : [CENTER - half, CENTER - half, 2 * half, 2 * half],
  };
  layouts.set(key, l);
  return l;
}

const LABEL = {
  de: { board: 'Morse-Baum', pick: 'Morse-Baum, Zeichen mit den Pfeiltasten wählen', antenna: 'Antenne', ok: 'richtig', bad: 'falsch' },
  en: { board: 'Morse tree', pick: 'Morse tree, choose a character with the arrow keys', antenna: 'Antenna', ok: 'correct', bad: 'wrong' },
};

type Dir = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown';

/** Nächster antippbarer Knoten in Pfeilrichtung: nah vor weit, seitlicher Versatz zählt doppelt. */
function neighbour(from: string, dir: Dir, codes: string[], BY_CODE: Map<string, Node>): string | null {
  const a = BY_CODE.get(from);
  if (!a) return null;
  let best: string | null = null;
  let bestScore = Infinity;
  for (const code of codes) {
    if (code === from) continue;
    const b = BY_CODE.get(code)!;
    const dx = b.pos.x - a.pos.x;
    const dy = b.pos.y - a.pos.y;
    const along = dir === 'ArrowLeft' ? -dx : dir === 'ArrowRight' ? dx : dir === 'ArrowUp' ? -dy : dy;
    const across = Math.abs(dir === 'ArrowLeft' || dir === 'ArrowRight' ? dy : dx);
    if (along < 6 || across > along * 1.6) continue;
    const score = along + across * 2;
    if (score < bestScore) {
      bestScore = score;
      best = code;
    }
  }
  return best;
}

const say = (code: string) =>
  code
    .split('')
    .map((s) => (s === '-' ? 'dah' : 'dit'))
    .join(' ');

/** Umriss in Knotenform: Kreis für Punkt, radial liegender Balken für Strich. */
function Outline({ dah, angle, grow, class: cls }: { dah: boolean; angle: number; grow: number; class: string }) {
  if (!dah) return <circle class={cls} r={13 + grow} />;
  const w = 22 + 2 * grow;
  const h = 34 + 2 * grow;
  return <rect class={cls} x={-w / 2} y={-h / 2} width={w} height={h} rx={w / 2} transform={`rotate(${angle})`} />;
}

export function Board(props: BoardProps) {
  const { lang, sounding = null, cursor = null, hint = null, enabled = null, known = null, marks, onPick } = props;
  const lit = new Set(props.lit ?? []);
  const depth = Math.min(6, Math.max(4, props.depth ?? boardDepth.value));
  const shape = props.shape ?? settings.value.map;
  const card = shape === 'card';
  const { nodes: NODES, byCode: BY_CODE, root, box } = layoutFor(shape, depth);
  // Was länger ist als die Karte tief (oder vom Weg der Zeichen abkommt): Die Marke bleibt am letzten Knoten stehen.
  let cursorAt = cursor ? cursor.slice(0, depth) : cursor;
  while (cursorAt && !BY_CODE.has(cursorAt)) cursorAt = cursorAt.slice(0, -1);
  const trail = new Set(cursorAt ? prefixes(cursorAt) : []);
  const hintPath = new Set(hint ? prefixes(hint) : []);
  const t = LABEL[lang];

  // Die Einschalt-Klasse wird nach dem Ablauf entfernt, damit sie spätere Zustände nicht überlagert.
  const [power, setPower] = useState(!!props.powerUp);
  useEffect(() => {
    if (!power) return;
    const id = window.setTimeout(() => setPower(false), 1500);
    return () => window.clearTimeout(id);
  }, [power]);

  const cursorNode = cursorAt === '' ? { pos: { ...root, angle: 0 }, dah: false } : cursorAt ? BY_CODE.get(cursorAt) : undefined;

  // Antippbare Knoten und die Leitungen, die zu ihnen führen.
  const tappable = useMemo(() => {
    if (!onPick) return [] as string[];
    return NODES.filter((n) => {
      const ch = decode(n.code, lang);
      return !!ch && (!enabled || enabled.has(ch));
    }).map((n) => n.code);
  }, [!onPick, enabled, lang, NODES]);
  const liveEdges = useMemo(() => {
    if (!enabled) return null;
    const out = new Set<string>();
    for (const n of NODES) {
      const ch = decode(n.code, lang);
      if (ch && enabled.has(ch)) prefixes(n.code).forEach((c) => out.add(c));
    }
    return out;
  }, [enabled, lang, NODES]);

  // Die Karte ist ein einziger Tab-Halt; die Pfeiltasten wandern von Knoten zu Knoten.
  const [rover, setRover] = useState('');
  const roverCode = tappable.includes(rover) ? rover : (tappable[0] ?? '');
  const move = (e: KeyboardEvent, from: string) => {
    let to: string | null = null;
    if (e.key === 'Home') to = tappable[0] ?? null;
    else if (e.key === 'End') to = tappable[tappable.length - 1] ?? null;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') to = neighbour(from, e.key, tappable, BY_CODE);
    else return;
    e.preventDefault();
    if (!to) return;
    const el = (e.currentTarget as SVGElement).ownerSVGElement?.querySelector<SVGElement>(`[data-code="${to}"]`);
    setRover(to);
    el?.focus();
  };

  return (
    <svg
      class={`bd${card ? ' bd-card' : ''}${power ? ' bd-pu' : ''}${sounding ? ' bd-live' : ''}${props.class ? ' ' + props.class : ''}`}
      viewBox={box.join(' ')}
      role="group"
      aria-label={tappable.length > 1 ? t.pick : t.board}
    >
      <defs>
        <radialGradient id="bd-glow-dit">
          <stop offset="0" stop-color="#84e6d6" stop-opacity="0.7" />
          <stop offset="0.45" stop-color="#84e6d6" stop-opacity="0.28" />
          <stop offset="1" stop-color="#84e6d6" stop-opacity="0" />
        </radialGradient>
        <radialGradient id="bd-glow-dah">
          <stop offset="0" stop-color="#ffb23f" stop-opacity="0.7" />
          <stop offset="0.45" stop-color="#ffb23f" stop-opacity="0.28" />
          <stop offset="1" stop-color="#ffb23f" stop-opacity="0" />
        </radialGradient>
      </defs>

      {card ? (
        <rect class="bd-face" x={box[0] + 0.5} y={box[1] + 0.5} width={box[2] - 1} height={box[3] - 1} rx="20" />
      ) : (
        <>
          <circle class="bd-face" cx={CENTER} cy={CENTER} r={box[2] / 2 - 0.5} />
          {RING_R.slice(1, depth + 1).map((r) => (
            <circle key={r} class="bd-ring" cx={CENTER} cy={CENTER} r={r} />
          ))}
          <g class="bd-nums" aria-hidden="true">
            {RING_R.slice(1, depth + 1).map((r, i) => (
              <g key={r} transform={`translate(${CENTER} ${CENTER + r})`}>
                <circle class="bd-num-bg" r="6.5" />
                <text class="bd-num" dy="2.9">
                  {i + 1}
                </text>
              </g>
            ))}
          </g>
        </>
      )}

      <g aria-hidden="true">
        {NODES.map((n) => (
          <path
            key={n.code}
            class={`bd-edge${liveEdges && !liveEdges.has(n.code) ? ' bd-edge-off' : ''}`}
            d={n.d}
            pathLength={1}
            style={{ '--k': n.depth }}
          />
        ))}
        {NODES.map((n) => (trail.has(n.code) ? <path key={n.code} class="bd-trail" d={n.d} /> : null))}
        {NODES.map((n) => (
          <path
            key={n.code}
            class={`bd-edge-lit ${n.dah ? 'bd-edge-dah' : 'bd-edge-dit'}${lit.has(n.code) ? ' bd-edge-on' : ''}`}
            d={n.d}
            pathLength={1}
          />
        ))}
        {NODES.map((n) => (hintPath.has(n.code) ? <path key={n.code} class="bd-hint" d={n.d} /> : null))}
      </g>

      <g aria-hidden="true">
        {NODES.map((n) => (
          <circle
            key={n.code}
            class={`bd-bloom${lit.has(n.code) ? ' bd-bloom-on' : ''}${sounding === n.code ? ' bd-bloom-snd' : ''}`}
            cx={n.pos.x}
            cy={n.pos.y}
            r={n.dah ? 34 : 30}
            fill={`url(#bd-glow-${n.dah ? 'dah' : 'dit'})`}
          />
        ))}
      </g>

      <g class="bd-antenna" transform={`translate(${root.x} ${root.y})`} role="img" aria-label={t.antenna}>
        <circle class="bd-mast" r="11" />
        <path class="bd-mast-glyph" d="M0 6.5V-6M0 -0.5L-5 -6M0 -0.5L5 -6" />
      </g>

      {NODES.map((n) => {
        const ch = decode(n.code, lang);
        const at = `translate(${n.pos.x.toFixed(2)} ${n.pos.y.toFixed(2)})`;
        if (!ch) {
          return (
            <g key={n.code} transform={at} aria-hidden="true">
              <g class="bd-node-in" style={{ '--k': n.depth }}>
                <circle class="bd-junction" r="2.6" />
              </g>
            </g>
          );
        }
        const isLit = lit.has(n.code);
        const can = !!onPick && (!enabled || enabled.has(ch));
        const off = !!enabled && !enabled.has(ch);
        const unknown = !!known && !known.has(ch);
        const mark = marks?.[ch];
        const cls =
          `bd-node ${n.dah ? 'bd-dah' : 'bd-dit'}` +
          (isLit ? ' bd-lit' : '') +
          (sounding === n.code ? ' bd-snd' : '') +
          (can ? ' bd-tap' : '') +
          (off ? ' bd-off' : '') +
          (unknown ? ' bd-unknown' : '');
        const label = `${ch}: ${say(n.code)}${mark ? `, ${t[mark]}` : ''}`;
        const interactive = can
          ? {
              role: 'button' as const,
              tabindex: n.code === roverCode ? 0 : -1,
              'data-code': n.code,
              onFocus: () => setRover(n.code),
              onClick: () => onPick!(ch, n.code),
              onKeyDown: (e: KeyboardEvent) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  if (!e.repeat) onPick!(ch, n.code);
                } else if (!e.ctrlKey && !e.metaKey && !e.altKey) {
                  move(e, n.code);
                }
              },
            }
          : { role: 'img' as const };
        return (
          <g key={n.code} class={cls} transform={at} aria-label={label} {...interactive}>
            <g class="bd-node-in" style={{ '--k': n.depth }}>
              {n.dah ? (
                <rect class="bd-glass" x="-11" y="-17" width="22" height="34" rx="11" transform={`rotate(${n.pos.angle})`} />
              ) : (
                <circle class="bd-glass" r="13" />
              )}
              <text class={`bd-letter${ch.length > 1 ? ' bd-letter-s' : ''}`} dy={ch.length > 1 ? 3.7 : /[ÄÖÜ]/.test(ch) ? 6 : 5.3}>
                {ch}
              </text>
              {hint === n.code && <Outline dah={n.dah} angle={n.pos.angle} grow={4} class="bd-hint-ring" />}
              {mark && <Outline dah={n.dah} angle={n.pos.angle} grow={3.5} class={`bd-mark bd-mark-${mark}`} />}
              {mark && (
                <g transform="translate(12 -13)">
                  <circle class={`bd-badge-${mark}`} r="6.5" />
                  <path class="bd-badge-glyph" d={mark === 'ok' ? 'M-3 0.2L-0.9 2.4L3.1 -2.2' : 'M-2.4 -2.4L2.4 2.4M2.4 -2.4L-2.4 2.4'} />
                </g>
              )}
            </g>
            <Outline dah={n.dah} angle={n.pos.angle} grow={5} class="bd-focus" />
            {can && <circle class="bd-hit" r="21" />}
          </g>
        );
      })}

      {cursorNode && (
        <g transform={`translate(${cursorNode.pos.x.toFixed(2)} ${cursorNode.pos.y.toFixed(2)})`} aria-hidden="true">
          <Outline dah={cursorNode.dah} angle={cursorNode.pos.angle} grow={cursorAt === '' ? 1.5 : 4} class="bd-cursor" />
        </g>
      )}
    </svg>
  );
}
