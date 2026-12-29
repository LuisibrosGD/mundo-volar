import { describe, expect, test } from 'vitest';
import { makeBlocks, PLAZA } from '../src/core/blocks';
import { mixOf, sideOf } from '../src/core/sound';
import { vec, type Vec } from '../src/core/vec';
import { floorBelow } from '../src/core/world';

const blocks = makeBlocks(7);
const at = (pos: Vec, vel: Vec = vec(), yaw = 0) => mixOf({ pos, vel }, floorBelow(pos, blocks), yaw, blocks);

describe('qué se oye en cada lugar', () => {
  test('quieto en la calle domina la ciudad; en el malecón, el mar; lejos y alto, el aire', () => {
    const street = at(vec(0, 3, 50)), shore = at(vec(50, 3, 297)), sky = at(vec(0, 900, 0));
    expect(street.city).toBeGreaterThan(0.8);
    expect(street.sea).toBeLessThan(0.05);
    expect(shore.sea).toBeGreaterThan(0.8);
    expect(sky.city + sky.sea + sky.fountain).toBeLessThan(0.05);
    expect(sky.calm).toBeGreaterThan(street.calm);
  });
  test('la isla también tiene orilla, y en mar abierto ya no se oye la ciudad', () => {
    expect(at(vec(600, 3, 66)).sea).toBeGreaterThan(0.8);
    expect(at(vec(600, 3, 0)).sea).toBeLessThan(at(vec(600, 3, 66)).sea);
    expect(at(vec(0, 3, 1500)).city).toBe(0);
    expect(at(vec(0, 3, 1500)).sea).toBe(1);
  });
  test('la fuente se oye al acercarse', () => {
    expect(at(vec(PLAZA.x + 9, 3, PLAZA.z)).fountain).toBeGreaterThan(0.5);
    expect(at(vec(PLAZA.x + 60, 3, PLAZA.z)).fountain).toBeLessThan(0.05);
  });
  test('hay eco entre edificios y casi nada en el cielo o en el mar', () => {
    expect(at(vec(0, 10, 50)).echo).toBeGreaterThan(0.9);
    expect(at(vec(0, 600, 0)).echo).toBeLessThan(0.01);
    expect(at(vec(0, 10, 1500)).echo).toBe(0);
  });
});

describe('lo que cambia con la velocidad', () => {
  test('el viento tapa el ambiente', () => {
    const still = at(vec(0, 10, 50)), fast = at(vec(0, 10, 50), vec(0, 0, -240));
    expect(fast.city).toBeLessThan(still.city * 0.3);
    expect(fast.speed).toBeGreaterThan(0.9);
  });
  test('la capa suena al moverse y a la máxima cede ante el viento', () => {
    const cape = (v: number) => at(vec(0, 500, 0), vec(0, 0, -v)).cape;
    expect(cape(0)).toBe(0);
    expect(cape(60)).toBeGreaterThan(0.9);
    expect(cape(250)).toBeLessThan(cape(60) * 0.5);
  });
  test('pasar junto a una pared se oye de su lado, y solo si va rápido', () => {
    const b = blocks.find((q) => q.kind === 'building' && q.max.y > 60)!, mid = (b.min.z + b.max.z) / 2;
    const p = vec(b.max.x + 3, 20, mid), fly = vec(0, 0, -150);
    expect(at(p, fly).rush).toBeGreaterThan(0.6);
    expect(at(p, fly).side).toBeLessThan(-0.5);
    expect(at(p, vec(0, 0, 150), Math.PI).side).toBeGreaterThan(0.5);
    expect(at(p).rush).toBe(0);
    expect(at(vec(0, 700, 0), fly).rush).toBe(0);
  });
});

test('lo que está a la derecha suena a la derecha, mires a donde mires', () => {
  expect(sideOf(vec(), 0, vec(20, 0, 0))).toBeCloseTo(1);
  expect(sideOf(vec(), Math.PI / 2, vec(0, 0, -20))).toBeCloseTo(1);
  expect(sideOf(vec(), 0, vec(0, 9, 0))).toBe(0);
});
