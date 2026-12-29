import { expect, test } from 'vitest';
import { DEFAULTS, readSettings } from '../src/core/settings';

test('sin nada guardado o con algo dañado usa los normales', () => {
  for (const text of [null, '', '{', 'null', '[]', '5', '"hola"']) expect(readSettings(text)).toEqual(DEFAULTS);
});

test('conserva lo válido y corrige lo demás', () => {
  const s = readSettings(JSON.stringify({ sense: 99, shake: 'mucho', invert: true, quality: 'ultra', volume: 0, ambient: -3, full: 'sí', hero: 'batman', power: 'volar', otro: 1 }));
  expect(s).toEqual({ ...DEFAULTS, sense: 2.5, invert: true, volume: 0, ambient: 0 });
});

test('recuerda al último héroe y su poder', () => {
  expect(readSettings('{"power":"beam"}').power).toBe('beam');
  expect(readSettings('{"hero":"obsidiana"}').hero).toBe('obsidiana');
});

test('respeta lo que se guardó antes de que hubiera ajustes nuevos', () => {
  expect(readSettings('{"sense":1.4,"quality":"alta","volume":0.3}')).toEqual({ ...DEFAULTS, sense: 1.4, quality: 'alta', volume: 0.3 });
});
