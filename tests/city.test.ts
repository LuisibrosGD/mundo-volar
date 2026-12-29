import { expect, test } from 'vitest';
import { HALF, makeBlocks } from '../src/core/blocks';
import { newFlight, NO_INPUT, RADIUS, step, type Input } from '../src/core/flight';
import { HEROES } from '../src/core/heroes';
import { random } from '../src/core/random';
import { length } from '../src/core/vec';
import { contact } from '../src/core/world';

const blocks = makeBlocks(7);

test('volando y corriendo a lo loco por el barrio nunca queda dentro de algo ni atorado', () => {
  const rnd = random(11), stuck: string[] = [];
  for (let trip = 0; trip < 90; trip++) {
    const f = newFlight({ x: (rnd() * 2 - 1) * HALF, y: 230, z: (rnd() * 2 - 1) * HALF }), hero = HEROES[trip % 3];
    let input: Input = { ...NO_INPUT, forward: true };
    for (let i = 0; i < 60 * 14; i++) {
      if (i % 40 === 0) {
        input = { ...NO_INPUT, forward: rnd() < 0.85, back: rnd() < 0.1, left: rnd() < 0.25, right: rnd() < 0.25, up: rnd() < 0.15, down: rnd() < 0.3, boost: rnd() < 0.5, drop: rnd() < 0.15, yaw: input.yaw + (rnd() - 0.5) * 2.4, pitch: (rnd() - 0.6) * 1.6 };
      }
      step(f, input, 1 / 60, blocks, hero);
      const inside = blocks.find((b) => (contact(f.pos, RADIUS, b)?.depth ?? 0) > 0.08);
      if (inside) { stuck.push(`viaje ${trip}, dentro de ${inside.kind}`); break; }
    }
    // Desde donde haya quedado, alguna dirección tiene que sacarlo.
    const from = { ...f.pos };
    const free = [0, 1, 2, 3].some((k) => {
      const g = structuredClone(f);
      for (let i = 0; i < 60 * 4; i++) step(g, { ...NO_INPUT, forward: true, yaw: (k * Math.PI) / 2, pitch: g.pos.y < 6 ? 0.4 : 0 }, 1 / 60, blocks, hero);
      return length({ x: g.pos.x - from.x, y: g.pos.y - from.y, z: g.pos.z - from.z }) > 10;
    });
    if (!free) stuck.push(`viaje ${trip}, atorado en ${Object.values(from).map(Math.round)}`);
  }
  expect(stuck).toEqual([]);
}, 60000);
