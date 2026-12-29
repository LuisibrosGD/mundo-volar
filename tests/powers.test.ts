import { expect, test } from 'vitest';
import { angleOf, Choice, POWERS, Press, WHEEL } from '../src/core/powers';

test('sin mover el mouse, o apenas, se queda el que había', () => {
  for (const now of [0, 1]) {
    const c = new Choice(now, 2);
    expect(c.index).toBe(now);
    c.move(WHEEL.dead * 0.6, 0); c.move(-WHEEL.dead * 1.2, 5);
    expect(c.index).toBe(now);
  }
});
test('con dos, uno queda a la izquierda y otro a la derecha', () => {
  const c = new Choice(0, 2);
  c.move(60, 0);
  expect(c.index).toBe(1);
  c.move(-120, 0);
  expect(c.index).toBe(0);
});
test('después de un movimiento enorme, regresar cuesta poco', () => {
  const c = new Choice(0, 2);
  c.move(5000, 0);
  expect(c.x).toBeCloseTo(WHEEL.reach);
  c.move(-WHEEL.reach - WHEEL.dead - 1, 0);
  expect(c.index).toBe(0);
});
test('apuntar al centro de cada pedazo lo elige, haya los que haya', () => {
  for (const count of [2, 3, 5, 8]) for (let i = 0; i < count; i++) {
    const c = new Choice(count - 1 - i, count), a = angleOf(i, count);
    c.move(Math.sin(a) * 80, -Math.cos(a) * 80);
    expect(c.index).toBe(i);
  }
});
test('todos los poderes tienen su lugar y ninguno se repite', () => {
  expect(new Set(POWERS.map((p) => p.id)).size).toBe(POWERS.length);
  for (const [i, p] of POWERS.entries()) {
    const c = new Choice((i + 1) % POWERS.length, POWERS.length), a = angleOf(i, POWERS.length);
    c.move(Math.sin(a) * 60, -Math.cos(a) * 60);
    expect(POWERS[c.index].id).toBe(p.id);
  }
});
test('un clic cuenta una vez, y espera a que el poder esté listo', () => {
  const p = new Press();
  expect([p.step(true), p.step(true), p.step(false), p.step(true)]).toEqual([true, false, false, true]);
  p.step(false);
  expect([p.step(true, false), p.step(true, false), p.step(true, true), p.step(true, true)]).toEqual([false, false, true, false]);
  p.step(false);
  p.step(true, false); p.step(false, false);
  expect(p.step(false, true)).toBe(false);
});
