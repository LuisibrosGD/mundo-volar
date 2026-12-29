import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Tree } from '../core/props';
import { toSegment } from '../core/beam';
import { length, add, type Vec } from '../core/vec';
import { kickAt, type Wave } from '../core/wave';

type RGB = [number, number, number];
const paint = (g: THREE.BufferGeometry, c: RGB) => {
  const out = g.index ? g.toNonIndexed() : g, n = out.getAttribute('position').count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set(c, i * 3);
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeVertexNormals();
  return out;
};
const leaf = (r: number, x: number, y: number, z: number, k: number) => paint(new THREE.IcosahedronGeometry(r, 1).scale(1, 0.82, 1).translate(x, y, z), [0.12 * k, 0.15 * k, 0.2 * k]);
const BARK: RGB = [0.1, 0.07, 0.09];

const leafy = () => [
  paint(new THREE.CylinderGeometry(0.1, 0.19, 2.6, 6).translate(0, 1.3, 0), BARK),
  leaf(1.35, 0, 3.4, 0, 1), leaf(0.95, 0.85, 2.9, 0.3, 0.85), leaf(1.0, -0.7, 3.0, -0.5, 1.15), leaf(0.85, 0.1, 4.3, 0.1, 1.3),
];
const palm = () => {
  const fronds = Array.from({ length: 9 }, (_, i) => {
    // Tres tramos que caen cada vez más, con quilla para que la hoja no se vea plana.
    const pos: number[] = [], P = (k: number, side: number) => {
      const t = k / 3, wide = [0.12, 0.5, 0.42, 0][k] * side;
      return [0.1 + t * 2.7, 7.1 + t * 0.95 - t * t * (2.1 + (i % 3) * 0.35) - Math.abs(side) * 0.16, wide];
    };
    for (let k = 0; k < 3; k++) for (const s of [-1, 1]) pos.push(...P(k, 0), ...P(k + 1, 0), ...P(k + 1, s), ...P(k, 0), ...P(k + 1, s), ...P(k, s));
    const g = new THREE.BufferGeometry(), k = 0.85 + (i % 4) * 0.16;
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    return paint(g.rotateY((i / 9) * 6.283 + (i % 2) * 0.2), [0.11 * k, 0.17 * k, 0.19 * k]);
  });
  return [paint(new THREE.CylinderGeometry(0.13, 0.24, 7.2, 7, 1).translate(0, 3.6, 0), [0.15, 0.11, 0.13]), leaf(0.32, 0, 7.05, 0, 0.8), ...fronds];
};

/** Árboles plantados que se doblan con la onda y se quedan meciendo. */
export class Trees {
  readonly group = new THREE.Group();
  private readonly rows: Row[];
  constructor(trees: readonly Tree[]) {
    this.rows = [new Row(trees.filter((t) => !t.palm), leafy(), 4.5), new Row(trees.filter((t) => t.palm), palm(), 9)];
    for (const r of this.rows) this.group.add(r.mesh);
  }
  update(time: number): void { for (const r of this.rows) r.update(time); }
  /** `sign` negativo los dobla hacia el centro. */
  shake(w: Wave, from: number, to: number, sign = 1): void { for (const r of this.rows) r.shake(w, from, to, sign); }
  /** El rayo dobla los que quedan a menos de `near` metros. */
  blow(a: Vec, b: Vec, dir: Vec, near: number): void { for (const r of this.rows) r.blow(a, b, dir, near); }
}

class Row {
  readonly mesh: THREE.InstancedMesh;
  private readonly time = { value: 0 };
  private readonly hit: THREE.InstancedBufferAttribute;

  constructor(private readonly places: readonly Tree[], parts: THREE.BufferGeometry[], private readonly tall: number) {
    const geo = mergeGeometries(parts);
    this.hit = new THREE.InstancedBufferAttribute(new Float32Array(places.length * 4), 4);
    for (let i = 0; i < places.length; i++) this.hit.setXYZW(i, 0, 0, -100, 0);
    geo.setAttribute('aHit', this.hit);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true, side: THREE.DoubleSide });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uTime = this.time;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime; attribute vec4 aHit;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float age = uTime - aHit.z, up = position.y / ${tall.toFixed(1)};
          float sway = aHit.w * exp(-1.3 * age) * cos(age * 8.5) + sin(uTime * 1.3 + float(gl_InstanceID)) * 0.05;
          vec2 lean = length(aHit.xy) > 0.0 ? aHit.xy : vec2(0.7);
          // Cada árbol está girado: la dirección del golpe se pasa a la suya.
          transformed.xz += (vec3(lean.x, 0.0, lean.y) * mat3(instanceMatrix)).xz * sway * up * up;
          transformed.y -= abs(sway) * up * up * 0.35;`);
    };
    mat.customProgramCacheKey = () => `arboles-${tall}`;
    this.mesh = new THREE.InstancedMesh(geo, mat, places.length);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    const m = new THREE.Matrix4();
    places.forEach((p, i) => { const s = 0.9 + ((i * 37) % 10) * 0.045; this.mesh.setMatrixAt(i, m.makeRotationY(i * 2.4).scale(new THREE.Vector3(s, s, s)).setPosition(p.x, p.y, p.z)); });
    this.mesh.computeBoundingSphere();
  }
  update(time: number): void { this.time.value = time; }

  shake(w: Wave, from: number, to: number, sign: number): void {
    this.places.forEach((p, i) => {
      const away = add(p, w.pos, -1), d = length(away);
      if (d <= from || d > to) return;
      const flat = Math.hypot(away.x, away.z) || 1;
      this.hit.setXYZW(i, away.x / flat, away.z / flat, this.time.value, sign * Math.min(3, kickAt(w, d) * 0.085));
      this.hit.needsUpdate = true;
    });
  }
  blow(a: Vec, b: Vec, dir: Vec, near: number): void {
    const flat = Math.hypot(dir.x, dir.z) || 1, now = this.time.value;
    this.places.forEach((p, i) => {
      // Espera a que termine de mecerse un poco: empezar de nuevo en cada paso lo dejaría tieso.
      if (now - this.hit.getZ(i) < 0.4 || toSegment({ x: p.x, y: p.y + this.tall * 0.7, z: p.z }, a, b) > near) return;
      this.hit.setXYZW(i, dir.x / flat, dir.z / flat, now, 1.1);
      this.hit.needsUpdate = true;
    });
  }
}
