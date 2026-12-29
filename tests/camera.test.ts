import { expect, test } from 'vitest';
import { clipDistance, distanceFor, fovFor } from '../src/core/camera';
import { FLIGHT } from '../src/core/flight';

test('la cámara se abre de 60 a 95 grados', () => {
  expect(fovFor(0, 1)).toBe(60);
  expect(fovFor(FLIGHT.max, 1)).toBeCloseTo(95);
  expect(fovFor(FLIGHT.max * 2, 1)).toBeCloseTo(95);
  expect(fovFor(FLIGHT.max, 0)).toBe(60);
});

test('se aleja al acelerar', () => {
  expect(distanceFor(FLIGHT.max)).toBeGreaterThan(distanceFor(0) + 2);
});

test('queda antes de la pared y nunca detrás', () => {
  const wall = { min: { x: -9, y: -9, z: 4 }, max: { x: 9, y: 9, z: 6 } };
  const back = { x: 0, y: 0, z: 1 };
  expect(clipDistance({ x: 0, y: 0, z: 0 }, back, 8, [wall])).toBeLessThan(4);
  expect(clipDistance({ x: 0, y: 0, z: 0 }, back, 8, [])).toBe(8);
  expect(clipDistance({ x: 0, y: 0, z: 3.9 }, back, 8, [wall])).toBeGreaterThanOrEqual(0);
});
