import type { HeroData } from './heroes';
import { add, dot, norm, type Vec } from './vec';
import { rayHit, SEA, type Box } from './world';

export const BEAM = {
  reach: 200, width: 1, push: 95, glass: 2.6,
  /** Segundos que tarda en formarse, y lo menos que dura un clic. */
  form: 0.14, least: 0.12,
} as const;

/** El rayo de cada héroe sale de sus mismos números: el más fuerte, más grueso; el más rápido, más largo. */
export const beamOf = (h: Pick<HeroData, 'force' | 'speed'>) => ({
  reach: BEAM.reach * h.speed, width: BEAM.width * h.force, push: BEAM.push * h.force, glass: BEAM.glass * Math.sqrt(h.force),
});

export interface Shot {
  from: Vec; to: Vec; dir: Vec;
  /** Qué detuvo al rayo; null si llegó hasta el final. */
  hit: 'solid' | 'sea' | null;
  /** Hacia dónde mira lo que tocó. */
  n: Vec;
}

/** Dirección de la cara de la caja que toca este punto. */
export function faceAt(p: Vec, boxes: readonly Box[]): Vec {
  let best = 0.05, n: Vec = { x: 0, y: 1, z: 0 };
  for (const b of boxes) {
    if (p.x < b.min.x - 0.05 || p.x > b.max.x + 0.05 || p.y < b.min.y - 0.05 || p.y > b.max.y + 0.05 || p.z < b.min.z - 0.05 || p.z > b.max.z + 0.05) continue;
    for (const a of ['x', 'y', 'z'] as const) for (const [at, side] of [[b.min[a], -1], [b.max[a], 1]] as const) {
      const d = Math.abs(p[a] - at);
      if (d < best) { best = d; n = { x: 0, y: 0, z: 0, [a]: side }; }
    }
  }
  return n;
}

function cast(from: Vec, dir: Vec, reach: number, boxes: readonly Box[]): { distance: number; hit: Shot['hit'] } {
  const solid = rayHit(from, dir, reach, boxes), sea = dir.y < -1e-6 ? (SEA - from.y) / dir.y : Infinity;
  if (sea >= 0 && sea < solid) return { distance: sea, hit: 'sea' };
  return { distance: solid, hit: solid < reach ? 'solid' : null };
}

/** Del héroe a lo que está al centro de la pantalla. `eye` es la cámara y `look` hacia dónde ve. */
export function aim(from: Vec, eye: Vec, look: Vec, reach: number, boxes: readonly Box[]): Shot {
  // Se empieza a buscar a la altura del héroe: lo que queda detrás de él no cuenta.
  const start = add(eye, look, Math.max(0, dot(add(from, eye, -1), look)));
  const target = add(start, look, cast(start, look, reach, boxes).distance);
  const away = add(target, from, -1);
  // Pegado a una pared, el punto puede quedar a un lado o atrás: entonces sale derecho.
  const dir = dot(away, look) > 0.8 ? norm(away) : look;
  const { distance, hit } = cast(from, dir, reach, boxes), to = add(from, dir, distance);
  return { from, to, dir, hit, n: hit === 'solid' ? faceAt(to, boxes) : { x: 0, y: 1, z: 0 } };
}

/** Distancia de un punto al tramo de `a` a `b`. */
export function toSegment(p: Vec, a: Vec, b: Vec): number {
  const ab = add(b, a, -1), l2 = dot(ab, ab), t = l2 > 1e-9 ? Math.min(1, Math.max(0, dot(add(p, a, -1), ab) / l2)) : 0;
  return Math.hypot(p.x - a.x - ab.x * t, p.y - a.y - ab.y * t, p.z - a.z - ab.z * t);
}

/** Los lugares por donde pasó la punta entre un paso y otro, para no dejar huecos al barrer. */
export function sweep(last: Shot | null, now: Shot, gap: number): Vec[] {
  if (!last || last.hit !== 'solid' || now.hit !== 'solid' || dot(last.n, now.n) < 0.9) return [now.to];
  const step = add(now.to, last.to, -1), far = Math.hypot(step.x, step.y, step.z);
  // Si saltó a otro edificio, en medio solo hay aire.
  if (far > 40 || Math.abs(dot(step, now.n)) > 0.1) return [now.to];
  const n = Math.max(1, Math.ceil(far / gap));
  return Array.from({ length: n }, (_, i) => add(last.to, step, (i + 1) / n));
}
