import type { Quality } from './settings';

const STEPS = ['alta', 'media', 'baja'] as const;
/** Cuadros que mira antes de decidir, y cuántas veces seguidas tienen que salir lentos. */
const WINDOW = 90, STRIKES = 2;
/** Un poco menos de 50 cuadros por segundo. */
const SLOW = 1 / 48;

/** Calidad automática. Solo baja: si también subiera, iría y vendría a cada rato. */
export class Pace {
  private step = 0;
  private count = 0;
  private sum = 0;
  private strikes = 0;
  get quality(): Exclude<Quality, 'auto'> { return STEPS[this.step]; }

  /** Recibe lo que tardó un cuadro, en segundos. Dice si acaba de bajar la calidad. */
  frame(seconds: number): boolean {
    // Un salto largo es la ventana que estuvo tapada, no una tarjeta lenta.
    if (seconds > 0.25 || this.step === STEPS.length - 1) return false;
    this.sum += seconds;
    if (++this.count < WINDOW) return false;
    const slow = this.sum / this.count > SLOW;
    this.sum = this.count = 0;
    this.strikes = slow ? this.strikes + 1 : 0;
    if (this.strikes < STRIKES) return false;
    this.strikes = 0;
    this.step++;
    return true;
  }
}
