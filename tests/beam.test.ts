import { beforeAll, describe, expect, test } from 'vitest';
import { aim, beamOf, sweep, toSegment } from '../src/core/beam';
import { makeBlocks } from '../src/core/blocks';
import { Glass } from '../src/core/glass';
import { heroOf } from '../src/core/heroes';
import { Physics, startPhysics } from '../src/core/physics';
import { makeProps } from '../src/core/props';
import { add, length, lookDir, norm, vec, type Vec } from '../src/core/vec';
import type { Box } from '../src/core/world';

const wall: Box = { min: vec(-20, 0, -40), max: vec(20, 60, -30) };
const from = vec(0, 10, 0), eye = vec(0, 11, 5), ahead = lookDir(0, 0);
beforeAll(startPhysics);

describe('a dónde llega', () => {
  test('da en lo que está al centro de la pantalla', () => {
    const s = aim(from, eye, ahead, 200, [wall]);
    expect(s.hit).toBe('solid');
    expect(s.to.x).toBeCloseTo(0);
    expect(s.to.y).toBeCloseTo(11);
    expect(s.to.z).toBeCloseTo(-30);
    expect(s.n).toEqual(vec(0, 0, 1));
  });
  test('sin nada enfrente llega hasta el final, y el mar lo detiene', () => {
    const free = aim(from, eye, ahead, 200, []);
    expect(free.hit).toBeNull();
    expect(length(add(free.to, from, -1))).toBeCloseTo(200);
    const sea = aim(from, eye, lookDir(0, -0.5), 200, []);
    expect(sea.hit).toBe('sea');
    expect(sea.to.y).toBeCloseTo(0);
  });
  test('algo entre el héroe y el blanco lo detiene antes', () => {
    const low: Box = { min: vec(-5, 0, -12), max: vec(5, 10.5, -10) };
    const s = aim(from, eye, ahead, 200, [wall, low]);
    expect(s.to.z).toBeCloseTo(-10);
  });
  test('lo que está detrás del héroe no estorba', () => {
    const back: Box = { min: vec(-5, 0, 2), max: vec(5, 30, 3) };
    expect(aim(from, eye, ahead, 200, [back, wall]).to.z).toBeCloseTo(-30);
  });
  test('desde cualquier lugar del barrio nunca sale una cuenta inválida ni hacia atrás', () => {
    const blocks = makeBlocks(7);
    for (let i = 0; i < 400; i++) {
      const p = vec(Math.sin(i * 7.1) * 290, 4 + (i % 40) * 4, Math.cos(i * 3.3) * 290), look = lookDir(i, Math.sin(i) * 1.4);
      const s = aim(p, add(add(p, look, -4.6), vec(0, 0.85, 0)), look, 200, blocks);
      expect(Number.isFinite(s.to.x + s.to.y + s.to.z)).toBe(true);
      expect(length(s.dir)).toBeCloseTo(1);
      expect(s.dir.x * look.x + s.dir.y * look.y + s.dir.z * look.z).toBeGreaterThan(0);
    }
  });
});

test('al barrer una pared no deja huecos, pero no une dos edificios', () => {
  const a = aim(from, eye, ahead, 200, [wall]), b = aim(from, eye, lookDir(-0.3, 0), 200, [wall]);
  const points = sweep(a, b, 2);
  expect(points.length).toBeGreaterThan(3);
  expect(points.at(-1)!.x).toBeCloseTo(b.to.x);
  points.reduce((p, q) => { expect(length(add(q, p, -1))).toBeLessThanOrEqual(2.001); return q; }, a.to);
  const far = { ...b, to: add(b.to, vec(0, 0, -15)) };
  expect(sweep(a, far, 2)).toHaveLength(1);
  expect(sweep(null, b, 2)).toEqual([b.to]);
});

test('distancia a un tramo', () => {
  expect(toSegment(vec(5, 3, 0), vec(), vec(10))).toBeCloseTo(3);
  expect(toSegment(vec(14, 3, 0), vec(), vec(10))).toBeCloseTo(5);
  expect(toSegment(vec(0, 2, 0), vec(), vec())).toBeCloseTo(2);
});

describe('lo que provoca', () => {
  const blocks = makeBlocks(7);
  const shove = (hero: Parameters<typeof heroOf>[0]) => {
    const p = new Physics(blocks, makeProps(7)), car = p.items.find((i) => i.prop.kind === 'car')!, b = beamOf(heroOf(hero));
    const start = car.pos, far = p.items.find((i) => length(add(i.pos, start, -1)) > 200)!, home = far.pos;
    const a = add(start, vec(0, 0, 25)), dir = vec(0, 0, -1);
    for (let i = 0; i < 24; i++) { p.blow(a, add(a, dir, 60), dir, b.width, b.push, 1 / 60); p.step(); }
    return { speed: length(car.vel), z: car.pos.z - start.z, y: car.pos.y - start.y, still: far.pos === home };
  };
  test('empuja un auto hacia adelante y lo levanta, sin tocar lo lejano', () => {
    const r = shove('eclipse');
    expect(r.z).toBeLessThan(-1.5);
    expect(r.y).toBeGreaterThan(0.2);
    expect(r.speed).toBeLessThanOrEqual(76);
    expect(r.still).toBe(true);
  });
  test('Obsidiana empuja más que Espectro, y Espectro llega más lejos', () => {
    expect(shove('obsidiana').speed).toBeGreaterThan(shove('espectro').speed);
    expect(beamOf(heroOf('espectro')).reach).toBeGreaterThan(beamOf(heroOf('obsidiana')).reach);
  });
  test('rompe la ventana a la que apunta', () => {
    const towers = blocks.filter((b) => b.kind === 'building'), g = new Glass(towers), b = towers[0];
    const p: Vec = vec(b.max.x + 12, 12, (b.min.z + b.max.z) / 2), look = norm(vec(-1, 0, 0));
    const s = aim(p, add(p, look, -4), look, 200, [b]);
    let n = 0;
    for (let i = 0; i < 30; i++) n += g.shatter(s.to, 0, 2.6, 2.6).length;
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThan(12);
  });
});
