import { expect, test } from 'vitest';
import { Glance, PITCH_MAX } from '../src/core/glance';

test('subiendo casi vertical se puede mirar hasta abajo, sin pasarse', () => {
  const g = new Glance();
  g.held = true;
  g.turn(0, -9, 1.4);
  expect(1.4 + g.pitch).toBeCloseTo(-PITCH_MAX);
  g.turn(0, 20, 1.4);
  expect(1.4 + g.pitch).toBeCloseTo(PITCH_MAX);
});

test('mientras se mantiene no regresa; al soltar vuelve al rumbo en menos de un segundo', () => {
  const g = new Glance();
  g.held = true;
  g.turn(1, -1, 0);
  g.ease(1);
  expect([g.yaw, g.pitch]).toEqual([1, -1]);
  g.held = false;
  for (let i = 0; i < 60; i++) g.ease(1 / 60);
  expect([g.yaw, g.pitch]).toEqual([0, 0]);
});

test('después de varias vueltas regresa por el lado corto', () => {
  const g = new Glance();
  g.turn(Math.PI * 4 + 0.5, 0, 0);
  g.ease(1 / 60);
  expect(g.yaw).toBeGreaterThan(0);
  expect(g.yaw).toBeLessThan(0.5);
});
