import type { HeroData } from './heroes';
import { approach, lerp, smooth } from './vec';

export const TEMPO = {
  /** A qué parte de su velocidad queda el mundo, y cuántos segundos dura. */
  scale: 0.2, last: 8,
  enter: 0.25, leave: 0.45, wait: 1,
} as const;

/** El más ágil lo frena más, por menos tiempo; el más fuerte lo sostiene más. */
export const tempoOf = (h: Pick<HeroData, 'force' | 'turn'>) => ({ scale: TEMPO.scale / h.turn, last: TEMPO.last * h.force });

/** Tiempo lento: frena el mundo, no al héroe. */
export class Tempo {
  /** Segundos que le quedan. */
  left = 0;
  /** Qué tanto se nota, de 0 a 1. */
  level = 0;
  private slow: number = TEMPO.scale;
  private wait = 0;

  get on(): boolean { return this.left > 0; }
  /** Por cuánto se multiplica el paso del mundo. */
  get rate(): number { return lerp(1, this.slow, smooth(this.level)); }

  /** Lo empieza o lo termina. Devuelve false si aún no puede empezar. */
  toggle(h: Pick<HeroData, 'force' | 'turn'>): boolean {
    if (this.on) { this.stop(); return true; }
    if (this.wait > 0) return false;
    const t = tempoOf(h);
    this.left = t.last;
    this.slow = t.scale;
    return true;
  }
  stop(): void { if (this.on) { this.left = 0; this.wait = TEMPO.wait; } }
  step(dt: number): void {
    this.wait = Math.max(0, this.wait - dt);
    if (this.on && this.left - dt <= 0) this.stop();
    else this.left = Math.max(0, this.left - dt);
    this.level = approach(this.level, this.on ? 1 : 0, dt / (this.on ? TEMPO.enter : TEMPO.leave));
  }
}
