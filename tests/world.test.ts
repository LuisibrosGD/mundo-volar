import { expect, test } from 'vitest';
import { contact, floorBelow, rayHit, type Box } from '../src/core/world';

const box: Box = { min: { x: 0, y: 0, z: 0 }, max: { x: 10, y: 20, z: 10 } };

test('una esfera lejos no toca la caja', () => {
  expect(contact({ x: -5, y: 5, z: 5 }, 1, box)).toBeNull();
});

test('una esfera que asoma se empuja hacia afuera', () => {
  const c = contact({ x: -0.5, y: 5, z: 5 }, 1, box)!;
  expect(c.n).toEqual({ x: -1, y: 0, z: 0 });
  expect(c.depth).toBeCloseTo(0.5);
});

test('con el centro adentro sale por la cara más cercana', () => {
  const c = contact({ x: 5, y: 19, z: 5 }, 1, box)!;
  expect(c.n).toEqual({ x: 0, y: 1, z: 0 });
  expect(c.depth).toBeCloseTo(2);
});

test('el piso debajo es el techo de la caja, o el mar', () => {
  expect(floorBelow({ x: 5, y: 50, z: 5 }, [box])).toBe(20);
  expect(floorBelow({ x: 5, y: 10, z: 50 }, [box])).toBe(0);
});

test('el rayo se detiene en la cara y si no hay nada llega completo', () => {
  expect(rayHit({ x: -10, y: 5, z: 5 }, { x: 1, y: 0, z: 0 }, 50, [box])).toBeCloseTo(10);
  expect(rayHit({ x: -10, y: 5, z: 5 }, { x: -1, y: 0, z: 0 }, 50, [box])).toBe(50);
  expect(rayHit({ x: -10, y: 5, z: 5 }, { x: 1, y: 0, z: 0 }, 6, [box])).toBe(6);
});
