import { describe, expect, test } from 'vitest';
import { advance, Charger, isOver, kickAt, WAVE, waveOf } from '../src/core/wave';
import { FLIGHT } from '../src/core/flight';
import { HEROES } from '../src/core/heroes';

const [ECLIPSE, ESPECTRO, OBSIDIANA] = HEROES;
const at = { x: 0, y: 5, z: 0 }, DT = 1 / 60;

test('el radio va de 15 a 60 metros', () => {
  expect(waveOf(at, 0, 0, ECLIPSE).radius).toBe(15);
  expect(waveOf(at, 1, FLIGHT.max, ECLIPSE).radius).toBe(60);
  expect(waveOf(at, 9, 9999, ECLIPSE).radius).toBe(60);
});

test('crece con la carga y también con la velocidad', () => {
  expect(waveOf(at, 1, 0, ECLIPSE).radius).toBeGreaterThan(waveOf(at, 0.3, 0, ECLIPSE).radius);
  expect(waveOf(at, 0, 250, ECLIPSE).radius).toBeGreaterThan(waveOf(at, 0, 100, ECLIPSE).radius);
  expect(waveOf(at, 0, 250, ECLIPSE).radius).toBeGreaterThan(waveOf(at, 0, 0, ECLIPSE).radius * 2);
});

test('el frente recorre todo el radio, sin huecos ni retrocesos', () => {
  const w = waveOf(at, 0.5, 100, ECLIPSE);
  let last = 0;
  while (!isOver(w)) {
    const [from, to] = advance(w, DT);
    expect(from).toBe(last);
    expect(to).toBeGreaterThanOrEqual(from);
    last = to;
  }
  expect(last).toBeCloseTo(w.radius);
});

test('empuja menos lejos que cerca, y más con más fuerza', () => {
  const w = waveOf(at, 0, 0, ECLIPSE), strong = waveOf(at, 1, 250, ECLIPSE);
  expect(kickAt(w, 2)).toBeGreaterThan(kickAt(w, 14));
  expect(kickAt(w, 14)).toBeGreaterThan(0);
  expect(kickAt(strong, 5)).toBeGreaterThan(kickAt(w, 5) * 2);
});

describe('carga', () => {
  const hold = (c: Charger, on: boolean, seconds: number) => {
    const out: number[] = [];
    for (let i = 0; i < Math.round(seconds / DT); i++) { const r = c.step(on, DT); if (r !== null) out.push(r); }
    return out;
  };
  test('sale al soltar y llega al tope en 1.5 segundos', () => {
    const c = new Charger();
    expect(hold(c, true, 0.75)).toEqual([]);
    expect(hold(c, false, 0.1)[0]).toBeCloseTo(0.5, 1);
    hold(c, false, WAVE.wait);
    hold(c, true, 5);
    expect(hold(c, false, 0.1)).toEqual([1]);
  });
  test('un toque breve también cuenta', () => {
    const c = new Charger();
    c.step(true, DT);
    expect(c.step(false, DT)).toBeLessThan(0.05);
  });
  test('hay que esperar un segundo entre ondas', () => {
    const c = new Charger();
    hold(c, true, 0.2);
    expect(hold(c, false, 0.05)).toHaveLength(1);
    hold(c, true, 0.3);
    expect(hold(c, false, 0.05)).toHaveLength(0);
    hold(c, false, 1);
    hold(c, true, 0.2);
    expect(hold(c, false, 0.05)).toHaveLength(1);
  });
  test('al cancelar, por ejemplo en pausa, no sale nada', () => {
    const c = new Charger();
    hold(c, true, 1);
    c.cancel();
    expect(hold(c, false, 1)).toEqual([]);
  });
});

describe('ondas de cada héroe', () => {
  test('Obsidiana golpea más fuerte y más lejos; Espectro, menos', () => {
    const [e, s, o] = [ECLIPSE, ESPECTRO, OBSIDIANA].map((h) => waveOf(at, 1, 250, h));
    expect(kickAt(o, 0)).toBeCloseTo(kickAt(e, 0) * 1.45);
    expect(kickAt(s, 0)).toBeCloseTo(kickAt(e, 0) * 0.75);
    expect(o.radius).toBeGreaterThan(e.radius);
    expect(s.radius).toBeLessThan(e.radius);
  });
  test('la de Espectro espera mientras atrae y luego sale completa', () => {
    const w = waveOf(at, 1, 0, ESPECTRO);
    let t = 0;
    while (w.pull > 0) { expect(advance(w, DT)).toEqual([0, 0]); t += DT; }
    expect(t).toBeCloseTo(WAVE.pull, 1);
    expect(isOver(w)).toBe(false);
    while (!isOver(w)) advance(w, DT);
    expect(w.front).toBeCloseTo(w.radius);
  });
});
