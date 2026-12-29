import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Block, RoofKind } from '../core/blocks';
import type { Detail, DetailKind, Sign } from '../core/details';
import { boxes, wallTint } from './city';
import { box, glowPoints, part, type RGB } from './props';

const W: RGB = [1, 1, 1], DIM: RGB = [0.55, 0.55, 0.6], DARK: RGB = [0.1, 0.1, 0.14];
const tube = (r0: number, r1: number, h: number, x: number, y: number, z: number, c: RGB, n = 12) => part(new THREE.CylinderGeometry(r0, r1, h, n), x, y, z, c);

/** Todo mide 1 de lado: cada pieza se estira a su medida. */
const SHAPES: Record<DetailKind, () => THREE.BufferGeometry[]> = {
  ledge: () => [box(1, 1, 1, 0, 0, 0, W)],
  // Alto junto al muro y bajo en la orilla, con franjas.
  awning: () => Array.from({ length: 8 }, (_, i) => {
    const g = new THREE.BufferGeometry(), a = -0.5 + i / 8, b = a + 1 / 8;
    g.setAttribute('position', new THREE.Float32BufferAttribute([a, 0.5, 0.5, b, 0.5, 0.5, b, -0.2, -0.5, a, 0.5, 0.5, b, -0.2, -0.5, a, -0.2, -0.5, a, -0.2, -0.5, b, -0.2, -0.5, b, -0.5, -0.5, a, -0.2, -0.5, b, -0.5, -0.5, a, -0.5, -0.5], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(24), 2));
    g.computeVertexNormals();
    return part(g, 0, 0, 0, i % 2 ? [0.75, 0.7, 0.72] : W);
  }),
  mast: () => [tube(0.04, 0.32, 1, 0, 0, 0, DIM, 6), box(1.6, 0.012, 0.12, 0, 0.1, 0, DIM), box(1.1, 0.012, 0.12, 0, 0.25, 0, DIM)],
  rail: () => [
    box(1, 0.08, 1, 0, 0.46, 0, W), box(1, 0.05, 0.5, 0, 0.05, 0, DIM), box(1, 0.05, 0.5, 0, -0.25, 0, DIM),
    ...[-0.498, -0.166, 0.166, 0.498].map((x) => box(0.022, 1, 1.1, x, 0, 0, W)),
  ],
  rock: () => [part(new THREE.IcosahedronGeometry(0.62, 1), 0, 0, 0, W)],
};
const TINTS: Record<DetailKind, string[]> = {
  ledge: [], awning: ['#8e3346', '#2f5a72', '#6d4a86', '#8a6231', '#2f6a5c'], mast: ['#77738f'], rail: ['#8a86a6'], rock: ['#3a3648', '#474155', '#2f2c3d'],
};

const ROOF: Record<RoofKind, () => THREE.BufferGeometry[]> = {
  stairs: () => [box(1, 0.94, 1, 0, -0.03, 0, W), box(1.06, 0.06, 1.06, 0, 0.47, 0, DIM), box(0.24, 0.68, 0.02, 0.1, -0.15, -0.5, DARK), box(0.1, 0.06, 0.05, 0.1, 0.28, -0.51, [2.4, 1.4, 0.6])],
  tank: () => [
    tube(0.48, 0.48, 0.56, 0, 0.06, 0, W, 14), tube(0.01, 0.52, 0.18, 0, 0.41, 0, DIM, 14), box(0.86, 0.04, 0.86, 0, -0.24, 0, DARK),
    tube(0.49, 0.49, 0.02, 0, 0.2, 0, DARK, 14), tube(0.49, 0.49, 0.02, 0, -0.08, 0, DARK, 14),
    ...[-0.34, 0.34].flatMap((x) => [-0.34, 0.34].map((z) => box(0.07, 0.28, 0.07, x, -0.37, z, DARK))),
  ],
  vent: () => [box(1, 0.86, 1, 0, -0.07, 0, W), ...[-0.25, 0.25].flatMap((x) => [tube(0.2, 0.2, 0.12, x, 0.42, 0, DIM), tube(0.15, 0.15, 0.02, x, 0.49, 0, DARK)]), box(0.8, 0.5, 0.02, 0, -0.08, -0.5, DARK)],
  board: () => [box(1, 0.7, 0.6, 0, 0.15, 0, DARK), ...[-0.36, 0, 0.36].map((x) => box(0.03, 0.34, 0.8, x, -0.33, 0, DIM))],
};
const ROOF_TINT: Record<RoofKind, string> = { stairs: '#5f5872', tank: '#7a5648', vent: '#7d7c92', board: '#6a6880' };

export function makeDetailsView(blocks: readonly Block[], details: readonly Detail[], signs: readonly Sign[]): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05, side: THREE.DoubleSide });
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), color = new THREE.Color();
  const masts: number[] = [];
  for (const kind of Object.keys(SHAPES) as DetailKind[]) {
    const list = details.filter((d) => d.kind === kind);
    const mesh = new THREE.InstancedMesh(mergeGeometries(SHAPES[kind]()), kind === 'rock' ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, flatShading: true }) : mat, list.length);
    list.forEach((d, i) => {
      m.compose(new THREE.Vector3(d.pos.x, d.pos.y, d.pos.z), q.setFromAxisAngle(up, d.yaw), new THREE.Vector3(d.size.x, d.size.y, d.size.z));
      mesh.setMatrixAt(i, m);
      const tints = TINTS[kind];
      if (tints.length) color.set(tints[Math.floor(d.tint * tints.length) % tints.length]); else color.set('#6a6280').multiplyScalar(0.85 + d.tint * 0.3);
      mesh.setColorAt(i, color);
      if (kind === 'mast') masts.push(d.pos.x, d.pos.y + d.size.y / 2, d.pos.z);
    });
    mesh.castShadow = kind !== 'rail' && kind !== 'rock';
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  for (const kind of Object.keys(ROOF) as RoofKind[]) {
    const list = blocks.filter((b) => b.kind === kind), shape = mergeGeometries(ROOF[kind]());
    if (kind !== 'board') { group.add(boxes(list, mat, shape, (b) => (kind === 'stairs' ? wallTint(2, b.tint) : ROOF_TINT[kind]))); continue; }
    // El anuncio puede ir a lo largo de cualquiera de los dos ejes.
    group.add(boxes(list.filter((b) => b.max.x - b.min.x > 1), mat, shape, () => ROOF_TINT.board));
    group.add(boxes(list.filter((b) => b.max.x - b.min.x < 1), mat, shape.clone().rotateY(Math.PI / 2), () => ROOF_TINT.board));
  }
  group.add(signMesh(signs.filter((s) => !s.tall), billboards(), 2, 4, 0.36), signMesh(signs.filter((s) => s.tall), neons(), 8, 1, 0.12));
  group.add(glowPoints(masts, masts.map((_, i) => [2.2, 0.2, 0.16][i % 3])));
  return group;
}

/** Letreros de dos caras. Cada uno toma su cuadro de la misma imagen. */
function signMesh(list: readonly Sign[], art: THREE.Texture, cols: number, rows: number, thick: number): THREE.InstancedMesh {
  const face = new THREE.PlaneGeometry(1, 1).translate(0, 0, thick), shape = mergeGeometries([face, face.clone().rotateY(Math.PI)]);
  shape.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((s) => [s.art % cols, Math.floor(s.art / cols)])), 2));
  const mat = new THREE.MeshBasicMaterial({ map: art });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = (vMapUv + aCell) / vec2(${cols}.0, ${rows}.0);`);
  };
  mat.customProgramCacheKey = () => `letreros-${cols}`;
  const mesh = new THREE.InstancedMesh(shape, mat, list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion();
  list.forEach((s, i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(s.n.x, s.n.z));
    mesh.setMatrixAt(i, m.compose(new THREE.Vector3(s.pos.x, s.pos.y, s.pos.z), q, new THREE.Vector3(s.w, s.h, 1)));
  });
  mesh.computeBoundingSphere();
  return mesh;
}

function sheet(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function neon(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string, wide: number): void {
  g.font = `700 ${size}px "Trebuchet MS", sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = color; g.shadowBlur = size * 0.35;
  g.fillStyle = color; g.fillText(text, x, y, wide);
  g.shadowBlur = 0;
  g.fillStyle = 'rgba(255,255,255,0.45)'; g.fillText(text, x, y, wide);
}

const billboards = () => sheet(1024, 1024, (g) => {
  const ads: [string, string, string, string][] = [
    ['LUNA COLA', 'fría hasta el amanecer', '#3a1530', '#ff7d9c'], ['HOTEL MAREA', 'duerme sobre el agua', '#0d2a3d', '#6fd6e8'],
    ['CAFÉ NOCTURNO', 'abierto cuando nadie más', '#33200f', '#ffb45e'], ['RADIO FARO', '98.5 · toda la noche', '#1f1740', '#b79bff'],
    ['TEATRO DEL PUERTO', 'función a las nueve', '#3a1118', '#ff8a6a'], ['ALBA AÉREA', 'vuela sin prisa', '#122b45', '#9fd0ff'],
    ['PAN DE MEDIANOCHE', 'recién horneado', '#33240f', '#ffd27a'], ['CINE GALERÍA', 'dos por una los martes', '#0f2f2b', '#74e0b8'],
  ];
  ads.forEach(([name, line, back, ink], i) => {
    const x = (i % 2) * 512, y = Math.floor(i / 2) * 256, grad = g.createLinearGradient(x, y, x + 512, y + 256);
    grad.addColorStop(0, back); grad.addColorStop(1, '#0c0a18');
    g.fillStyle = grad; g.fillRect(x, y, 512, 256);
    g.save(); g.beginPath(); g.rect(x, y, 512, 256); g.clip();
    // Un disco o unas ondas detrás del nombre, según toque.
    g.globalAlpha = 0.35; g.fillStyle = g.strokeStyle = ink; g.lineWidth = 7;
    if (i % 2 === 0) { g.beginPath(); g.arc(x + 420, y + 70, 78, 0, 7); g.fill(); }
    else for (let k = 0; k < 4; k++) { g.beginPath(); for (let u = 0; u <= 512; u += 16) g.lineTo(x + u, y + 178 + k * 20 + Math.sin(u * 0.03 + k) * 9); g.stroke(); }
    g.restore();
    neon(g, name, x + 256, y + 112, 62, ink, 450);
    g.fillStyle = '#d9d2ea'; g.font = '400 28px "Trebuchet MS", sans-serif'; g.fillText(line, x + 256, y + 182, 440);
    g.strokeStyle = ink; g.lineWidth = 5; g.strokeRect(x + 9, y + 9, 494, 238);
  });
});

const neons = () => sheet(1024, 512, (g) => {
  const words: [string, string][] = [['HOTEL', '#ff6f91'], ['CINE', '#ffb74a'], ['CAFÉ', '#74e0c8'], ['TACOS', '#ff8a4a'], ['RADIO', '#a58bff'], ['LIBROS', '#7cc4ff'], ['JUEGOS', '#f27dff'], ['FLORES', '#8ee67a']];
  words.forEach(([word, ink], i) => {
    const x = i * 128;
    g.fillStyle = '#14101f'; g.fillRect(x, 0, 128, 512);
    g.strokeStyle = ink; g.lineWidth = 6; g.strokeRect(x + 10, 10, 108, 492);
    const step = 460 / word.length;
    [...word].forEach((c, k) => neon(g, c, x + 64, 26 + step * (k + 0.5), Math.min(78, step * 0.88), ink, 90));
  });
});
