import { random } from './random';
import { clamp, lerp, vec, type Vec } from './vec';
import type { Box } from './world';

/** Lo que hay en las azoteas y además detiene al héroe. */
export type RoofKind = 'stairs' | 'tank' | 'vent' | 'board';
export type BlockKind = 'land' | 'building' | 'bridge' | 'fountain' | 'lighthouse' | RoofKind;
/** `style` solo lo usan los edificios: oficinas, franjas, piedra o ladrillo. `tint` va de 0 a 1. */
export interface Block extends Box { kind: BlockKind; style: number; tint: number }

export const LAND_TOP = 2;
/** Media cuadra de lado del barrio. */
export const HALF = 300;
export const ISLAND = { x0: 520, x1: 680, z: 70 } as const;
/** Sobre el malecón, mirando por la avenida central hacia la luna. */
export const START: Vec = { x: 0, y: 34, z: 292 };
/** Centro de la plaza y de su fuente. */
export const PLAZA: Vec = { x: 50, y: LAND_TOP, z: 50 };
export const LIGHTHOUSE: Vec = { x: 630, y: LAND_TOP, z: 0 };
/** Medidas de una ventana. Los edificios miden siempre ventanas completas. */
export const PANE = { w: 3.3, h: 3.7 } as const;
export const BRIDGE = { x0: 288, x1: 532, deck: 26, towers: [360, 470], top: 79 } as const;

export const CELL = 70;
const CELLS = 6, STREET = 30, FIRST = -((CELLS - 1) * (CELL + STREET)) / 2;
/** Centros de las 36 manzanas, sobre cualquiera de los dos ejes. */
export const LOTS = Array.from({ length: CELLS }, (_, i) => FIRST + i * (CELL + STREET));
/** Del centro de la manzana al de cada uno de sus cuatro edificios. */
export const QUARTER_LOT = 17.5;

const snap = (v: number) => Math.round(v / PANE.w) * PANE.w;

/** Todo lo sólido del barrio. Siempre igual con la misma semilla. */
export function makeBlocks(seed: number): Block[] {
  const rnd = random(seed);
  const out: Block[] = [
    { kind: 'land', min: vec(-HALF, -20, -HALF), max: vec(HALF, LAND_TOP, HALF), style: 0, tint: 0 },
    { kind: 'land', min: vec(ISLAND.x0, -20, -ISLAND.z), max: vec(ISLAND.x1, LAND_TOP, ISLAND.z), style: 0, tint: 0 },
  ];
  const put = (kind: BlockKind, x: number, z: number, w: number, d: number, from: number, to: number, style = 0, tint = 0) => {
    const b: Block = { kind, min: vec(x - w / 2, from, z - d / 2), max: vec(x + w / 2, to, z + d / 2), style, tint };
    out.push(b);
    return b;
  };
  /** Un edificio o un tramo suyo, medido en pisos. */
  const floors = (x: number, z: number, w: number, d: number, from: number, to: number, style: number, tint: number) => {
    const b = put('building', x, z, w, d, LAND_TOP + from * PANE.h, LAND_TOP + to * PANE.h, style, tint);
    b.min.x = snap(b.min.x); b.max.x = snap(b.max.x); b.min.z = snap(b.min.z); b.max.z = snap(b.max.z);
    return b;
  };
  const roofs: Block[] = [];

  LOTS.forEach((cx, i) => LOTS.forEach((cz, j) => {
    if (cx === PLAZA.x && cz === PLAZA.z) return;
    const tall = lerp(165, 35, clamp(Math.hypot(cx, cz) / 330));
    const landmark = i === 2 && j === 2;
    if (landmark || rnd() < 0.36) {
      const n = Math.round((landmark ? 177 : clamp(tall * lerp(0.75, 1.15, rnd()), 34, 165)) / PANE.h);
      const at = (k: number) => Math.max(2, Math.round(n * k)), style = landmark ? 2 : Math.floor(rnd() * 3), tint = rnd();
      const shape = landmark ? 0 : Math.floor(rnd() * 4);
      if (shape === 0) { // escalonada
        floors(cx, cz, 58, 58, 0, at(0.4), style, tint);
        floors(cx, cz, 44, 44, at(0.4), at(0.72), style, tint);
        roofs.push(floors(cx, cz, 28, 28, at(0.72), n, style, tint));
      } else if (shape === 1) { // dos torres sobre una base
        floors(cx, cz, 58, 58, 0, 4, style, tint);
        roofs.push(floors(cx - 17, cz - 12, 21, 30, 4, n, style, tint), floors(cx + 17, cz + 12, 21, 30, 4, Math.max(7, at(0.74)), style, tint));
      } else if (shape === 2) { // placa delgada
        floors(cx, cz, 58, 58, 0, 3, style, tint);
        const wide = rnd() < 0.5;
        roofs.push(floors(cx, cz, wide ? 52 : 24, wide ? 24 : 52, 3, n, style, tint));
      } else {
        floors(cx, cz, 56, 56, 0, at(0.55), style, tint);
        roofs.push(floors(cx, cz, 36, 36, at(0.55), n, style, tint));
      }
      return;
    }
    for (const dx of [-1, 1]) for (const dz of [-1, 1]) {
      if (rnd() < 0.09) continue; // queda un jardín
      const n = Math.max(3, Math.round(clamp(tall * lerp(0.28, 0.95, rnd()), 11, 150) / PANE.h));
      const style = n > 18 ? Math.floor(rnd() * 3) : [0, 2, 3, 3][Math.floor(rnd() * 4)];
      roofs.push(floors(cx + dx * QUARTER_LOT, cz + dz * QUARTER_LOT, lerp(22, 28, rnd()), lerp(22, 28, rnd()), 0, n, style, rnd()));
    }
  }));
  roofs.push(floors(576, 34, 16, 13, 0, 3, 3, 0.4), floors(600, -36, 13, 16, 0, 3, 2, 0.7));

  // Azoteas: una cosa por esquina a lo más, con paso libre entre ellas.
  for (const r of roofs) {
    const x = (r.min.x + r.max.x) / 2, z = (r.min.z + r.max.z) / 2, w = r.max.x - r.min.x, d = r.max.z - r.min.z, y = r.max.y;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]], turn = Math.floor(rnd() * 4);
    const corner = (k: number) => { const [a, b] = corners[(turn + k) % 4]; return [x + a * w * 0.22, z + b * d * 0.22]; };
    const [sx, sz] = corner(0);
    if (w > 15 && d > 15) put('stairs', sx, sz, 5, 4.4, y, y + 3.2, 0, rnd());
    if (r.style >= 2 && y < 90) { const [tx, tz] = corner(1); put('tank', tx, tz, 3.8, 3.8, y, y + 6.4, 0, rnd()); }
    else if (rnd() < 0.6) { const [vx, vz] = corner(1); put('vent', vx, vz, 4.4, 3, y, y + 1.9, 0, rnd()); }
    if (w > 20 && d > 20) {
      const [bx, bz] = corner(2);
      if (y > 20 && y < 85 && rnd() < 0.34) {
        if (rnd() < 0.5) put('board', x + Math.sign(bx - x) * (w / 2 - 0.75), z, 0.7, 13, y, y + 9.5, 0, rnd());
        else put('board', x, z + Math.sign(bz - z) * (d / 2 - 0.75), 13, 0.7, y, y + 9.5, 0, rnd());
      } else if (rnd() < 0.7) put('vent', bx, bz, 3, 4.4, y, y + 1.9, 0, rnd());
    }
  }

  // Puente colgante: el tablero descansa en pilares a cada lado y en dos torres.
  const { x0, x1, deck, towers, top } = BRIDGE;
  put('bridge', (x0 + x1) / 2, 0, x1 - x0, 22, deck - 2, deck);
  for (const x of [x0 + 3, x1 - 3]) for (const z of [-8.5, 8.5]) put('bridge', x, z, 4, 4, LAND_TOP, deck - 2);
  for (const x of towers) {
    for (const z of [-14, 14]) put('bridge', x, z, 6, 6, -20, top - 5);
    put('bridge', x, 0, 6, 34, top - 5, top);
    put('bridge', x, 0, 4, 22, 47, 50);
  }

  // Fuente: tres cajas forman un octágono.
  for (const [w, d] of [[14, 5.8], [10, 10], [5.8, 14]]) put('fountain', PLAZA.x, PLAZA.z, w, d, LAND_TOP, LAND_TOP + 0.8);
  put('fountain', PLAZA.x, PLAZA.z, 2, 2, LAND_TOP + 0.8, LAND_TOP + 4.6);

  const L = LIGHTHOUSE;
  put('lighthouse', L.x, L.z, 20, 20, LAND_TOP, LAND_TOP + 4);
  put('lighthouse', L.x, L.z, 9, 9, LAND_TOP + 4, LAND_TOP + 42);
  put('lighthouse', L.x, L.z, 13, 13, LAND_TOP + 42, LAND_TOP + 43.2);
  put('lighthouse', L.x, L.z, 6, 6, LAND_TOP + 43.2, LAND_TOP + 50);
  return out;
}
