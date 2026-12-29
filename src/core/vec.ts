export interface Vec { x: number; y: number; z: number }

export const vec = (x = 0, y = 0, z = 0): Vec => ({ x, y, z });
export const add = (a: Vec, b: Vec, k = 1): Vec => ({ x: a.x + b.x * k, y: a.y + b.y * k, z: a.z + b.z * k });
export const scale = (a: Vec, k: number): Vec => ({ x: a.x * k, y: a.y * k, z: a.z * k });
export const dot = (a: Vec, b: Vec): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const length = (a: Vec): number => Math.hypot(a.x, a.y, a.z);
export const clamp = (v: number, lo = 0, hi = 1): number => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (t: number): number => { const k = clamp(t); return k * k * (3 - 2 * k); };

export function norm(a: Vec): Vec {
  const l = length(a);
  return l > 1e-9 ? scale(a, 1 / l) : vec();
}

/** Acerca un número a otro sin pasarse. */
export const approach = (v: number, to: number, max: number): number => v + clamp(to - v, -max, max);

/** Acerca un vector a otro en línea recta sin pasarse. */
export function approachVec(v: Vec, to: Vec, max: number): Vec {
  const d = add(to, v, -1);
  const l = length(d);
  return l <= max ? { ...to } : add(v, d, max / l);
}

/** Hacia dónde se mira. Con yaw 0 es hacia -Z; yaw positivo gira a la izquierda. */
export const lookDir = (yaw: number, pitch: number): Vec =>
  ({ x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) });

export const angleBetween = (a: Vec, b: Vec): number => Math.acos(clamp(dot(a, b), -1, 1));

/** Gira una dirección hacia otra, a lo más `max` radianes. */
export function turnToward(from: Vec, to: Vec, max: number): Vec {
  const angle = angleBetween(from, to);
  if (angle <= max) return { ...to };
  let side = add(to, from, -dot(from, to));
  // Justo al revés no hay un lado natural para dar la vuelta: se elige uno horizontal.
  if (length(side) < 1e-4) side = Math.abs(from.y) > 0.99 ? vec(1) : vec(-from.z, 0, from.x);
  return norm(add(scale(from, Math.cos(max)), norm(side), Math.sin(max)));
}
