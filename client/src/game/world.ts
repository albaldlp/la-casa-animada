// World geometry in video pixels (1680×720), traced from a frame of the
// house video. One navigation grid is the single source of truth for
// movement, click-to-move pathfinding and NPC wandering, so what the
// pathfinder routes through is exactly what the feet can walk on.
//
// Model, like a 2.5D game: collision is a small ellipse at the feet
// (smaller than the sprite). Floors reach the inner edge of every wall
// and partition; the thickness of walls is never floor, so nobody can
// stand on top of a wall. Furniture and the people drawn in the
// background are solid obstacles. Rooms connect through wide, real
// openings in the drawing: around the south end of the bar into the
// kitchen, either side of the big sofa between salón and TV zone, the
// south gap into the games room, the east corridor past the ping-pong
// table into the bathroom, and the entrance door.
export const WORLD_W = 1680;
export const WORLD_H = 720;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Pt {
  x: number;
  y: number;
}

export interface Zone {
  id: string;
  label: string;
  rect: Rect;
}

export const ZONES: Zone[] = [
  { id: "cocina", label: "Cocina", rect: { x: 1065, y: 150, w: 390, h: 210 } },
  { id: "bano", label: "Baño", rect: { x: 1265, y: 440, w: 250, h: 215 } },
  { id: "juegos", label: "Juegos", rect: { x: 890, y: 380, w: 365, h: 275 } },
  { id: "salon", label: "Salón", rect: { x: 400, y: 150, w: 665, h: 245 } },
  { id: "tv", label: "Zona de TV", rect: { x: 360, y: 395, w: 530, h: 260 } },
  { id: "entrada", label: "Entrada", rect: { x: 200, y: 320, w: 210, h: 335 } },
];

type Poly = Pt[];
const poly = (pts: Array<[number, number]>): Poly => pts.map(([x, y]) => ({ x, y }));
const rectPoly = (r: Rect): Poly =>
  poly([
    [r.x, r.y],
    [r.x + r.w, r.y],
    [r.x + r.w, r.y + r.h],
    [r.x, r.y + r.h],
  ]);

// Walkable floors, traced to the inner face of each wall. The upper
// floor (salón + cocina) is one open space around the bar; its south
// edge steps up where the games-room partition begins, so the wall cap
// and trophy shelf below the kitchen are never floor. The salón meets
// the TV zone along y=390 (open plan, split by the big sofa), and the
// TV zone meets the games room along x=888 (split by the chaise and
// the blue sofa, open at the south end).
const FLOORS: Poly[] = [
  // Salón (verde) + cocina (rosa)
  poly([
    [462, 162], [1450, 162], [1450, 356], [888, 356],
    [888, 390], [405, 390],
  ]),
  // Zona de TV (melocotón)
  poly([
    [462, 390], [888, 390], [888, 650], [358, 650],
    [358, 565], [405, 515], [445, 460], [462, 430],
  ]),
  // Juegos (azul)
  rectPoly({ x: 888, y: 448, w: 358, h: 202 }),
  // Baño (baldosas)
  rectPoly({ x: 1268, y: 512, w: 240, h: 138 }),
  // Entrada: patio, escaleras y rellano entre los muros diagonales
  poly([
    [262, 336], [400, 336], [394, 428], [368, 478], [342, 542],
    [326, 612], [330, 650], [206, 650], [208, 596], [236, 580],
    [248, 512], [256, 432],
  ]),
];

// The two real door gaps that cross a partition: the entrance door
// (diagonal band past the triangular shelf to the peach floor) and the
// bathroom door at the south end of the games/bathroom wall, reached
// by the corridor east of the ping-pong table.
const PASSAGES: Poly[] = [
  poly([
    [348, 412], [402, 428], [462, 492], [505, 528],
    [505, 575], [455, 562], [400, 512], [355, 465],
  ]),
  rectPoly({ x: 1238, y: 574, w: 34, h: 46 }),
];

// Every person and piece of furniture drawn in the background is solid.
// Rects are the drawn extent of each object/person (trimmed only at
// plinths and chair legs where a real corridor squeezes past); the feet
// ellipse keeps the sprite from standing on top of anyone.
const OBSTACLE_RECTS: Rect[] = [
  // Salón
  { x: 492, y: 98, w: 55, h: 92 }, // estufa
  { x: 545, y: 105, w: 55, h: 80 }, // planta junto a la estufa
  { x: 508, y: 168, w: 150, h: 178 }, // mesa larga, sillas y comensales
  { x: 685, y: 288, w: 153, h: 100 }, // futbolín y jugadores
  { x: 788, y: 158, w: 42, h: 32 }, // pila de libros
  { x: 795, y: 118, w: 180, h: 75 }, // vitrina
  { x: 885, y: 148, w: 48, h: 62 }, // persona delante de la vitrina
  { x: 432, y: 308, w: 44, h: 80 }, // planta de la esquina del salón
  { x: 982, y: 108, w: 48, h: 62 }, // planta junto a la barra
  { x: 1032, y: 82, w: 38, h: 88 }, // lámpara de pie
  { x: 1015, y: 105, w: 52, h: 215 }, // barra y su base
  { x: 962, y: 198, w: 55, h: 118 }, // personas sentadas a la barra (oeste)
  { x: 1058, y: 158, w: 48, h: 86 }, // persona de pie a la barra (este)
  { x: 1068, y: 220, w: 48, h: 90 }, // taburetes este de la barra
  // Cocina
  { x: 1108, y: 108, w: 48, h: 72 }, // planta junto a la ventana
  { x: 1138, y: 100, w: 238, h: 96 }, // encimera
  { x: 1162, y: 138, w: 50, h: 74 }, // persona cocinando
  { x: 1362, y: 92, w: 86, h: 160 }, // nevera y persona delante
  { x: 1402, y: 232, w: 42, h: 50 }, // papelera
  { x: 1182, y: 202, w: 190, h: 136 }, // mesa redonda, sillas y comensales
  { x: 1380, y: 290, w: 72, h: 68 }, // cajas de verduras
  // Zona de TV. El pasillo entre sillón/mesa de centro y la tele queda
  // libre para cruzar por delante de la tele de lado a lado.
  { x: 525, y: 442, w: 98, h: 95 }, // sillón y persona sentada
  { x: 610, y: 380, w: 208, h: 84 }, // sofá grande y persona tumbada
  { x: 648, y: 462, w: 135, h: 78 }, // mesa de centro
  { x: 805, y: 435, w: 90, h: 170 }, // sofá chaise y persona tumbada
  { x: 575, y: 565, w: 170, h: 88 }, // tele
  // Juegos
  { x: 892, y: 368, w: 363, h: 82 }, // estantería, trofeos y diana
  { x: 1218, y: 430, w: 30, h: 30 }, // base de la lámpara
  { x: 902, y: 438, w: 80, h: 128 }, // sofá azul
  { x: 888, y: 522, w: 46, h: 76 }, // persona sentada junto al sofá azul
  { x: 1018, y: 465, w: 118, h: 138 }, // mesa de ping pong
  { x: 1022, y: 438, w: 66, h: 56 }, // persona al fondo de la mesa
  { x: 1092, y: 435, w: 122, h: 44 }, // cojines del rincón
  { x: 1030, y: 575, w: 60, h: 58 }, // persona al frente de la mesa
  { x: 1150, y: 565, w: 52, h: 56 }, // persona sentada en el suelo
  { x: 1224, y: 628, w: 24, h: 22 }, // plantas de la esquina
  // Baño
  { x: 1276, y: 492, w: 56, h: 78 }, // persona de pie
  { x: 1352, y: 458, w: 60, h: 88 }, // WC
  { x: 1412, y: 462, w: 96, h: 145 }, // bañera y persona dentro
  { x: 1338, y: 602, w: 170, h: 50 }, // lavabos
  // Entrada
  { x: 300, y: 348, w: 44, h: 64 }, // planta del rellano
];

const OBSTACLE_POLYS: Poly[] = [
  // Estantería triangular de la entrada (diagonal)
  poly([[402, 352], [462, 368], [462, 482], [408, 474]]),
  // Chimenea de la zona de TV (diagonal)
  poly([[365, 565], [410, 528], [460, 538], [462, 642], [370, 642]]),
  // Leña junto a la chimenea
  rectPoly({ x: 398, y: 618, w: 62, h: 30 }),
];

// --- Geometry helpers -------------------------------------------------------
function inRect(p: Pt, r: Rect): boolean {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

function inPoly(p: Pt, polygon: Poly): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (!a || !b) continue;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

interface Shape {
  poly: Poly;
  bbox: Rect;
}
const shape = (p: Poly): Shape => {
  const xs = p.map((q) => q.x);
  const ys = p.map((q) => q.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { poly: p, bbox: { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y } };
};
const FLOOR_SHAPES = [...FLOORS, ...PASSAGES].map(shape);
const OBSTACLE_SHAPES = OBSTACLE_POLYS.map(shape);

function pointOnFloor(p: Pt): boolean {
  return FLOOR_SHAPES.some((s) => inRect(p, s.bbox) && inPoly(p, s.poly));
}
function pointBlocked(p: Pt): boolean {
  if (OBSTACLE_RECTS.some((r) => inRect(p, r))) return true;
  return OBSTACLE_SHAPES.some((s) => inRect(p, s.bbox) && inPoly(p, s.poly));
}

// Feet footprint: a small ellipse under the sprite. The whole ellipse
// must fit on floor and clear of furniture, so feet never overlap a
// wall's thickness or stand on a person, while corridors only need to
// be a little wider than the ellipse to feel generous.
export const FOOT_RX = 10;
export const FOOT_RY = 6;
const FOOT_SAMPLES: Pt[] = (() => {
  const pts: Pt[] = [{ x: 0, y: 0 }];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    pts.push({ x: Math.cos(a) * FOOT_RX, y: Math.sin(a) * FOOT_RY });
  }
  return pts;
})();

function footprintFits(p: Pt): boolean {
  for (const s of FOOT_SAMPLES) {
    const q = { x: p.x + s.x, y: p.y + s.y };
    if (!pointOnFloor(q) || pointBlocked(q)) return false;
  }
  return true;
}

// --- Navigation grid --------------------------------------------------------
// 4px cells; a cell is walkable when the feet ellipse fits at its
// centre. Movement collision, A* and nearest-point searches all read
// this grid, so they can never disagree about a corridor.
const CELL = 4;
const COLS = Math.ceil(WORLD_W / CELL);
const ROWS = Math.ceil(WORLD_H / CELL);
const grid: boolean[] = (() => {
  const cells: boolean[] = new Array(COLS * ROWS).fill(false);
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      cells[row * COLS + col] = footprintFits({ x: col * CELL + CELL / 2, y: row * CELL + CELL / 2 });
    }
  }
  return cells;
})();

const cellCenter = (col: number, row: number): Pt => ({ x: col * CELL + CELL / 2, y: row * CELL + CELL / 2 });

export function isWalkable(p: Pt): boolean {
  const col = Math.floor(p.x / CELL);
  const row = Math.floor(p.y / CELL);
  if (col < 0 || row < 0 || col >= COLS || row >= ROWS) return false;
  return grid[row * COLS + col] ?? false;
}

export function zoneAt(p: Pt): Zone | null {
  for (const zone of ZONES) {
    if (inRect(p, zone.rect)) return zone;
  }
  return null;
}

// Nearest walkable point to p (p itself when already walkable), searched
// over grid cells in widening rings.
export function nearestWalkable(p: Pt): Pt | null {
  if (isWalkable(p)) return p;
  const col0 = Math.max(0, Math.min(COLS - 1, Math.floor(p.x / CELL)));
  const row0 = Math.max(0, Math.min(ROWS - 1, Math.floor(p.y / CELL)));
  for (let radius = 1; radius < 90; radius++) {
    let best: Pt | null = null;
    let bestDist = Infinity;
    for (let dr = -radius; dr <= radius; dr++) {
      for (let dc = -radius; dc <= radius; dc++) {
        if (Math.max(Math.abs(dr), Math.abs(dc)) !== radius) continue;
        const c = col0 + dc;
        const r = row0 + dr;
        if (c < 0 || r < 0 || c >= COLS || r >= ROWS || !grid[r * COLS + c]) continue;
        const candidate = cellCenter(c, r);
        const dist = Math.hypot(candidate.x - p.x, candidate.y - p.y);
        if (dist < bestDist) {
          bestDist = dist;
          best = candidate;
        }
      }
    }
    if (best) return best;
  }
  return null;
}

function lineClear(a: Pt, b: Pt): boolean {
  const dist = Math.hypot(b.x - a.x, b.y - a.y);
  const steps = Math.max(1, Math.ceil(dist / 2));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (!isWalkable({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })) return false;
  }
  return true;
}

// Stricter check for path smoothing shortcuts: the segment plus a small
// perpendicular margin must be walkable, so following the shortcut can
// never clip a blocked cell corner. In the tightest corridors this
// fails and the path simply stays dense there.
function lineClearWithMargin(a: Pt, b: Pt, dynBlocked?: (p: Pt) => boolean): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return isWalkable(b);
  const px = (-dy / dist) * 4;
  const py = (dx / dist) * 4;
  const steps = Math.max(1, Math.ceil(dist / 1.5));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = a.x + dx * t;
    const y = a.y + dy * t;
    if (!isWalkable({ x, y })) return false;
    if (dynBlocked && dynBlocked({ x, y })) return false;
    if (!isWalkable({ x: x + px, y: y + py })) return false;
    if (!isWalkable({ x: x - px, y: y - py })) return false;
  }
  return true;
}

// --- A* over the nav grid ---------------------------------------------------
const DIRS = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [1, -1], [-1, 1], [-1, -1],
] as const;

function nearestWalkableCell(p: Pt): number {
  const near = nearestWalkable(p);
  const q = near ?? p;
  const col = Math.max(0, Math.min(COLS - 1, Math.floor(q.x / CELL)));
  const row = Math.max(0, Math.min(ROWS - 1, Math.floor(q.y / CELL)));
  return row * COLS + col;
}

// A* from start to goal cell. Returns cell indices start..goal, or null
// when the goal is in a pocket the house drawing leaves unreachable.
function astar(start: number, goal: number, cellOk: (idx: number) => boolean = (idx) => grid[idx] ?? false): number[] | null {
  if (start === goal) return [start];
  const goalCol = goal % COLS;
  const goalRow = Math.floor(goal / COLS);
  const cameFrom = new Int32Array(COLS * ROWS).fill(-1);
  const gScore = new Float64Array(COLS * ROWS).fill(Infinity);
  const closed = new Uint8Array(COLS * ROWS);
  gScore[start] = 0;
  // Binary heap of [fScore, index] packed into parallel arrays.
  const heapF: number[] = [];
  const heapI: number[] = [];
  const push = (f: number, idx: number) => {
    heapF.push(f);
    heapI.push(idx);
    let i = heapF.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if ((heapF[parent] ?? Infinity) <= (heapF[i] ?? Infinity)) break;
      [heapF[parent], heapF[i]] = [heapF[i] as number, heapF[parent] as number];
      [heapI[parent], heapI[i]] = [heapI[i] as number, heapI[parent] as number];
      i = parent;
    }
  };
  const pop = (): number => {
    const top = heapI[0] as number;
    const lastF = heapF.pop() as number;
    const lastI = heapI.pop() as number;
    if (heapF.length > 0) {
      heapF[0] = lastF;
      heapI[0] = lastI;
      let i = 0;
      for (;;) {
        const left = i * 2 + 1;
        const right = left + 1;
        let smallest = i;
        if (left < heapF.length && (heapF[left] ?? Infinity) < (heapF[smallest] ?? Infinity)) smallest = left;
        if (right < heapF.length && (heapF[right] ?? Infinity) < (heapF[smallest] ?? Infinity)) smallest = right;
        if (smallest === i) break;
        [heapF[smallest], heapF[i]] = [heapF[i] as number, heapF[smallest] as number];
        [heapI[smallest], heapI[i]] = [heapI[i] as number, heapI[smallest] as number];
        i = smallest;
      }
    }
    return top;
  };
  const heuristic = (idx: number) => Math.hypot((idx % COLS) - goalCol, Math.floor(idx / COLS) - goalRow);
  push(heuristic(start), start);
  while (heapF.length > 0) {
    const current = pop();
    if (current === goal) {
      const path: number[] = [];
      let idx = goal;
      while (idx !== -1) {
        path.push(idx);
        idx = cameFrom[idx] ?? -1;
      }
      return path.reverse();
    }
    if (closed[current]) continue;
    closed[current] = 1;
    const cc = current % COLS;
    const cr = Math.floor(current / COLS);
    for (const [dc, dr] of DIRS) {
      const c = cc + dc;
      const r = cr + dr;
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS) continue;
      const idx = r * COLS + c;
      if (!cellOk(idx) || closed[idx]) continue;
      // No corner cutting through wall/furniture corners.
      if (dc !== 0 && dr !== 0 && (!cellOk(cr * COLS + c) || !cellOk(r * COLS + cc))) continue;
      const tentative = (gScore[current] ?? Infinity) + Math.hypot(dc, dr);
      if (tentative < (gScore[idx] ?? Infinity)) {
        gScore[idx] = tentative;
        cameFrom[idx] = current;
        push(tentative + heuristic(idx), idx);
      }
    }
  }
  return null;
}

// When the destination sits in an unreachable pocket of the drawing,
// route to the reachable walkable cell closest to it instead of
// failing silently.
function closestReachable(start: number, target: Pt, cellOk: (idx: number) => boolean = (idx) => grid[idx] ?? false): number {
  const seen = new Uint8Array(COLS * ROWS);
  const queue: number[] = [start];
  seen[start] = 1;
  let best = start;
  let bestDist = Infinity;
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head] as number;
    const center = cellCenter(current % COLS, Math.floor(current / COLS));
    const dist = Math.hypot(center.x - target.x, center.y - target.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = current;
    }
    const cc = current % COLS;
    const cr = Math.floor(current / COLS);
    for (const [dc, dr] of DIRS) {
      const c = cc + dc;
      const r = cr + dr;
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS) continue;
      const idx = r * COLS + c;
      if (!cellOk(idx) || seen[idx]) continue;
      if (dc !== 0 && dr !== 0 && (!cellOk(cr * COLS + c) || !cellOk(r * COLS + cc))) continue;
      seen[idx] = 1;
      queue.push(idx);
    }
  }
  return best;
}

// Click-to-move / NPC path: waypoints from `from` to the destination
// (or the nearest reachable walkable point to it), smoothed so walking
// looks natural instead of grid-bound. Every segment is collision-free
// for the feet ellipse.
export function findPath(from: Pt, to: Pt, blockers: Pt[] = []): Pt[] {
  const target = nearestWalkable(to);
  if (!target) return [];
  // People standing in a corridor are dynamic obstacles: route around
  // them when another way exists (they also step aside). Cells near
  // the start/destination stay usable so nobody routes away from
  // someone standing right next to them.
  const dynBlocked = (p: Pt): boolean =>
    blockers.some((b) => Math.hypot(p.x - b.x, p.y - b.y) < 25) &&
    Math.hypot(p.x - from.x, p.y - from.y) > 48 &&
    Math.hypot(p.x - target.x, p.y - target.y) > 48;
  const cellOk = (idx: number): boolean =>
    (grid[idx] ?? false) &&
    !dynBlocked(cellCenter(idx % COLS, Math.floor(idx / COLS)));
  // Starting from a non-walkable cell (a corner clip while following a
  // previous path): first step back onto walkable floor, then route.
  if (!isWalkable(from)) {
    const escape = nearestWalkable(from);
    if (escape && Math.hypot(escape.x - from.x, escape.y - from.y) > 2) {
      return [escape, ...findPath(escape, target, blockers)];
    }
  }
  if (lineClearWithMargin(from, target, dynBlocked)) return [target];
  const start = nearestWalkableCell(from);
  let goal = nearestWalkableCell(target);
  let cells = astar(start, goal, cellOk);
  if (!cells && blockers.length > 0) cells = astar(start, goal);
  if (!cells) {
    goal = closestReachable(start, target, cellOk);
    cells = astar(start, goal, cellOk) ?? astar(start, goal);
    if (!cells) return [];
  }
  const points: Pt[] = cells.map((idx) => cellCenter(idx % COLS, Math.floor(idx / COLS)));
  // End at the exact destination when it is walkable and reachable in a
  // straight line from the last cells; otherwise the goal cell centre.
  const last = points[points.length - 1];
  if (last && goal === nearestWalkableCell(target) && lineClear(last, target)) points.push(target);
  // Shortcut smoothing: from each anchor, jump to the furthest point
  // still reachable in a straight line with margin. Adjacent cells are
  // always safe to step between directly, so dense stretches through
  // tight corridors still follow cleanly.
  const smoothed: Pt[] = [];
  let anchor = from;
  let i = 0;
  while (i < points.length) {
    let furthest = i;
    for (let j = points.length - 1; j > i; j--) {
      const candidate = points[j];
      if (candidate && lineClearWithMargin(anchor, candidate, dynBlocked)) {
        furthest = j;
        break;
      }
    }
    const next = points[furthest];
    if (!next) break;
    if (Math.hypot(next.x - anchor.x, next.y - anchor.y) > 2) smoothed.push(next);
    anchor = next;
    i = furthest + 1;
  }
  return smoothed;
}

// --- Movement with collision ------------------------------------------------
// Characters are solid to each other: nobody walks over anybody else.
// Moving away from someone already close is always allowed, so nobody
// gets stuck against a person.
export const BODY_RADIUS = 30;
export interface Blocker extends Pt {
  radius?: number;
}
export function bodyClear(from: Pt, to: Pt, blockers: Blocker[]): boolean {
  return blockers.every((b) => {
    const next = Math.hypot(to.x - b.x, to.y - b.y);
    return next >= (b.radius ?? BODY_RADIUS) || next >= Math.hypot(from.x - b.x, from.y - b.y);
  });
}

// Move by (dx, dy) in small substeps, axis by axis, so the character
// slides along walls, furniture and people instead of sticking. When a
// single-axis move is blocked by a corner (a doorway edge, a table
// corner), a gentle perpendicular slip nudges the feet around it, the
// way platformers forgive near-misses. Returns true if it moved.
export function moveWithCollision(pos: Pt, dx: number, dy: number, blockers: Blocker[] = []): boolean {
  // Feet ended up in a non-walkable cell (corner clip): step back onto
  // walkable floor first, whatever direction was pressed.
  if (!isWalkable(pos)) {
    const escape = nearestWalkable(pos);
    if (escape) {
      const ex = escape.x - pos.x;
      const ey = escape.y - pos.y;
      const dist = Math.hypot(ex, ey);
      const step = Math.min(dist, Math.max(3, Math.hypot(dx, dy)));
      if (dist > 0.5) {
        pos.x += (ex / dist) * step;
        pos.y += (ey / dist) * step;
        return true;
      }
    }
  }
  let moved = false;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 3));
  for (let i = 0; i < steps; i++) {
    const sx = dx / steps;
    const sy = dy / steps;
    if (sx !== 0) {
      const nextX = { x: pos.x + sx, y: pos.y };
      if (isWalkable(nextX) && bodyClear(pos, nextX, blockers)) {
        pos.x += sx;
        moved = true;
      } else if (sy === 0) {
        moved = cornerSlip(pos, sx, 0, blockers) || moved;
      }
    }
    if (sy !== 0) {
      const nextY = { x: pos.x, y: pos.y + sy };
      if (isWalkable(nextY) && bodyClear(pos, nextY, blockers)) {
        pos.y += sy;
        moved = true;
      } else if (sx === 0) {
        moved = cornerSlip(pos, 0, sy, blockers) || moved;
      }
    }
  }
  return moved;
}

// Blocked moving along one axis: if shifting a few pixels sideways
// would clear the corner, drift sideways while pressing forward.
function cornerSlip(pos: Pt, sx: number, sy: number, blockers: Blocker[]): boolean {
  for (const offset of [4, -4, 8, -8, 12, -12, 16, -16]) {
    const shifted =
      sx !== 0 ? { x: pos.x, y: pos.y + offset } : { x: pos.x + offset, y: pos.y };
    const forward =
      sx !== 0 ? { x: shifted.x + sx * 3, y: shifted.y } : { x: shifted.x, y: shifted.y + sy * 3 };
    if (isWalkable(shifted) && isWalkable(forward) && bodyClear(pos, shifted, blockers)) {
      const drift = Math.sign(offset) * Math.min(2.5, Math.abs(offset));
      const next = sx !== 0 ? { x: pos.x, y: pos.y + drift } : { x: pos.x + drift, y: pos.y };
      if (isWalkable(next) && bodyClear(pos, next, blockers)) {
        pos.x = next.x;
        pos.y = next.y;
        return true;
      }
    }
  }
  return false;
}

// --- NPC wandering ----------------------------------------------------------
// Visitors pause only in open spots inside rooms — never in doorways or
// corridors — so they never park where the player needs to pass.
const NPC_SPOTS: Pt[] = [
  { x: 730, y: 240 }, // salón, centro
  { x: 875, y: 300 }, // salón, junto a la barra
  { x: 655, y: 362 }, // salón, sur de la mesa larga
  { x: 1150, y: 318 }, // cocina, rincón suroeste
  { x: 545, y: 425 }, // zona de TV, noroeste
  { x: 520, y: 612 }, // zona de TV, suroeste
  { x: 1190, y: 498 }, // juegos, noreste
  { x: 972, y: 602 }, // juegos, suroeste
  { x: 1315, y: 588 }, // baño, junto a los lavabos
];

export function randomNpcSpot(avoid: Pt[] = []): Pt {
  for (let tries = 0; tries < 40; tries++) {
    const spot = NPC_SPOTS[Math.floor(Math.random() * NPC_SPOTS.length)];
    if (!spot) continue;
    const p = {
      x: spot.x + (Math.random() - 0.5) * 44,
      y: spot.y + (Math.random() - 0.5) * 30,
    };
    if (!isWalkable(p)) continue;
    if (avoid.some((a) => Math.hypot(p.x - a.x, p.y - a.y) < 130)) continue;
    return p;
  }
  return { x: 730, y: 240 };
}

// A nearby point an NPC can step to so it stops blocking the player:
// walkable, further from the player than it is now, and reachable by a
// short path that never has to squeeze past the player.
export function stepAsidePoint(npc: Pt, player: Pt): Pt | null {
  let best: Pt | null = null;
  let bestScore = -Infinity;
  const currentDist = Math.hypot(npc.x - player.x, npc.y - player.y);
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    for (const radius of [58, 82, 110]) {
      const candidate = {
        x: npc.x + Math.cos(angle) * radius,
        y: npc.y + Math.sin(angle) * radius * 0.8,
      };
      if (!isWalkable(candidate)) continue;
      const distToPlayer = Math.hypot(candidate.x - player.x, candidate.y - player.y);
      if (distToPlayer < currentDist + 24) continue;
      if (!lineClear(npc, candidate)) continue;
      const score = distToPlayer - radius * 0.4;
      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }
  }
  return best;
}

// --- Interaction spots ------------------------------------------------------
export interface Spot {
  id: "futbolin" | "pingpong" | "tv" | "cocina" | "bano";
  label: string;
  at: Pt;
  radius: number;
}

export const SPOTS: Spot[] = [
  { id: "futbolin", label: "Jugar al futbolín", at: { x: 760, y: 340 }, radius: 110 },
  { id: "pingpong", label: "Jugar al ping pong", at: { x: 1075, y: 625 }, radius: 118 },
  { id: "tv", label: "Encender la tele", at: { x: 655, y: 560 }, radius: 115 },
  { id: "cocina", label: "Preparar algo rico", at: { x: 1160, y: 300 }, radius: 98 },
  { id: "bano", label: "Baño de burbujas", at: { x: 1345, y: 580 }, radius: 100 },
];

// Clear spot on the TV-zone rug, with open floor toward every room.
export const PLAYER_START: Pt = { x: 500, y: 615 };
