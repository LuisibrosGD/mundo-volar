import { expect, test } from 'vitest';
import { makeBlocks, PANE } from '../src/core/blocks';
import { Glass } from '../src/core/glass';
import { length, add } from '../src/core/vec';

const blocks = makeBlocks(7).filter((b) => b.kind === 'building');
const always = () => 0;
/** Pegado a la primera fachada. */
const near = () => { const b = blocks[0]; return { x: b.max.x + 3, y: 12, z: (b.min.z + b.max.z) / 2 }; };

test('cada ventana de la ciudad tiene su propio lugar', () => {
  const g = new Glass(blocks);
  const taken = new Set<number>();
  for (const s of g.slots) for (let y = 0; y < s.ny; y++) for (let x = 0; x < 2 * (s.nx + s.nz); x++) {
    const i = (s.oy + y) * g.width + s.ox + x;
    expect(s.ox + x).toBeLessThan(g.width);
    expect(s.oy + y).toBeLessThan(g.height);
    if (taken.has(i)) throw new Error('dos ventanas comparten lugar');
    taken.add(i);
  }
  expect(taken.size).toBeGreaterThan(10000);
});

test('rompe solo lo que alcanza el frente y no dos veces', () => {
  const g = new Glass(blocks), c = near();
  const first = g.shatter(c, 0, 12, 20, always);
  expect(first.length).toBeGreaterThan(5);
  for (const p of first) expect(length(add(p.pos, c, -1))).toBeLessThanOrEqual(12);
  expect(g.shatter(c, 0, 12, 20, always)).toHaveLength(0);
  for (const p of g.shatter(c, 12, 20, 20, always)) expect(length(add(p.pos, c, -1))).toBeGreaterThan(12);
  expect(g.broken).toBeGreaterThan(first.length);
});

test('la tabla marca la misma ventana que verá el dibujo', () => {
  const g = new Glass(blocks), b = blocks[0], s = g.slots[0];
  const p = g.shatter(near(), 0, 8, 20, always).find((q) => q.n.x === 1)!;
  // Misma cuenta que hace el sombreador para la cara +x.
  const col = Math.floor(p.pos.z / PANE.w) - s.cz + s.nz, row = Math.floor((p.pos.y - 2) / PANE.h) - s.cy;
  expect(p.pos.x).toBeCloseTo(b.max.x);
  expect(g.data[(s.oy + row) * g.width + s.ox + col]).toBe(255);
});

test('lejos de todo no rompe nada, y reparar deja todo entero', () => {
  const g = new Glass(blocks);
  expect(g.shatter({ x: 0, y: 1500, z: 0 }, 0, 60, 60, always)).toHaveLength(0);
  g.shatter(near(), 0, 40, 40, always);
  g.repair();
  expect(g.broken).toBe(0);
  expect(g.data.every((v) => v === 0)).toBe(true);
});
