import { describe, expect, test } from 'vitest';
import { BRIDGE, HALF, LAND_TOP, LOTS, makeBlocks, PANE, PLAZA, START, type Block } from '../src/core/blocks';
import { makeDetails } from '../src/core/details';
import { contact, floorBelow } from '../src/core/world';
import { RADIUS } from '../src/core/flight';

const blocks = makeBlocks(7), buildings = blocks.filter((b) => b.kind === 'building');
const cross = (a: Block, b: Block, m = 0) => (['x', 'y', 'z'] as const).every((k) => a.min[k] < b.max[k] + m && b.min[k] < a.max[k] + m);
const name = (b: Block) => `${b.kind} ${b.min.x.toFixed(0)},${b.min.y.toFixed(0)},${b.min.z.toFixed(0)}`;

test('la misma semilla da la misma ciudad', () => {
  expect(makeBlocks(7)).toEqual(blocks);
  expect(makeDetails(7, blocks)).toEqual(makeDetails(7, blocks));
});

test('los edificios miden de 10 a 180 metros', () => {
  const tall = buildings.map((b) => b.max.y - LAND_TOP);
  expect(tall.length).toBeGreaterThan(80);
  expect(Math.min(...tall)).toBeGreaterThanOrEqual(10);
  expect(Math.max(...tall)).toBeLessThanOrEqual(180);
  expect(Math.max(...tall)).toBeGreaterThan(140);
});

test('las fachadas miden ventanas completas y hay de los cuatro estilos', () => {
  const whole = (v: number) => Math.abs(v - Math.round(v)) < 1e-6;
  for (const b of buildings) {
    expect(whole(b.min.x / PANE.w) && whole(b.max.x / PANE.w) && whole(b.min.z / PANE.w) && whole(b.max.z / PANE.w)).toBe(true);
    expect(whole((b.min.y - LAND_TOP) / PANE.h) && whole((b.max.y - LAND_TOP) / PANE.h)).toBe(true);
  }
  expect(new Set(buildings.map((b) => b.style))).toEqual(new Set([0, 1, 2, 3]));
});

test('se empieza en el aire, libre y sobre algo firme', () => {
  expect(blocks.some((b) => contact(START, RADIUS + 3, b))).toBe(false);
  expect(floorBelow(START, blocks)).toBeGreaterThan(0);
});

describe('no estorba al volar ni al caminar', () => {
  test('nada se encima ni flota', () => {
    const solid = blocks.filter((b) => b.kind !== 'land' && b.kind !== 'fountain' && b.kind !== 'bridge');
    for (const a of solid) {
      expect(solid.filter((b) => b !== a && cross(a, b, -0.01)).map((b) => `${name(a)} con ${name(b)}`)).toEqual([]);
      const mid = { x: (a.min.x + a.max.x) / 2, y: a.min.y + 0.01, z: (a.min.z + a.max.z) / 2 };
      expect([name(a), Math.abs(floorBelow(mid, blocks) - a.min.y) < 0.02]).toEqual([name(a), true]);
    }
  });
  test('las avenidas quedan libres de lado a lado', () => {
    for (const street of [-200, -100, 0, 100, 200]) for (const turned of [false, true]) {
      const lane: Block = { kind: 'land', style: 0, tint: 0, min: { x: street - 15, y: LAND_TOP + 0.1, z: -HALF }, max: { x: street + 15, y: 400, z: HALF } };
      if (turned) { lane.min = { x: -HALF, y: lane.min.y, z: street - 15 }; lane.max = { x: HALF, y: 400, z: street + 15 }; }
      expect(blocks.filter((b) => b.kind !== 'bridge' && cross(lane, b)).map(name)).toEqual([]);
    }
  });
  test('entre dos cosas siempre cabe el héroe, o están pegadas', () => {
    const solid = blocks.filter((b) => !['land', 'fountain', 'bridge', 'lighthouse'].includes(b.kind));
    for (const a of solid) for (const b of solid) {
      if (a === b || !cross(a, b, RADIUS * 2 + 0.6) || cross(a, b, 0.01)) continue;
      // Solo importa si comparten altura: una torre sobre su base no deja rendija.
      if (a.min.y < b.max.y - 0.01 && b.min.y < a.max.y - 0.01) throw new Error(`Rendija entre ${name(a)} y ${name(b)}`);
    }
  });
  test('el puente llega de la ciudad a la isla y pasa por sus torres', () => {
    for (let x = BRIDGE.x0 + 1; x < BRIDGE.x1; x += 4) expect(floorBelow({ x, y: BRIDGE.deck + 1, z: 0 }, blocks)).toBe(BRIDGE.deck);
    for (const x of BRIDGE.towers) expect(blocks.some((b) => contact({ x, y: 38, z: 0 }, 8, b))).toBe(false);
  });
});

test('lo que solo se ve queda pegado al barrio y fuera de la calle', () => {
  const { details, signs } = makeDetails(7, blocks);
  expect(new Set(details.map((d) => d.kind))).toEqual(new Set(['ledge', 'awning', 'mast', 'rail', 'rock']));
  expect(signs.filter((s) => s.tall).length).toBeGreaterThan(20);
  expect(signs.filter((s) => !s.tall).length).toBeGreaterThan(4);
  for (const s of signs) if (s.tall) expect(LOTS.some((v) => Math.abs(v - s.pos.x) < 36) && LOTS.some((v) => Math.abs(v - s.pos.z) < 36)).toBe(true);
  expect(PLAZA.y).toBe(LAND_TOP);
});
