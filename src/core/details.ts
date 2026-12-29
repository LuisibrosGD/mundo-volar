import { HALF, ISLAND, LAND_TOP, LOTS, PANE, START, type Block } from './blocks';
import { random } from './random';
import { vec, type Vec } from './vec';

/** Lo que solo se ve: el héroe lo atraviesa, para que nunca se atore en algo delgado. */
export type DetailKind = 'ledge' | 'awning' | 'mast' | 'rail' | 'rock';
/** `pos` es el centro y `size` el tamaño completo antes de girar. */
export interface Detail { kind: DetailKind; pos: Vec; size: Vec; yaw: number; tint: number }
/** Letrero encendido. `n` es hacia dónde mira; los verticales salen de la fachada. */
export interface Sign { pos: Vec; n: Vec; w: number; h: number; tall: boolean; art: number }

const QUARTER = Math.PI / 2;
/** Las cuatro caras de una caja: hacia dónde miran, su centro y su ancho. */
const faces = (b: Block) => {
  const x = (b.min.x + b.max.x) / 2, z = (b.min.z + b.max.z) / 2, w = b.max.x - b.min.x, d = b.max.z - b.min.z;
  return [
    { n: vec(0, 0, -1), x, z: b.min.z, wide: w, yaw: 0 }, { n: vec(0, 0, 1), x, z: b.max.z, wide: w, yaw: Math.PI },
    { n: vec(-1, 0, 0), x: b.min.x, z, wide: d, yaw: QUARTER }, { n: vec(1, 0, 0), x: b.max.x, z, wide: d, yaw: -QUARTER },
  ];
};
/** Si esa cara da a una avenida y no al patio de la manzana. */
const toStreet = (f: { x: number; z: number; n: Vec }) => {
  const v = f.n.x ? f.x : f.z, lot = LOTS.reduce((a, c) => (Math.abs(c - v) < Math.abs(a - v) ? c : a));
  return (v - lot) * (f.n.x + f.n.z) > 26 && Math.abs(v) < HALF;
};

export function makeDetails(seed: number, blocks: readonly Block[]): { details: Detail[]; signs: Sign[] } {
  const rnd = random(seed * 13 + 5), details: Detail[] = [], signs: Sign[] = [];
  const put = (kind: DetailKind, pos: Vec, size: Vec, yaw = 0, tint = rnd()) => details.push({ kind, pos, size, yaw, tint });

  for (const b of blocks) {
    if (b.kind === 'board') {
      const thinX = b.max.x - b.min.x < 1;
      signs.push({ pos: vec((b.min.x + b.max.x) / 2, b.max.y - 3.4, (b.min.z + b.max.z) / 2), n: thinX ? vec(1) : vec(0, 0, 1), w: 12.6, h: 6.3, tall: false, art: Math.floor(rnd() * 8) });
    }
    if (b.kind !== 'building') continue;
    const x = (b.min.x + b.max.x) / 2, z = (b.min.z + b.max.z) / 2, top = b.max.y, stone = b.style >= 2;
    // Pretil en la orilla de la azotea, y cornisa en los edificios de piedra y ladrillo.
    for (const f of faces(b)) {
      put('ledge', vec(f.x - f.n.x * 0.12, top + 0.45, f.z - f.n.z * 0.12), vec(f.wide + 0.3, 0.9, 0.34), f.yaw, b.tint);
      if (stone) put('ledge', vec(f.x + f.n.x * 0.25, top - 0.35, f.z + f.n.z * 0.25), vec(f.wide + 1, 0.5, 0.6), f.yaw, b.tint);
      if (b.min.y > LAND_TOP + 0.1 || !toStreet(f)) continue;
      if (stone || rnd() < 0.4) put('ledge', vec(f.x + f.n.x * 0.15, LAND_TOP + PANE.h, f.z + f.n.z * 0.15), vec(f.wide + 0.5, 0.35, 0.4), f.yaw, b.tint);
      // Toldos de los locales, cada uno del ancho de dos ventanas.
      const bays = Math.floor(f.wide / PANE.w / 2 + 0.01);
      for (let i = 0; i < bays; i++) {
        if (rnd() > 0.3) continue;
        const s = -f.wide / 2 + (i * 2 + 1) * PANE.w;
        put('awning', vec(f.x + (f.n.x ? 0 : s) + f.n.x * 0.75, LAND_TOP + 2.75, f.z + (f.n.z ? 0 : s) + f.n.z * 0.75), vec(PANE.w * 2 - 0.5, 0.75, 1.5), f.yaw);
      }
      if (top > 14 && rnd() < 0.24) {
        const s = (rnd() < 0.5 ? -1 : 1) * (f.wide / 2 - 1.2);
        signs.push({ pos: vec(f.x + (f.n.x ? 0 : s) + f.n.x * 1.15, LAND_TOP + 8.6, f.z + (f.n.z ? 0 : s) + f.n.z * 1.15), n: vec(f.n.z, 0, f.n.x), w: 1.9, h: 7.6, tall: true, art: Math.floor(rnd() * 8) });
      }
    }
    const covered = blocks.some((o) => o.kind === 'building' && Math.abs(o.min.y - top) < 0.1 && o.min.x < x + 25 && o.max.x > x - 25 && o.min.z < z + 25 && o.max.z > z - 25);
    if (!covered && top > 45) {
      const tall = top > 150 ? 26 : 7 + rnd() * 9;
      put('mast', vec(x, top + tall / 2, z), vec(tall > 20 ? 1.6 : 0.5, tall, tall > 20 ? 1.6 : 0.5));
    }
  }

  // Barandal del malecón y de la isla, con hueco bajo el puente para que no lo cruce.
  const fence = (x0: number, z0: number, x1: number, z1: number) => {
    const long = Math.hypot(x1 - x0, z1 - z0), n = Math.round(long / 6), alongX = Math.abs(x1 - x0) > 1;
    for (let i = 0; i < n; i++) put('rail', vec(x0 + ((x1 - x0) * (i + 0.5)) / n, LAND_TOP + 0.55, z0 + ((z1 - z0) * (i + 0.5)) / n), vec(long / n, 1.1, 0.12), alongX ? 0 : QUARTER, 0);
  };
  const e = HALF - 0.4;
  fence(-e, e, e, e); fence(-e, -e, e, -e); fence(-e, -e, -e, e); fence(e, -e, e, e);

  // Rocas en la orilla. Junto a los botes solo quedan las pegadas al muro.
  const shore = (x0: number, x1: number, z0: number, z1: number, out: number) => {
    for (const [ax, az, bx, bz, nx, nz] of [[x0, z0, x1, z0, 0, -1], [x0, z1, x1, z1, 0, 1], [x0, z0, x0, z1, -1, 0], [x1, z0, x1, z1, 1, 0]]) {
      const long = Math.hypot(bx - ax, bz - az);
      for (let s = 0; s < long; s += 1.6 + rnd() * 3.4) {
        const far = 0.4 + rnd() * (nz > 0 && out < 4 ? 1 : out), r = 1 + rnd() * (nz > 0 && out < 4 ? 1.1 : 2.2);
        put('rock', vec(ax + ((bx - ax) * s) / long + nx * far, 0.1 - far * 0.12 + rnd() * 0.3, az + ((bz - az) * s) / long + nz * far), vec(r * 1.3, r, r * 1.2), rnd() * 6.28);
      }
    }
  };
  shore(-HALF, HALF, -HALF, HALF, 3);
  shore(ISLAND.x0, ISLAND.x1, -ISLAND.z, ISLAND.z, 7);
  // Nada delgado frente al punto de partida.
  return { details, signs: signs.filter((s) => Math.hypot(s.pos.x - START.x, s.pos.z - START.z) > 12) };
}
