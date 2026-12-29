import { beforeAll, describe, expect, test } from 'vitest';
import { makeBlocks, LAND_TOP } from '../src/core/blocks';
import { Physics, startPhysics } from '../src/core/physics';
import { HEROES, type HeroData } from '../src/core/heroes';
import { makeProps, makeTrees, spanOf } from '../src/core/props';
import { advance, isOver, waveOf } from '../src/core/wave';
import { length, add, type Vec } from '../src/core/vec';

const blocks = makeBlocks(7), props = makeProps(7);
const solid = blocks.filter((b) => b.kind !== 'land');
const STEP = 1 / 60;
beforeAll(startPhysics);

const run = (p: Physics, seconds: number) => { for (let i = 0; i < seconds * 60; i++) p.step(); };
const blast = (p: Physics, pos: Vec, charge = 1, speed = 250, hero: HeroData = HEROES[0]) => {
  const w = waveOf(pos, charge, speed, hero);
  let n = 0;
  while (w.pull > 0) { p.gather(w); advance(w, STEP); p.step(); }
  while (!isOver(w)) { n += p.push(w, ...advance(w, STEP)); p.step(); }
  return n;
};
const strayed = (p: Physics) => p.items.filter((i) => length(add(i.pos, i.home, -1)) > 0.05);

describe('lugares', () => {
  test('son unos 600, siempre los mismos', () => {
    expect(props.length).toBeGreaterThan(500);
    expect(props.length).toBeLessThan(700);
    expect(makeProps(7)).toEqual(props);
    expect(new Set(props.map((p) => p.kind))).toEqual(new Set(['car', 'post', 'bench', 'crate', 'boat']));
  });
  test('ninguno se encima con un edificio ni con otro objeto', () => {
    const boxes = props.map((p) => ({ p, ...spanOf(p) }));
    const cross = (a: { min: Vec; max: Vec }, b: { min: Vec; max: Vec }) =>
      a.min.x < b.max.x && b.min.x < a.max.x && a.min.y < b.max.y && b.min.y < a.max.y && a.min.z < b.max.z && b.min.z < a.max.z;
    for (const a of boxes) {
      expect(solid.some((b) => cross(a, b))).toBe(false);
      expect(boxes.filter((b) => b !== a && cross(a, b)).map((b) => b.p.kind)).toEqual([]);
    }
  });
  test('los árboles quedan fuera de las calles y de los edificios', () => {
    const trees = makeTrees(7, blocks), spans = props.map((p) => ({ kind: p.kind, ...spanOf(p) }));
    expect(trees.filter((t) => t.palm).length).toBeGreaterThan(60);
    expect(trees.filter((t) => !t.palm).length).toBeGreaterThan(200);
    for (const t of trees) {
      const inside = (b: { min: Vec; max: Vec }) => t.x > b.min.x - 0.25 && t.x < b.max.x + 0.25 && t.z > b.min.z - 0.25 && t.z < b.max.z + 0.25;
      expect(solid.filter((b) => b.min.y < 20 && inside(b)).map((b) => b.kind)).toEqual([]);
      expect(spans.filter(inside).map((b) => b.kind)).toEqual([]);
      for (const street of [-200, -100, 0, 100, 200]) if (Math.abs(t.x) < 280 && Math.abs(t.z) < 280) expect(Math.min(Math.abs(t.x - street), Math.abs(t.z - street))).toBeGreaterThan(11.5);
    }
  });
});

describe('física', () => {
  test('sin que nadie los toque, duermen en su lugar', () => {
    const p = new Physics(blocks, props);
    for (const i of p.items) expect(length(add(i.home, i.prop.pos, -1))).toBeLessThan(0.08);
    p.step();
    expect(p.awake).toBe(0);
    run(p, 3);
    expect(p.awake).toBe(0);
    expect(p.items.some((i) => i.loose)).toBe(false);
    expect(strayed(p)).toHaveLength(0);
  });
  test('una onda manda a volar lo cercano y no mueve lo lejano', () => {
    const p = new Physics(blocks, props), pos = { x: 0, y: LAND_TOP + 1, z: 150 };
    expect(blast(p, pos)).toBeGreaterThan(10);
    run(p, 0.6);
    expect(Math.max(...p.items.map((i) => i.pos.y))).toBeGreaterThan(LAND_TOP + 5);
    for (const i of p.items) if (length(add(i.prop.pos, pos, -1)) > 160) expect(length(add(i.pos, i.prop.pos, -1))).toBeLessThan(0.05);
  });
  test('nada atraviesa el piso, y al rato todo se calma', () => {
    const p = new Physics(blocks, props);
    blast(p, { x: 0, y: LAND_TOP + 1, z: 0 });
    for (let s = 0; s < 14; s++) {
      run(p, 1);
      for (const i of p.items) if (!i.gone && Math.abs(i.pos.x) < 298 && Math.abs(i.pos.z) < 298) expect(i.pos.y).toBeGreaterThan(LAND_TOP - 0.3);
    }
    expect(p.awake).toBeLessThan(12);
  });
  test('reiniciar con todo en el aire lo devuelve y lo deja quieto', () => {
    const p = new Physics(blocks, props);
    blast(p, { x: 0, y: LAND_TOP + 1, z: 290 });
    run(p, 0.5);
    expect(strayed(p).length).toBeGreaterThan(5);
    p.reset();
    p.step();
    expect(strayed(p)).toHaveLength(0);
    run(p, 3);
    expect(p.items.some((i) => i.loose)).toBe(false);
    expect(strayed(p)).toHaveLength(0);
    expect(p.items.some((i) => i.gone)).toBe(false);
    expect(p.awake).toBe(0);
  });
  test('los botes flotan y lo demás se hunde', () => {
    const p = new Physics(blocks, props);
    blast(p, { x: 0, y: LAND_TOP + 1, z: 283 });
    blast(p, { x: 0, y: LAND_TOP + 1, z: 283 });
    run(p, 25);
    for (const i of p.items) {
      if (i.prop.kind === 'boat') expect(i.gone).toBe(false);
      else if (!i.gone && i.pos.z > 303) expect(i.pos.y).toBeGreaterThan(-6);
    }
    expect(p.items.some((i) => i.gone)).toBe(true);
  });
  test('una onda en el cielo no mueve nada', () => {
    expect(blast(new Physics(blocks, props), { x: 0, y: 900, z: 0 })).toBe(0);
  });
  test('atropellar un auto lo avienta en la dirección del vuelo', () => {
    const p = new Physics(blocks, props), car = p.items.find((i) => i.prop.kind === 'car')!;
    const c = car.prop.pos;
    p.plough({ x: c.x, y: c.y, z: c.z + 2 }, { x: c.x, y: c.y, z: c.z - 1 }, { x: 0, y: 0, z: -180 });
    run(p, 0.4);
    expect(car.pos.z).toBeLessThan(c.z - 8);
  });
  test('Espectro primero junta las cosas y luego las avienta', () => {
    const p = new Physics(blocks, props), pos = { x: 50, y: 3, z: 72 };
    const w = waveOf(pos, 1, 0, HEROES[1]), far = (i: { pos: Vec }) => length(add(i.pos, pos, -1));
    const near = p.items.filter((i) => far(i) > 10 && far(i) < w.radius - 2), before = near.map(far);
    expect(near.length).toBeGreaterThan(4);
    while (w.pull > 0) { p.gather(w); advance(w, STEP); p.step(); }
    const middle = near.map(far);
    expect(middle.filter((d, k) => d < before[k] - 1.5).length).toBeGreaterThan(near.length * 0.8);
    while (!isOver(w)) { p.push(w, ...advance(w, STEP)); p.step(); }
    run(p, 0.4);
    expect(near.map(far).filter((d, k) => d > middle[k] + 2).length).toBeGreaterThan(near.length * 0.8);
  });
  test('Obsidiana las levanta más alto', () => {
    const top = (hero: HeroData) => {
      const p = new Physics(blocks, props);
      blast(p, { x: 50, y: 3, z: 72 }, 1, 0, hero);
      let y = 0;
      for (let i = 0; i < 120; i++) { p.step(); y = Math.max(y, ...p.items.map((q) => q.pos.y)); }
      return y;
    };
    expect(top(HEROES[2])).toBeGreaterThan(top(HEROES[0]) * 1.4);
  });
  test('reiniciar mientras Espectro atrae lo deja todo quieto', () => {
    const p = new Physics(blocks, props), w = waveOf({ x: 50, y: 3, z: 72 }, 1, 0, HEROES[1]);
    for (let i = 0; i < 12; i++) { p.gather(w); advance(w, STEP); p.step(); }
    p.reset();
    run(p, 1);
    expect(strayed(p)).toHaveLength(0);
    expect(p.awake).toBe(0);
  });
});
