import { HALF, ISLAND, PLAZA } from './blocks';
import { FLIGHT, type Flight } from './flight';
import { clamp, length, smooth, type Vec } from './vec';
import { nearest, SEA, type Box } from './world';

/** Cuánto se oye cada cosa, de 0 a 1 o poco más. El motor de sonido solo obedece. */
export interface Mix {
  /** Qué tan rápido va, de 0 a 1: de aquí salen el tono y el volumen del viento. */
  speed: number;
  /** Aire quieto: crece con la altura. */
  calm: number;
  cape: number; city: number; sea: number; fountain: number;
  /** El aire que rebota en una pared cercana, y de qué lado está. */
  rush: number; side: number;
  /** Eco: fuerte entre edificios, casi nada en cielo abierto. */
  echo: number;
}

const outside = (x: number, z: number, x0: number, x1: number, z1: number) => Math.hypot(Math.max(x0 - x, x - x1, 0), Math.max(Math.abs(z) - z1, 0));
const inside = (x: number, z: number, x0: number, x1: number, z1: number) => Math.min(x - x0, x1 - x, z1 - Math.abs(z));

/** De -1, a la izquierda, a 1, a la derecha. Lo que está encima suena al centro. */
export function sideOf(from: Vec, yaw: number, at: Vec): number {
  const x = at.x - from.x, z = at.z - from.z;
  return (x * Math.cos(yaw) - z * Math.sin(yaw)) / Math.max(4, Math.hypot(x, z));
}

export function mixOf(f: Pick<Flight, 'pos' | 'vel'>, floor: number, yaw: number, boxes: readonly Box[]): Mix {
  const { x, y, z } = f.pos, speed = length(f.vel), high = y - floor;
  // A toda velocidad el viento tapa lo demás.
  const hush = 1 - 0.8 * smooth(speed / 130);
  const town = 1 - clamp(outside(x, z, -HALF, HALF, HALF) / 260);
  const shore = Math.max(0, inside(x, z, -HALF, HALF, HALF), inside(x, z, ISLAND.x0, ISLAND.x1, ISLAND.z));
  const wall = nearest(f.pos, boxes), water = y - SEA;
  const gap = Math.min(wall.distance, water), close = 1 - clamp((gap - 1) / 16);
  return {
    speed: speed / FLIGHT.max,
    calm: 0.25 + 0.75 * clamp(high / 400),
    cape: smooth((speed - 2) / 40) * (1 - 0.6 * smooth((speed - 110) / 130)),
    city: town * Math.exp(-Math.max(0, y - 20) / 160) * hush,
    sea: Math.exp(-shore / 40) * Math.exp(-Math.max(0, water - 3) / 55) * hush,
    fountain: hush / (1 + (Math.hypot(x - PLAZA.x, y - PLAZA.y, z - PLAZA.z) / 10) ** 2),
    rush: smooth((speed - 35) / 100) * close * close,
    side: wall.distance < water ? sideOf(f.pos, yaw, wall.at) : 0,
    echo: town * Math.exp(-Math.max(0, y - 30) / 90),
  };
}
