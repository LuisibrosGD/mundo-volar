import type { HeroData } from './heroes';
import { add, angleBetween, length, lookDir, norm, scale, type Vec } from './vec';
import { rayHit, type Box } from './world';

export const GRIP = {
  reach: 75, count: 4, throw: 62,
  /** Qué tan lejos del centro de la pantalla se puede tomar algo, en radianes, y a cuántos metros se lleva a los vecinos. */
  cone: 0.3, near: 17,
  /** Si algo se atora y queda más lejos que esto, se suelta. */
  lose: 70,
} as const;

/** El más ágil toma más cosas; el más fuerte, menos, pero las lanza con más fuerza. */
export const gripOf = (h: Pick<HeroData, 'force' | 'speed' | 'turn'>) => ({
  count: Math.round(GRIP.count * h.turn), reach: GRIP.reach * h.speed, throw: GRIP.throw * Math.sqrt(h.force),
});

/** Lo que se ve cerca del centro de la pantalla, y lo que haya junto a eso. */
export function choose<T extends { pos: Vec; gone: boolean }>(
  items: readonly T[], from: Vec, eye: Vec, look: Vec, spec: { count: number; reach: number }, boxes: readonly Box[],
): T[] {
  const far = (i: T) => length(add(i.pos, from, -1));
  // Los 3 m son por lo que mide el objeto: apoyado en una pared, su centro queda pegado a ella.
  const seen = (i: T) => rayHit(from, norm(add(i.pos, from, -1)), far(i), boxes) >= far(i) - 3;
  const off = (i: T) => angleBetween(look, norm(add(i.pos, eye, -1))) + (far(i) / spec.reach) * 0.12;
  const close = items.filter((i) => !i.gone && far(i) <= spec.reach);
  const first = close.map((i) => ({ i, off: off(i) })).filter((c) => c.off < GRIP.cone + 0.12).sort((a, b) => a.off - b.off).find((c) => seen(c.i))?.i;
  if (!first) return [];
  const gap = (i: T) => length(add(i.pos, first.pos, -1));
  return close.filter((i) => gap(i) <= GRIP.near && (i === first || seen(i))).sort((a, b) => gap(a) - gap(b)).slice(0, spec.count);
}

/** Dónde flota cada cosa: en arco, a los lados y por arriba, para no tapar el centro. */
export function slotOf(i: number, count: number, pos: Vec, yaw: number): Vec {
  const a = count === 1 ? 0 : (Math.PI * i) / (count - 1), many = count > 4, side = Math.cos(a) * (many ? 9.5 : 7.5);
  const p = add(pos, lookDir(yaw, 0), 6);
  return { x: p.x + Math.cos(yaw) * side, y: p.y + 1.2 + Math.sin(a) * (many ? 5 : 4.2), z: p.z - Math.sin(yaw) * side };
}

/** Velocidad para lanzar algo hacia `target`, con el impulso que ya lleva el héroe. */
export function throwAt(pos: Vec, target: Vec, speed: number, hero: Vec): Vec {
  const dir = norm(add(target, pos, -1));
  const push = Math.max(0, hero.x * dir.x + hero.y * dir.y + hero.z * dir.z);
  return add(scale(dir, speed + push), { x: 0, y: 1, z: 0 }, 2);
}
