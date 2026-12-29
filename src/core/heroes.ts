import type { Hero } from './flight';

/** Cómo es la onda: se expande, atrae antes de expulsar, o golpea el suelo. */
export type WaveKind = 'corona' | 'pull' | 'quake';
export type HeroId = 'eclipse' | 'espectro' | 'obsidiana';
export interface HeroData extends Hero { id: HeroId; force: number; wave: WaveKind }

export const HEROES: readonly HeroData[] = [
  { id: 'eclipse', name: 'Eclipse', speed: 1, turn: 1, force: 1, wave: 'corona' },
  { id: 'espectro', name: 'Espectro', speed: 1.15, turn: 1.35, force: 0.75, wave: 'pull' },
  { id: 'obsidiana', name: 'Obsidiana', speed: 0.85, turn: 0.75, force: 1.45, wave: 'quake' },
];
export const heroOf = (id: HeroId): HeroData => HEROES.find((h) => h.id === id) ?? HEROES[0];
