import { clamp, vec, type Vec } from './vec';

export interface Box { min: Vec; max: Vec }
export interface Contact { n: Vec; depth: number }

/** El mar está en y = 0 en todo el mundo. */
export const SEA = 0;

/** Si la esfera se mete en la caja, hacia dónde y cuánto hay que sacarla. */
export function contact(p: Vec, r: number, b: Box): Contact | null {
  const qx = clamp(p.x, b.min.x, b.max.x), qy = clamp(p.y, b.min.y, b.max.y), qz = clamp(p.z, b.min.z, b.max.z);
  const dx = p.x - qx, dy = p.y - qy, dz = p.z - qz;
  const d2 = dx * dx + dy * dy + dz * dz;
  if (d2 >= r * r) return null;
  if (d2 > 1e-12) {
    const d = Math.sqrt(d2);
    return { n: { x: dx / d, y: dy / d, z: dz / d }, depth: r - d };
  }
  const faces: [number, Vec][] = [
    [p.x - b.min.x, vec(-1, 0, 0)], [b.max.x - p.x, vec(1, 0, 0)],
    [p.y - b.min.y, vec(0, -1, 0)], [b.max.y - p.y, vec(0, 1, 0)],
    [p.z - b.min.z, vec(0, 0, -1)], [b.max.z - p.z, vec(0, 0, 1)],
  ];
  const [d, n] = faces.reduce((a, c) => (c[0] < a[0] ? c : a));
  return { n, depth: d + r };
}

/** La caja más cercana: a qué distancia y en qué punto. */
export function nearest(p: Vec, boxes: readonly Box[]): { distance: number; at: Vec } {
  let best = Infinity, at = p;
  for (const b of boxes) {
    const q = { x: clamp(p.x, b.min.x, b.max.x), y: clamp(p.y, b.min.y, b.max.y), z: clamp(p.z, b.min.z, b.max.z) };
    const d = (p.x - q.x) ** 2 + (p.y - q.y) ** 2 + (p.z - q.z) ** 2;
    if (d < best) { best = d; at = q; }
  }
  return { distance: Math.sqrt(best), at };
}

/** Altura de lo primero que hay debajo; si no hay nada, el mar. */
export function floorBelow(p: Vec, boxes: readonly Box[]): number {
  let top = SEA;
  for (const b of boxes) {
    if (p.x > b.min.x && p.x < b.max.x && p.z > b.min.z && p.z < b.max.z && b.max.y <= p.y && b.max.y > top) top = b.max.y;
  }
  return top;
}

/** Distancia hasta la primera caja, o `dist` si no hay ninguna antes. */
export function rayHit(from: Vec, dir: Vec, dist: number, boxes: readonly Box[]): number {
  let best = dist;
  for (const b of boxes) {
    let near = 0, far = best;
    for (const a of ['x', 'y', 'z'] as const) {
      if (Math.abs(dir[a]) < 1e-9) {
        if (from[a] < b.min[a] || from[a] > b.max[a]) { near = Infinity; break; }
        continue;
      }
      const t1 = (b.min[a] - from[a]) / dir[a], t2 = (b.max[a] - from[a]) / dir[a];
      near = Math.max(near, Math.min(t1, t2));
      far = Math.min(far, Math.max(t1, t2));
    }
    if (near <= far) best = Math.min(best, near);
  }
  return best;
}
