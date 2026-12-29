import { beforeAll, expect, test } from 'vitest';
import { makeBlocks } from '../src/core/blocks';
import { choose, gripOf, slotOf, throwAt } from '../src/core/grip';
import { HEROES } from '../src/core/heroes';
import { Physics, startPhysics } from '../src/core/physics';
import { makeProps } from '../src/core/props';
import { add, length, norm, type Vec } from '../src/core/vec';

const at = (x: number, y: number, z: number) => ({ pos: { x, y, z }, gone: false });
const zero: Vec = { x: 0, y: 0, z: 0 }, look: Vec = { x: 0, y: 0, z: -1 }, spec = { count: 3, reach: 70 };
beforeAll(startPhysics);

test('toma lo que está al centro y sus vecinos más cercanos', () => {
  const a = at(1, 0, -30), b = at(6, 0, -32), c = at(-9, 0, -30), d = at(-14, 0, -30), far = at(0, 0, -90), back = at(0, 0, 20);
  expect(choose([d, far, back, c, b, a], zero, zero, look, spec, [])).toEqual([a, b, c]);
});
test('no toma lo que está a un lado, lejos, hundido o detrás de un edificio', () => {
  expect(choose([at(30, 0, -30), at(0, 0, -90), { ...at(0, 0, -30), gone: true }], zero, zero, look, spec, [])).toEqual([]);
  const wall = { min: { x: -20, y: -20, z: -20 }, max: { x: 20, y: 20, z: -10 } };
  expect(choose([at(0, 0, -30)], zero, zero, look, spec, [wall])).toEqual([]);
});
test('lo que flota no tapa el centro de la pantalla ni se encima', () => {
  for (const h of HEROES) {
    const n = gripOf(h).count, all = Array.from({ length: n }, (_, i) => slotOf(i, n, zero, 0));
    for (const [i, p] of all.entries()) {
      expect(Math.hypot(p.x, p.y)).toBeGreaterThan(4);
      for (const q of all.slice(i + 1)) expect(length(add(p, q, -1))).toBeGreaterThan(4.4);
    }
  }
});
test('lo lanzado va al blanco y suma el impulso del héroe, nunca lo resta', () => {
  const v = throwAt(zero, { x: 0, y: 0, z: -100 }, 60, { x: 0, y: 0, z: -50 });
  expect(v.z).toBeCloseTo(-110);
  expect(throwAt(zero, { x: 0, y: 0, z: -100 }, 60, { x: 0, y: 0, z: 50 }).z).toBeCloseTo(-60);
});

test('un auto se levanta, sigue al héroe y, lanzado, pega fuerte en la pared', () => {
  const p = new Physics(makeBlocks(7), makeProps(7)), car = p.items.find((i) => i.prop.kind === 'car')!;
  let hero = add(car.home, { x: 0, y: 8, z: 10 });
  for (let i = 0; i < 90; i++) { p.carry(car, slotOf(0, 1, hero, 0), zero, 1); p.step(); }
  expect(length(add(car.pos, slotOf(0, 1, hero, 0), -1))).toBeLessThan(1.5);
  const vel = { x: 0, y: 30, z: 0 };
  for (let i = 0; i < 60; i++) { hero = add(hero, vel, 1 / 60); p.carry(car, slotOf(0, 1, hero, 0), vel, 1); p.step(); }
  expect(length(add(car.pos, slotOf(0, 1, hero, 0), -1))).toBeLessThan(2);
  const wall = makeBlocks(7).find((b) => b.kind === 'building' && b.max.y > 60)!;
  const goal = { x: (wall.min.x + wall.max.x) / 2, y: 30, z: (wall.min.z + wall.max.z) / 2 };
  car.body.setTranslation({ x: wall.max.x + 9, y: 30, z: goal.z }, true);
  p.step();
  p.hurl(car, throwAt(car.pos, goal, 62, zero));
  let hard = 0;
  for (let i = 0; i < 60; i++) { p.step(); hard += p.bumps.filter((b) => b.hard).length; }
  expect(hard).toBe(1);
  expect(car.pos.x).toBeGreaterThan(wall.max.x);
  p.reset();
  expect(car.pos).toBe(car.home);
  expect(norm(car.vel)).toBeDefined();
});
