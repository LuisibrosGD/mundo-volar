import type { HeroId, WaveKind } from '../core/heroes';
import type { CapeShape } from '../engine/cape';
import type { Pose } from '../engine/hero';
import eclipse from './eclipse.glb?inline';
import espectro from './espectro.glb?inline';
import obsidiana from './obsidiana.glb?inline';

export type RGB = [number, number, number];
/** Todo lo que se ve de un héroe. Sus números están en core/heroes.ts. */
export interface Look {
  /** Cuerpo hecho por models/heroes.py. */
  glb: string;
  paint: Record<'armor' | 'dark' | 'accent', { color: string; rough: number; metal: number }>;
  glow: string; rim: string;
  /** Colores de estelas, chispas y onda: el más vivo y el de fondo. */
  hot: RGB; mid: RGB; deep: RGB; ring: string;
  cape: CapeShape;
  poses: Partial<Record<'hover' | 'fly' | 'max' | 'charge' | 'burst', Pose>>;
  /** Con qué lanza el rayo: la mano derecha o las dos. */
  beam: 'one' | 'both';
  about: string;
}

const both = (arm: Pose['armR'], legR: Pose['legR'], legL: Pose['legL']) => ({ armR: arm, armL: arm, legR, legL });

export const LOOKS: Record<HeroId, Look> = {
  eclipse: {
    glb: eclipse,
    paint: {
      armor: { color: '#33323f', rough: 0.4, metal: 0.45 }, dark: { color: '#11121b', rough: 0.55, metal: 0.3 }, accent: { color: '#8e1f2f', rough: 0.6, metal: 0.1 },
    },
    glow: '#ff4a16', rim: '#7a70c8',
    hot: [2.2, 0.7, 0.2], mid: [1, 0.2, 0.05], deep: [0.5, 0.05, 0.12], ring: '#ff8a4a',
    cape: {
      half: 0.255, y: 0.535, z: 0.185, curl: 0.09, back: 0.2, spread: 2.1, flutter: 1,
      lengths: [1.42, 1.3, 1.56, 1.38, 1.66, 1.44, 1.7, 1.4, 1.6, 1.28, 1.45], cuts: [], cutRow: 0,
      outside: '#232230', inside: '#a01c30', tip: [2.1, 0.75, 0.8],
    },
    poses: {},
    beam: 'one',
    about: 'Equilibrado. Su onda es una corona solar que lo barre todo.',
  },
  espectro: {
    glb: espectro,
    paint: {
      armor: { color: '#241d2e', rough: 0.75, metal: 0.05 }, dark: { color: '#120e18', rough: 0.8, metal: 0.05 }, accent: { color: '#4d3a63', rough: 0.8, metal: 0 },
    },
    glow: '#12c4b8', rim: '#6fa6d8',
    hot: [0.35, 1.9, 1.8], mid: [0.08, 0.5, 0.72], deep: [0.16, 0.08, 0.5], ring: '#5fe3db',
    cape: {
      half: 0.2, y: 0.5, z: 0.16, curl: 0.07, back: 0.17, spread: 2.3, flutter: 1.7,
      lengths: [1.35, 1.5, 1.2, 1.75, 1.62, 1.95, 1.7, 1.98, 1.55, 1.8, 1.3, 1.5, 1.3], cuts: [2, 5, 7, 10], cutRow: 5,
      outside: '#2f2740', inside: '#4f3f78', tip: [1.7, 2, 2.4],
    },
    poses: {
      hover: { pitch: -0.18, drop: 0, torso: -0.06, head: 0.18, ...both([0.12, 0.5, 0.55], [-0.02, 0.03, -0.45], [-0.22, 0.03, -0.7]) },
      fly: { pitch: -1.12, drop: 0, torso: 0.05, head: 0.85, ...both([-0.45, 0.45, 0.08], [-0.02, 0.03, -0.1], [-0.1, 0.03, -0.25]) },
      max: { pitch: -1.48, drop: 0, torso: 0.05, head: 1.05, ...both([-0.2, 0.2, 0.04], [-0.04, 0.01, -0.03], [-0.02, 0.01, -0.06]) },
      charge: { pitch: -0.05, drop: 0, torso: -0.12, head: 0, ...both([1.5, 0.5, 0.35], [0.25, 0.03, -0.7], [-0.1, 0.03, -0.5]) },
      burst: { pitch: 0.15, drop: 0, torso: 0.35, head: 0.3, ...both([0.35, 1.5, 0.05], [-0.2, 0.05, -0.2], [-0.35, 0.05, -0.4]) },
    },
    beam: 'one',
    about: 'El más rápido y ágil. Su onda atrae las cosas y luego las expulsa.',
  },
  obsidiana: {
    glb: obsidiana,
    paint: {
      armor: { color: '#3b3b4c', rough: 0.5, metal: 0.25 }, dark: { color: '#17171f', rough: 0.7, metal: 0.15 }, accent: { color: '#3a1633', rough: 0.8, metal: 0 },
    },
    glow: '#ff1f78', rim: '#8a6fae',
    hot: [2.3, 0.35, 1.15], mid: [0.85, 0.05, 0.4], deep: [0.35, 0.03, 0.25], ring: '#ff4d95',
    cape: {
      half: 0.27, y: 0.47, z: 0.27, curl: 0.05, back: 0.28, spread: 1.9, flutter: 0.6,
      lengths: [0.7, 0.98, 0.62, 1.08, 0.8, 1.15, 0.72, 1.02, 0.64], cuts: [2, 5], cutRow: 6,
      outside: '#3a1633', inside: '#27102a', tip: [0.7, 0.7, 0.7],
    },
    poses: {
      hover: { pitch: -0.06, drop: 0, torso: -0.06, head: 0.05, ...both([0.1, 0.42, 0.65], [0.42, 0.16, -0.85], [0.02, 0.16, -0.3]) },
      fly: { pitch: -1.05, drop: 0, torso: 0.05, head: 0.75, ...both([-0.25, 0.42, 0.35], [-0.02, 0.1, -0.2], [-0.12, 0.1, -0.4]) },
      max: { pitch: -1.44, drop: 0, torso: 0.05, head: 0.9, ...both([2.95, 0.1, 0.05], [-0.05, 0.07, -0.05], [-0.02, 0.07, -0.15]) },
      charge: { pitch: 0.1, drop: 0, torso: 0.28, head: 0.1, ...both([2.75, 0.3, 0.75], [0.75, 0.14, -1.2], [0.4, 0.14, -0.9]) },
      burst: { pitch: -0.3, drop: 0, torso: -0.55, head: 0.3, ...both([0.95, 0.12, 0.1], [1.2, 0.14, -1.4], [0.8, 0.14, -1.2]) },
    },
    beam: 'both',
    about: 'Lento y brutal. Su onda agrieta el suelo y lanza rocas.',
  },
};
export const KIND: Record<WaveKind, number> = { corona: 0, pull: 1, quake: 2 };
