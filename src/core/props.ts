import { CELL, HALF, ISLAND, LAND_TOP, LIGHTHOUSE, LOTS, PLAZA, QUARTER_LOT, type Block } from './blocks';
import { random } from './random';
import { SEA } from './world';
import type { Vec } from './vec';

export type PropKind = 'car' | 'post' | 'bench' | 'crate' | 'boat';
/** `pos` es el centro. `yaw` siempre es múltiplo de un cuarto de vuelta. */
export interface Prop { kind: PropKind; pos: Vec; yaw: number; tint: number }

/** Mitad del tamaño de cada cosa. Su frente mira a -Z. */
export const HALF_SIZE: Record<PropKind, Vec> = {
  car: { x: 0.92, y: 0.68, z: 2.15 },
  post: { x: 0.3, y: 3.2, z: 0.3 },
  bench: { x: 0.95, y: 0.45, z: 0.32 },
  crate: { x: 0.6, y: 0.6, z: 0.6 },
  boat: { x: 1.1, y: 0.6, z: 2.9 },
};

/** Espacio que ocupa en su lugar. */
export function spanOf(p: Prop): { min: Vec; max: Vec } {
  const h = HALF_SIZE[p.kind], turned = Math.abs(Math.sin(p.yaw)) > 0.5;
  const x = turned ? h.z : h.x, z = turned ? h.x : h.z;
  return { min: { x: p.pos.x - x, y: p.pos.y - h.y, z: p.pos.z - z }, max: { x: p.pos.x + x, y: p.pos.y + h.y, z: p.pos.z + z } };
}

const AVENUES = [-200, -100, 0, 100, 200], QUARTER = Math.PI / 2;

export function makeProps(seed: number): Prop[] {
  const rnd = random(seed * 31 + 1), out: Prop[] = [];
  const put = (kind: PropKind, x: number, z: number, yaw: number, lift = 0) =>
    out.push({ kind, pos: { x, y: LAND_TOP + HALF_SIZE[kind].y + 0.005 + lift, z }, yaw, tint: rnd() });

  for (const street of AVENUES) for (const side of [-1, 1]) for (const turned of [false, true]) {
    // Autos en fila junto a la banqueta, lejos de los cruces.
    for (let t = -278; t <= 278; t += 7.5) {
      const cross = Math.abs(((t + 350) % 100) - 50);
      if (cross < 17 || rnd() > 0.26) continue;
      const lane = street + side * 9.4, yaw = side > 0 ? 0 : Math.PI;
      if (turned) put('car', t, lane, yaw + QUARTER); else put('car', lane, t, yaw);
    }
    for (let t = -275; t <= 275; t += 50) {
      if (turned) put('post', t, street + side * 12.6, side > 0 ? 0 : Math.PI);
      else put('post', street + side * 12.6, t, side > 0 ? QUARTER : -QUARTER);
    }
  }
  for (const k of [-24, -12, 0, 12, 24]) {
    put('bench', PLAZA.x + k, PLAZA.z - 30, Math.PI); put('bench', PLAZA.x + k, PLAZA.z + 30, 0);
    put('bench', PLAZA.x - 30, PLAZA.z + k, -QUARTER); put('bench', PLAZA.x + 30, PLAZA.z + k, QUARTER);
  }
  for (let x = -270; x <= 270; x += 36) put('bench', x, 296, Math.PI);
  for (const [cx, cz] of [[-234, 290], [-126, 290], [54, 290], [162, 290], [PLAZA.x + 11, PLAZA.z + 11], [PLAZA.x - 11, PLAZA.z - 11]]) {
    for (let row = 0; row < 3; row++) for (let i = 0; i < 3 - row; i++) {
      put('crate', cx + (i - (2 - row) / 2) * 1.24, cz, 0, row * 1.205);
    }
  }
  for (let x = -260; x <= 260; x += 40) {
    out.push({ kind: 'boat', pos: { x: x + rnd() * 8, y: SEA + FLOAT, z: 305 + rnd() * 5 }, yaw: rnd() < 0.5 ? QUARTER : -QUARTER, tint: rnd() });
  }
  return out;
}

/** Altura a la que flota el centro de un bote. */
export const FLOAT = 0.3;

export interface Tree extends Vec { palm: boolean }

/** Árboles y palmeras. Están plantados: la onda solo los sacude. */
export function makeTrees(seed: number, blocks: readonly Block[]): Tree[] {
  const rnd = random(seed * 17 + 3), out: Tree[] = [];
  const put = (x: number, z: number, palm = false) => out.push({ x, y: LAND_TOP, z, palm });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + 0.2;
    put(PLAZA.x + Math.cos(a) * 20, PLAZA.z + Math.sin(a) * 20);
  }
  // Banquetas: dos por cuadra y lado, entre los faroles.
  for (const street of AVENUES) for (const side of [-1, 1]) for (const lot of LOTS) for (const t of [lot - 12.5, lot + 12.5]) {
    if (rnd() < 0.8) put(street + side * 13.8, t);
    if (rnd() < 0.8) put(t, street + side * 13.8);
  }
  // Jardines donde no hay edificio.
  const buildings = blocks.filter((b) => b.kind === 'building');
  for (const cx of LOTS) for (const cz of LOTS) for (const dx of [-1, 1]) for (const dz of [-1, 1]) {
    const x = cx + dx * QUARTER_LOT, z = cz + dz * QUARTER_LOT;
    if (Math.hypot(x - PLAZA.x, z - PLAZA.z) < CELL / 2 || buildings.some((b) => x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z)) continue;
    for (const [a, b] of [[-7, -6], [6, -7], [0, 1], [-6, 7], [7, 6]]) put(x + a + rnd(), z + b + rnd());
  }
  // Palmeras por todo el malecón, menos donde se empieza y donde llega el puente.
  for (let t = -276; t <= 276; t += 24) {
    if (Math.abs(t) < 14) continue;
    put(t + rnd() * 3, HALF - 12.8, true);
    put(HALF - 12.8, t + rnd() * 2, true); put(12.8 - HALF, t + rnd() * 2, true); put(t + rnd() * 3, 12.8 - HALF, true);
  }
  for (let i = 0; i < 34; i++) {
    const x = ISLAND.x0 + 8 + rnd() * (ISLAND.x1 - ISLAND.x0 - 16), z = (rnd() * 2 - 1) * (ISLAND.z - 8);
    if (Math.abs(z) < 14 || Math.hypot(x - LIGHTHOUSE.x, z) < 20 || buildings.some((b) => x > b.min.x - 3 && x < b.max.x + 3 && z > b.min.z - 3 && z < b.max.z + 3)) continue;
    put(x, z, rnd() < 0.4);
  }
  return out;
}
