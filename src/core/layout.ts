/**
 * Ring-Layout des Morse-Baums.
 *
 * Die Antenne sitzt in der Mitte. Erstes Zeichen: Punkt nach links, Strich nach rechts.
 * Jedes weitere Zeichen: Punkt nach oben, Strich nach unten. Der Ring ist die Anzahl der Zeichen.
 * Dadurch liegen sich Spiegelbilder (Punkt und Strich getauscht) genau gegenüber.
 */

export const VIEW = 360;
export const CENTER = VIEW / 2;
/** Ring 5 trägt die Ziffern, Ring 6 die Satzzeichen; beide zeigt die Karte nur, wenn sie gebraucht werden. */
export const RING_R = [0, 42, 84, 124, 160, 198, 236];

/** Halbe Kantenlänge des sichtbaren Ausschnitts für eine Karte mit so vielen Ringen. */
export function viewHalf(depth: number): number {
  return depth <= 4 ? CENTER : RING_R[depth] + 24;
}

/**
 * Ziffern liegen im fünften Ring dichter, als ihre Knoten breit sind (5 neben 6, 9 neben 0).
 * Sie rücken deshalb auf feste Plätze im Abstand von 9 Grad; angegeben ist der Winkel ab 12 Uhr auf der eigenen Seite.
 */
const FIXED_ANGLE: Record<string, number> = {
  '.....': 4.5, '....-': 13.5, '...--': 22.5, '.----': 175.5,
  '-....': 4.5, '---..': 157.5, '----.': 166.5, '-----': 175.5,
};

export interface Pos {
  x: number;
  y: number;
  /** Winkel in Grad, im Uhrzeigersinn ab 12 Uhr */
  angle: number;
  r: number;
}

const rad = (deg: number) => (deg * Math.PI) / 180;

function polar(r: number, angle: number): { x: number; y: number } {
  return { x: CENTER + r * Math.sin(rad(angle)), y: CENTER - r * Math.cos(rad(angle)) };
}

export function nodePos(code: string): Pos {
  if (code === '') return { x: CENTER, y: CENTER, angle: 0, r: 0 };
  let lo = 0;
  let hi = 180;
  for (const s of code.slice(1)) {
    const mid = (lo + hi) / 2;
    if (s === '.') hi = mid;
    else lo = mid;
  }
  const fromTop = FIXED_ANGLE[code] ?? (lo + hi) / 2;
  const angle = code[0] === '-' ? fromTop : 360 - fromTop;
  const r = RING_R[code.length];
  return { ...polar(r, angle), angle, r };
}

const f = (n: number) => n.toFixed(2);

/** Leitung vom Elternknoten zum Knoten: radial hinaus, auf halbem Weg ein Bogen, radial zum Ziel. */
export function edgePath(code: string): string {
  const child = nodePos(code);
  const parent = nodePos(code.slice(0, -1));
  if (code.length === 1) return `M${f(parent.x)} ${f(parent.y)}L${f(child.x)} ${f(child.y)}`;
  const rm = (parent.r + child.r) / 2;
  const a = polar(rm, parent.angle);
  const b = polar(rm, child.angle);
  const sweep = child.angle > parent.angle ? 1 : 0;
  return `M${f(parent.x)} ${f(parent.y)}L${f(a.x)} ${f(a.y)}A${f(rm)} ${f(rm)} 0 0 ${sweep} ${f(b.x)} ${f(b.y)}L${f(child.x)} ${f(child.y)}`;
}

/* ---------- Karten-Layout (rechteckig, wie eine Platine) ---------- */

/** Abstand zweier Knoten im Raster. */
export const CELL = 46;

export interface CardLayout {
  pos: Map<string, Pos>;
  path: Map<string, string>;
  /** Sichtbarer Ausschnitt: x, y, Breite, Höhe */
  box: [number, number, number, number];
}

/**
 * Feste Felder (Spalte, Zeile) der Zeichen mit fünf und sechs Tönen auf der rechten Kartenhälfte; die linke
 * Hälfte ist das Spiegelbild mit vertauschten Punkten und Strichen. Wo das gewohnte Feld schon einem Buchstaben
 * gehört, weicht das Zeichen aus: 3 und 2 zur Seite statt nach unten, 4 eine Zeile tiefer. Die namenlose
 * Zwischenstation zum Fragezeichen ist nur ein kleiner Punkt und sitzt schräg zwischen den Feldern.
 */
const CARD_DEEP: Record<string, [number, number]> = {
  '.....': [5, 0], // 5
  '....-': [4, 2], // 4
  '...--': [5, 1], // 3
  '..---': [3, 3], // 2
  '.----': [1, 8], // 1
  '..--.': [2.5, 3.5],
  '..--..': [4, 3.5], // ?
  '.-.-.': [3, 5],
  '.-.-.-': [3, 6], // .
};

/**
 * Rechteckige Karte: Die Antenne sitzt oben in der Mitte, Punkte beginnen nach rechts, Striche nach links.
 * Auf der rechten Hälfte führt jeder weitere Punkt nach rechts und jeder Strich nach unten, auf der linken
 * Hälfte gespiegelt: Strich nach links, Punkt nach unten. Ein Ast nach unten rückt so weit hinunter, dass der
 * Ast zur Seite Platz hat; dadurch kreuzt sich nichts, und Spiegelbilder (Punkt und Strich getauscht) liegen
 * sich gegenüber.
 *
 * Die Buchstaben stehen immer auf denselben Feldern. Ziffern und Satzzeichen kommen auf feste freie Felder
 * dazu (CARD_DEEP), ohne dass ein Buchstabe rückt.
 */
export function cardLayout(codes: string[]): CardLayout {
  const has = new Set(codes.filter((c) => c.length <= 4));
  const rows = new Map<string, number>();
  /** Zeilen, die der Ast ab diesem Knoten belegt. */
  const height = (code: string): number => {
    if (!has.has(code)) return 0;
    const hit = rows.get(code);
    if (hit !== undefined) return hit;
    const side = code[0];
    const other = side === '.' ? '-' : '.';
    const h = Math.max(1, height(code + side)) + height(code + other);
    rows.set(code, h);
    return h;
  };
  const pos = new Map<string, Pos>();
  const path = new Map<string, string>();
  let maxCol = 1;
  let maxRow = 0;
  const place = (code: string, col: number, row: number, from: { x: number; y: number }, across: boolean) => {
    if (!has.has(code)) return;
    const side = code[0];
    const other = side === '.' ? '-' : '.';
    const x = CENTER + (side === '.' ? 1 : -1) * col * CELL;
    const y = row * CELL;
    // Der Winkel dreht den Strich-Balken in Laufrichtung: quer liegend oder hochkant.
    pos.set(code, { x, y, angle: across ? 90 : 0, r: 0 });
    path.set(code, `M${f(from.x)} ${f(from.y)}L${f(x)} ${f(y)}`);
    maxCol = Math.max(maxCol, col);
    maxRow = Math.max(maxRow, row);
    place(code + side, col + 1, row, { x, y }, true);
    place(code + other, col, row + Math.max(1, height(code + side)), { x, y }, false);
  };
  const root = { x: CENTER, y: 0 };
  place('.', 1, 0, root, true);
  place('-', 1, 0, root, true);
  for (const code of codes) {
    if (code.length <= 4) continue;
    const mirrored = code[0] === '-';
    const spot = CARD_DEEP[mirrored ? code.replace(/[.-]/g, (m) => (m === '.' ? '-' : '.')) : code];
    const from = pos.get(code.slice(0, -1));
    if (!spot || !from) continue;
    const x = CENTER + (mirrored ? -1 : 1) * spot[0] * CELL;
    const y = spot[1] * CELL;
    pos.set(code, { x, y, angle: y === from.y ? 90 : 0, r: 0 });
    path.set(code, `M${f(from.x)} ${f(from.y)}L${f(x)} ${f(y)}`);
    maxCol = Math.max(maxCol, Math.ceil(spot[0]));
    maxRow = Math.max(maxRow, Math.ceil(spot[1]));
  }
  const pad = 30;
  const w = 2 * (maxCol * CELL + pad);
  return { pos, path, box: [CENTER - w / 2, -pad - 14, w, maxRow * CELL + 2 * pad + 14] };
}
