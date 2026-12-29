import { FLIGHT } from './flight';
import type { HeroData } from './heroes';
import { clamp, lerp, type Vec } from './vec';

export const WAVE = {
  near: 15, far: 60,
  /** Segundos para cargarla completa y de espera entre una y otra. */
  charge: 1.5, wait: 1,
  /** Velocidad que da a lo que alcanza, en m/s, de la más débil a la más fuerte. */
  soft: 11, hard: 44,
  /** Segundos que la de Espectro atrae antes de expulsar. */
  pull: 0.42,
} as const;

/** Una onda en camino: un frente que crece desde `pos` hasta `radius`. */
export interface Wave extends Pick<HeroData, 'force' | 'wave'> {
  pos: Vec; power: number; radius: number; life: number; age: number; front: number;
  /** Segundos que le falta atraer. Mientras tanto el frente no sale. */
  pull: number;
}

/** `charge` va de 0 a 1. Carga y velocidad se suman hasta un tope. */
export function waveOf(pos: Vec, charge: number, speed: number, hero: Pick<HeroData, 'force' | 'wave'>): Wave {
  const power = clamp(clamp(charge) * 0.5 + clamp(speed / FLIGHT.max) * 0.6);
  return {
    pos: { ...pos }, power, force: hero.force, wave: hero.wave, radius: lerp(WAVE.near, WAVE.far, power) * Math.sqrt(hero.force),
    life: 0.35 + power * 0.35, age: 0, front: 0, pull: hero.wave === 'pull' ? WAVE.pull : 0,
  };
}

export const isOver = (w: Wave): boolean => w.age >= w.life;

/** Avanza el frente y dice qué tramo acaba de recorrer. */
export function advance(w: Wave, dt: number): [from: number, to: number] {
  if (w.pull > 0) { w.pull = Math.max(0, w.pull - dt); return [0, 0]; }
  const from = w.front;
  w.age = Math.min(w.life, w.age + dt);
  const left = 1 - w.age / w.life;
  w.front = w.radius * (1 - left * left);
  return [from, w.front];
}

export const kickAt = (w: Wave, distance: number): number =>
  lerp(WAVE.soft, WAVE.hard, w.power) * w.force * (1 - 0.7 * clamp(distance / w.radius));

/** Lleva la cuenta de la carga mientras se mantiene el clic. */
export class Charger {
  private held = 0;
  private wait = 0;
  /** De 0 a 1. */
  get level(): number { return clamp(this.held / WAVE.charge); }
  /** Devuelve la carga en el momento de soltar; si no, null. */
  step(holding: boolean, dt: number): number | null {
    this.wait = Math.max(0, this.wait - dt);
    if (holding) {
      if (this.wait <= 1e-6) this.held += dt;
      return null;
    }
    if (this.held <= 0) return null;
    const level = this.level;
    this.held = 0;
    this.wait = WAVE.wait;
    return level;
  }
  cancel(): void { this.held = 0; }
}
