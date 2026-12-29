import { LAND_TOP, PANE } from './blocks';
import { clamp, type Vec } from './vec';
import type { Box } from './world';

/** Dónde guarda cada edificio sus ventanas: una tira con sus caras -x, +x, -z y +z. */
export interface Slot { ox: number; oy: number; nx: number; nz: number; cx: number; cz: number; cy: number; ny: number }
/** Los edificios miden ventanas completas; el margen evita caer un lugar antes por redondeo. */
const index = (v: number) => Math.floor(v + 1e-6);
export interface Pane { pos: Vec; n: Vec }

/** Qué ventanas están rotas. Es una tabla que el dibujo lee tal cual. */
export class Glass {
  readonly width = 1024;
  readonly height = 512;
  readonly data = new Uint8Array(this.width * this.height);
  readonly slots: Slot[] = [];
  broken = 0;

  constructor(private readonly buildings: readonly Box[]) {
    let x = 0, y = 0, tall = 0;
    for (const b of buildings) {
      const cx = index(b.min.x / PANE.w), cz = index(b.min.z / PANE.w), cy = index((b.min.y - LAND_TOP) / PANE.h);
      const nx = Math.floor(b.max.x / PANE.w) - cx + 1, nz = Math.floor(b.max.z / PANE.w) - cz + 1;
      const ny = Math.floor((b.max.y - LAND_TOP) / PANE.h) - cy + 1, wide = 2 * (nx + nz);
      if (x + wide > this.width) { x = 0; y += tall; tall = 0; }
      if (y + ny > this.height) throw new Error('No caben las ventanas de la ciudad en la tabla');
      this.slots.push({ ox: x, oy: y, nx, nz, cx, cz, cy, ny });
      x += wide;
      tall = Math.max(tall, ny);
    }
  }

  /** Rompe lo que está entre `from` y `to` metros. Hacia la orilla del radio quedan algunas enteras. */
  shatter(c: Vec, from: number, to: number, radius: number, rnd: () => number = Math.random): Pane[] {
    const out: Pane[] = [];
    this.buildings.forEach((b, i) => {
      const dx = c.x - clamp(c.x, b.min.x, b.max.x), dy = c.y - clamp(c.y, b.min.y, b.max.y), dz = c.z - clamp(c.z, b.min.z, b.max.z);
      if (dx * dx + dy * dy + dz * dz > to * to) return;
      const s = this.slots[i];
      // Solo las caras que ven el estallido.
      if (c.x < b.min.x + 1) this.face(out, c, from, to, radius, rnd, b, s, 'z', b.min.x, -1, 0);
      if (c.x > b.max.x - 1) this.face(out, c, from, to, radius, rnd, b, s, 'z', b.max.x, 1, s.nz);
      if (c.z < b.min.z + 1) this.face(out, c, from, to, radius, rnd, b, s, 'x', b.min.z, -1, 2 * s.nz);
      if (c.z > b.max.z - 1) this.face(out, c, from, to, radius, rnd, b, s, 'x', b.max.z, 1, 2 * s.nz + s.nx);
    });
    return out;
  }

  private face(
    out: Pane[], c: Vec, from: number, to: number, radius: number, rnd: () => number,
    b: Box, s: Slot, along: 'x' | 'z', plane: number, side: number, start: number,
  ): void {
    const first = along === 'x' ? s.cx : s.cz, count = along === 'x' ? s.nx : s.nz;
    const off = (along === 'x' ? c.z : c.x) - plane;
    if (Math.abs(off) > to) return;
    const u0 = Math.max(0, Math.floor((c[along] - to) / PANE.w) - first), u1 = Math.min(count - 1, Math.floor((c[along] + to) / PANE.w) - first);
    const v0 = Math.max(0, Math.floor((c.y - to - LAND_TOP) / PANE.h) - s.cy), v1 = Math.min(s.ny - 1, Math.floor((c.y + to - LAND_TOP) / PANE.h) - s.cy);
    for (let v = v0; v <= v1; v++) {
      const y = LAND_TOP + (v + s.cy + 0.5) * PANE.h;
      if (y - 1 < b.min.y || y + 1 > b.max.y) continue;
      for (let u = u0; u <= u1; u++) {
        const w = (u + first + 0.5) * PANE.w;
        if (w - 1 < b.min[along] || w + 1 > b.max[along]) continue;
        const d = Math.hypot(w - c[along], y - c.y, off);
        if (d <= from || d > to) continue;
        const at = (s.oy + v) * this.width + s.ox + start + u;
        if (this.data[at] || rnd() > 0.95 * clamp((1.05 - d / radius) / 0.35)) continue;
        this.data[at] = 255;
        this.broken++;
        out.push(along === 'x'
          ? { pos: { x: w, y, z: plane }, n: { x: 0, y: 0, z: side } }
          : { pos: { x: plane, y, z: w }, n: { x: side, y: 0, z: 0 } });
      }
    }
  }

  repair(): void { this.data.fill(0); this.broken = 0; }
}
