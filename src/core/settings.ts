import { HEROES, type HeroId } from './heroes';
import { POWERS, type PowerId } from './powers';
import { clamp } from './vec';

export const QUALITIES = ['auto', 'alta', 'media', 'baja'] as const;
export type Quality = (typeof QUALITIES)[number];
export interface Settings {
  sense: number; invert: boolean; shake: number; wide: number; quality: Quality; hero: HeroId; power: PowerId;
  volume: number;
  /** Viento, mar y ciudad, aparte de los golpes. */
  ambient: number;
  /** Pasar a pantalla completa al empezar a volar. */
  full: boolean;
}
export const DEFAULTS: Settings = { sense: 1, invert: false, shake: 1, wide: 1, quality: 'auto', hero: 'eclipse', power: 'wave', volume: 0.8, ambient: 0.8, full: false };

/** Lee lo guardado sin confiar en ello: lo que no sirva vuelve a lo normal. */
export function readSettings(text: string | null): Settings {
  let raw: Record<string, unknown> = {};
  try {
    const v: unknown = JSON.parse(text ?? '');
    if (v && typeof v === 'object') raw = v as Record<string, unknown>;
  } catch { /* nada guardado, o dañado */ }
  const num = (key: 'sense' | 'shake' | 'wide' | 'volume' | 'ambient', lo: number, hi: number) => {
    const v = raw[key];
    return typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : DEFAULTS[key];
  };
  return {
    sense: num('sense', 0.3, 2.5),
    invert: typeof raw.invert === 'boolean' ? raw.invert : DEFAULTS.invert,
    shake: num('shake', 0, 1),
    wide: num('wide', 0, 1),
    quality: QUALITIES.find((q) => q === raw.quality) ?? DEFAULTS.quality,
    volume: num('volume', 0, 1),
    ambient: num('ambient', 0, 1),
    full: typeof raw.full === 'boolean' ? raw.full : DEFAULTS.full,
    hero: HEROES.find((h) => h.id === raw.hero)?.id ?? DEFAULTS.hero,
    power: POWERS.find((p) => p.id === raw.power)?.id ?? DEFAULTS.power,
  };
}
