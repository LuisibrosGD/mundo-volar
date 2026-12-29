export type PowerId = 'wave' | 'beam' | 'grip' | 'ram' | 'slow';
/** Los poderes, en el orden en que salen en el aro. Todos los héroes tienen los mismos. */
export const POWERS: readonly { id: PowerId; name: string }[] = [
  { id: 'wave', name: 'Onda' },
  { id: 'beam', name: 'Rayo' },
  { id: 'grip', name: 'Telequinesis' },
  { id: 'ram', name: 'Embestida' },
  { id: 'slow', name: 'Tiempo lento' },
];

export const WHEEL = {
  /** Cuánto hay que mover el mouse para que cuente, y hasta dónde llega. */
  dead: 26, reach: 95,
} as const;

/** Ángulo del centro de cada pedazo, desde arriba y como el reloj. Con dos, uno queda a cada lado. */
export const angleOf = (i: number, count: number): number => (i / count) * Math.PI * 2 + (count === 2 ? -Math.PI / 2 : 0);

/** Para los poderes de un solo clic: avisa una vez por clic, y espera si el poder aún no está listo. */
export class Press {
  private held = false;
  private due = false;
  step(holding: boolean, ready = true): boolean {
    this.due = holding && (this.due || !this.held);
    this.held = holding;
    if (!this.due || !ready) return false;
    this.due = false;
    return true;
  }
}

/** Elegir en el aro. Cerca del centro no cambia nada: así un temblor de la mano no elige. */
export class Choice {
  x = 0;
  y = 0;
  constructor(public index: number, private readonly count: number) {}
  move(dx: number, dy: number): void {
    this.x += dx;
    this.y += dy;
    // No se aleja más: para cambiar de lado basta un movimiento corto.
    const far = Math.hypot(this.x, this.y);
    if (far > WHEEL.reach) { this.x *= WHEEL.reach / far; this.y *= WHEEL.reach / far; }
    if (far < WHEEL.dead) return;
    const part = (Math.PI * 2) / this.count, a = Math.atan2(this.x, -this.y) - angleOf(0, this.count);
    this.index = ((Math.round(a / part) % this.count) + this.count) % this.count;
  }
}
