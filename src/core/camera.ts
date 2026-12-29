import { FLIGHT } from './flight';
import { clamp, lerp, smooth, type Vec } from './vec';
import { rayHit, type Box } from './world';

const MARGIN = 0.45;

/** Ángulo de visión en grados. `amount` es el ajuste de apertura, de 0 a 1. */
export const fovFor = (speed: number, amount: number): number => 60 + 35 * smooth(speed / FLIGHT.max) * clamp(amount);

export const distanceFor = (speed: number): number => lerp(4.6, 6.7, smooth(speed / FLIGHT.max));

/** Cuánto puede alejarse la cámara sin meterse en una pared. */
export function clipDistance(from: Vec, dir: Vec, want: number, boxes: readonly Box[]): number {
  const hit = rayHit(from, dir, want + MARGIN, boxes);
  return hit >= want + MARGIN ? want : Math.max(0, hit - MARGIN);
}
