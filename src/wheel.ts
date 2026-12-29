import { angleOf, Choice, POWERS, WHEEL, type PowerId } from './core/powers';

const OUT = 190, IN = 88, GAP = 0.035;
/** Dibujo de cada poder, en un cuadro de 48 por 48. */
const ICONS: Record<PowerId, string> = {
  wave: '<circle cx="24" cy="24" r="4.5" class="fill"/><path d="M15 15a13 13 0 0 0 0 18M33 15a13 13 0 0 1 0 18M8.5 8.5a22 22 0 0 0 0 31M39.5 8.5a22 22 0 0 1 0 31"/>',
  grip: '<path d="M12 43c-5-6-7-11-6-14 2-1 4 1 6 4V23m0 7V19m6 10V18m6 12V21m0 9v5c0 4-2 6-4 8"/><path d="m35 5 8 4v9l-8 4-8-4V9zM27 9l8 4 8-4M35 13v9"/>',
  ram: '<path d="M4 14h13M2 24h15M4 34h13"/><path d="m24 9 17 15-17 15 5-15z" class="fill"/>',
  slow: '<circle cx="24" cy="25" r="17"/><path d="M24 14v11l8 5M19 3h10M24 3v5"/>',
  beam: '<path d="M5 43 31 17M12 44 32 24M4 36 24 16"/><path d="m36 12 2-8M36 12l8-2M38 18l7 3M30 10l-3-7"/><circle cx="35" cy="13" r="3.5" class="fill"/>',
};
const at = (r: number, a: number) => `${(Math.sin(a) * r).toFixed(1)} ${(-Math.cos(a) * r).toFixed(1)}`;

/** El aro para elegir poder. Mientras está abierto, el mundo espera. */
export class Wheel {
  private choice: Choice | null = null;
  private readonly parts: Element[];
  private readonly needle: SVGElement;

  constructor(private readonly root: HTMLElement) {
    const half = Math.PI / POWERS.length;
    root.innerHTML = `<svg viewBox="-200 -200 400 400">${POWERS.map((p, i) => {
      const a = angleOf(i, POWERS.length), mid = (OUT + IN) / 2, big = half * 2 > Math.PI ? 1 : 0;
      // El hueco entre pedazos mide lo mismo adentro que afuera.
      // Un renglón por palabra, para que quepa.
      const lines = p.name.split(' ');
      const o = half - GAP, n = half - (GAP * OUT) / IN;
      return `<g class="part"><path class="slice" d="M${at(OUT, a - o)}A${OUT} ${OUT} 0 ${big} 1 ${at(OUT, a + o)}L${at(IN, a + n)}A${IN} ${IN} 0 ${big} 0 ${at(IN, a - n)}Z"/>
        <g transform="translate(${at(mid, a)})"><g class="icon" transform="translate(-24 ${-24 - lines.length * 11})">${ICONS[p.id]}</g>${lines.map((t, n) => `<text y="${44 - lines.length * 11 + n * 22}">${t}</text>`).join('')}</g></g>`;
    }).join('')}<circle class="hub" r="6"/><path class="needle" d="M-9 ${-IN + 20}L0 ${-IN + 6}L9 ${-IN + 20}Z"/></svg>`;
    this.parts = [...root.querySelectorAll('.part')];
    this.needle = root.querySelector('.needle')!;
  }

  get open(): boolean { return this.choice !== null; }

  show(now: PowerId, color: string): void {
    this.choice = new Choice(POWERS.findIndex((p) => p.id === now), POWERS.length);
    this.root.style.setProperty('--hero', color);
    this.root.classList.add('on');
    this.paint();
  }
  move(dx: number, dy: number): void { this.choice?.move(dx, dy); this.paint(); }
  /** Lo cierra y dice cuál quedó. */
  close(): PowerId | null {
    const c = this.choice;
    this.choice = null;
    this.root.classList.remove('on');
    return c && POWERS[c.index].id;
  }
  private paint(): void {
    const c = this.choice;
    if (!c) return;
    this.parts.forEach((p, i) => p.classList.toggle('on', i === c.index));
    const far = Math.hypot(c.x, c.y);
    this.needle.style.opacity = far < WHEEL.dead ? '0' : '1';
    this.needle.setAttribute('transform', `rotate(${(Math.atan2(c.x, -c.y) * 180) / Math.PI})`);
  }
}
