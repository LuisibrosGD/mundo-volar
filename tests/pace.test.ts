import { expect, test } from 'vitest';
import { Pace } from '../src/core/pace';

const run = (p: Pace, ms: number, frames: number) => { let drops = 0; for (let i = 0; i < frames; i++) if (p.frame(ms / 1000)) drops++; return drops; };

test('a 60 cuadros por segundo se queda en alta', () => {
  const p = new Pace();
  expect(run(p, 16.7, 5000)).toBe(0);
  expect(p.quality).toBe('alta');
});
test('si va lento baja un paso a la vez y se detiene en baja', () => {
  const p = new Pace();
  expect(run(p, 30, 180)).toBe(1);
  expect(p.quality).toBe('media');
  expect(run(p, 30, 5000)).toBe(1);
  expect(p.quality).toBe('baja');
});
test('un tirón suelto o una ventana tapada no la bajan', () => {
  const p = new Pace();
  for (let i = 0; i < 20; i++) { run(p, 16.7, 89); run(p, 120, 1); run(p, 4000, 1); }
  expect(p.quality).toBe('alta');
});
