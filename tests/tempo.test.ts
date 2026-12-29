import { expect, test } from 'vitest';
import { HEROES } from '../src/core/heroes';
import { Tempo, TEMPO, tempoOf } from '../src/core/tempo';

const [ECLIPSE, ESPECTRO, OBSIDIANA] = HEROES;
const run = (t: Tempo, s: number) => { for (let i = 0; i < Math.round(s * 60); i++) t.step(1 / 60); };

test('frena el mundo, se acaba solo y vuelve a su paso normal', () => {
  const t = new Tempo();
  expect(t.rate).toBe(1);
  expect(t.toggle(ECLIPSE)).toBe(true);
  run(t, TEMPO.enter + 0.05);
  expect(t.rate).toBeCloseTo(TEMPO.scale);
  run(t, TEMPO.last);
  expect(t.on).toBe(false);
  run(t, TEMPO.leave + 0.05);
  expect(t.rate).toBe(1);
});
test('otro clic lo termina antes, y hay que esperar para repetirlo', () => {
  const t = new Tempo();
  t.toggle(ECLIPSE); run(t, 1);
  expect(t.toggle(ECLIPSE)).toBe(true);
  expect(t.on).toBe(false);
  expect(t.toggle(ECLIPSE)).toBe(false);
  run(t, TEMPO.wait + 0.05);
  expect(t.toggle(ECLIPSE)).toBe(true);
});
test('Espectro lo frena más y Obsidiana lo sostiene más', () => {
  expect(tempoOf(ESPECTRO).scale).toBeLessThan(tempoOf(ECLIPSE).scale);
  expect(tempoOf(OBSIDIANA).last).toBeGreaterThan(tempoOf(ECLIPSE).last);
});
