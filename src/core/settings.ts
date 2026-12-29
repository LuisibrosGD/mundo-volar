import { HEROES, type HeroId } from './heroes';
import { clamp } from './vec';

export const QUALITIES = ['alta', 'media', 'baja'] as const;
export interface Settings {
  sense: number; invert: boolean; shake: number; wide: number; quality: (typeof QUALITIES)[number]; volume: number; hero: HeroId;
}
export const DEFAULTS: Settings = { sense: 1, invert: false, shake: 1, wide: 1, quality: 'alta', volume: 0.8, hero: 'eclipse' };

/** Lee lo guardado sin confiar en ello: lo que no sirva vuelve a lo normal. */
export function readSettings(text: string | null): Settings {
  let raw: Record<string, unknown> = {};
  try {
    const v: unknown = JSON.parse(text ?? '');
    if (v && typeof v === 'object') raw = v as Record<string, unknown>;
  } catch { /* nada guardado, o dañado */ }
  const num = (key: 'sense' | 'shake' | 'wide' | 'volume', lo: number, hi: number) => {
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
    hero: HEROES.find((h) => h.id === raw.hero)?.id ?? DEFAULTS.hero,
  };
}
