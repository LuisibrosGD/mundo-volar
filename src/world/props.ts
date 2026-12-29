import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Item, Turn } from '../core/physics';
import { LAND_TOP } from '../core/blocks';
import { HALF_SIZE, type PropKind } from '../core/props';
import type { Vec } from '../core/vec';

export type RGB = [number, number, number];
const REWIND = 0.75;

export function part(g: THREE.BufferGeometry, x: number, y: number, z: number, c: RGB): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  out.translate(x, y, z);
  const n = out.getAttribute('position').count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set(c, i * 3);
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}
export const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: RGB) => part(new THREE.BoxGeometry(w, h, d), x, y, z, c);

/** El blanco toma el color de cada objeto; lo demás ya viene oscuro o encendido. */
const PAINT: RGB = [1, 1, 1], DARK: RGB = [0.07, 0.07, 0.1], METAL: RGB = [0.5, 0.5, 0.55];
const SHAPES: Record<PropKind, () => THREE.BufferGeometry[]> = {
  car: () => [
    box(1.8, 0.5, 4.26, 0, -0.16, 0, PAINT), box(1.56, 0.5, 2.1, 0, 0.32, 0.2, DARK), box(1.46, 0.07, 1.7, 0, 0.6, 0.2, PAINT),
    ...[-0.62, 0.62].flatMap((x) => [box(0.34, 0.14, 0.05, x, -0.08, -2.13, [2.6, 2.3, 1.7]), box(0.36, 0.12, 0.05, x, -0.06, 2.13, [2.4, 0.12, 0.1])]),
    ...[-0.82, 0.82].flatMap((x) => [-1.35, 1.35].map((z) => part(new THREE.CylinderGeometry(0.33, 0.33, 0.24, 12).rotateZ(Math.PI / 2), x, -0.35, z, DARK))),
  ],
  post: () => [
    part(new THREE.CylinderGeometry(0.06, 0.09, 6.3, 7), 0, 0, 0, PAINT), box(0.56, 0.24, 0.56, 0, -3.08, 0, PAINT),
    box(0.08, 0.08, 1.25, 0, 3.1, -0.58, PAINT), box(0.24, 0.1, 0.5, 0, 3.04, -1.1, PAINT),
  ],
  bench: () => [
    box(1.9, 0.07, 0.5, 0, -0.02, -0.04, PAINT), box(1.9, 0.36, 0.06, 0, 0.25, 0.24, PAINT),
    ...[-0.75, 0.75].map((x) => box(0.08, 0.44, 0.5, x, -0.23, 0, METAL)),
  ],
  crate: () => [
    box(1.12, 1.12, 1.12, 0, 0, 0, [0.72, 0.72, 0.72]),
    ...[-0.54, 0.54].flatMap((a) => [box(1.2, 0.13, 1.2, 0, a, 0, PAINT), box(0.13, 1.2, 1.2, a, 0, 0, PAINT)]),
  ],
  boat: () => [
    box(2.1, 0.75, 4.2, 0, -0.15, 0.7, PAINT), part(new THREE.CylinderGeometry(0.01, 1.05, 1.5, 4, 1).rotateY(Math.PI / 4).rotateX(-Math.PI / 2).scale(1.4, 0.5, 1), 0, -0.15, -2.1, PAINT),
    box(1.8, 0.1, 3.6, 0, 0.2, 0.7, [0.5, 0.36, 0.26]), box(1.3, 0.75, 1.2, 0, 0.55, 0.9, [0.8, 0.8, 0.86]), box(1.2, 0.3, 1.24, 0, 0.62, 0.9, DARK),
  ],
};
const TINTS: Record<PropKind, string[]> = {
  car: ['#a03446', '#3f639c', '#c9c3d6', '#34324a', '#b98440', '#4c8574'],
  post: ['#5d5878'], bench: ['#8a6450'], crate: ['#a8794c'], boat: ['#cfc9da', '#a03446', '#3f639c'],
};

/** Dibuja los objetos sueltos y los regresa a su lugar como si el tiempo fuera al revés. */
export class PropsView {
  readonly group = new THREE.Group();
  private readonly spots: { item: Item; mesh: THREE.InstancedMesh; index: number; lamp: number }[] = [];
  private readonly lamps: THREE.Points;
  private readonly pools: THREE.InstancedMesh;
  private back: Map<Item, { pos: Vec; turn: Turn }> | null = null;
  private backAge = 0;
  private readonly m = new THREE.Matrix4();
  private readonly p = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly q2 = new THREE.Quaternion();
  private readonly s = new THREE.Vector3(1, 1, 1);

  constructor(private readonly items: readonly Item[]) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.15 });
    const glow: number[] = [];
    for (const kind of Object.keys(SHAPES) as PropKind[]) {
      const list = items.filter((i) => i.prop.kind === kind);
      const mesh = new THREE.InstancedMesh(mergeGeometries(SHAPES[kind]()), mat, list.length);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      list.forEach((item, index) => {
        const tints = TINTS[kind];
        mesh.setColorAt(index, new THREE.Color(tints[Math.floor(item.prop.tint * tints.length) % tints.length]));
        let lamp = -1;
        if (kind === 'post') {
          lamp = glow.length / 3;
          const { pos, yaw } = item.prop;
          glow.push(pos.x - Math.sin(yaw) * 1.1, pos.y + HALF_SIZE.post.y - 0.25, pos.z - Math.cos(yaw) * 1.1);
        }
        this.spots.push({ item, mesh, index, lamp });
        this.place({ item, mesh, index }, item.pos, item.turn);
      });
      this.group.add(mesh);
    }
    this.lamps = glowPoints(glow, glow.map((_, i) => [1.5, 0.8, 0.32][i % 3]));
    this.pools = lightPools(glow);
    this.group.add(this.lamps, this.pools);
  }

  private place(at: { item: Item; mesh: THREE.InstancedMesh; index: number }, pos: Vec, turn: Turn): void {
    this.s.setScalar(at.item.gone && !this.back ? 0 : 1);
    this.m.compose(this.p.set(pos.x, pos.y, pos.z), this.q.set(turn.x, turn.y, turn.z, turn.w), this.s);
    at.mesh.setMatrixAt(at.index, this.m);
    at.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Hay que llamarla antes de reiniciar la física. */
  rewind(): void {
    this.back = new Map(this.items.filter((i) => i.loose || i.gone).map((i) => [i, { pos: i.pos, turn: i.turn }]));
    this.backAge = 0;
  }

  private readonly moving = new Set<Item>();
  update(k: number, dt: number): void {
    const size = this.lamps.geometry.getAttribute('aOn') as THREE.BufferAttribute;
    const pool = this.pools.geometry.getAttribute('aOn') as THREE.BufferAttribute;
    if (this.back) this.backAge += dt;
    const t = Math.min(1, this.backAge / REWIND), ease = t * t * (3 - 2 * t);
    for (const spot of this.spots) {
      const { item, lamp } = spot;
      const from = this.back?.get(item);
      if (from) {
        const home = item.homeTurn, to = item.home;
        this.q2.set(from.turn.x, from.turn.y, from.turn.z, from.turn.w).slerp(this.q.set(home.x, home.y, home.z, home.w), ease);
        const lift = Math.sin(ease * Math.PI) * 3;
        this.place(spot, { x: from.pos.x + (to.x - from.pos.x) * ease, y: from.pos.y + (to.y - from.pos.y) * ease + lift, z: from.pos.z + (to.z - from.pos.z) * ease }, this.q2);
      } else {
        // Solo se vuelve a colocar lo que se mueve, y una vez más al detenerse.
        const moves = item.pos !== item.lastPos || item.gone;
        if (moves || this.moving.has(item)) {
          const a = item.lastPos, b = item.pos, u = item.lastTurn, v = item.turn;
          this.q2.set(u.x, u.y, u.z, u.w).slerp(this.q.set(v.x, v.y, v.z, v.w), k);
          this.place(spot, { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k }, this.q2);
        }
        if (moves) this.moving.add(item); else this.moving.delete(item);
      }
      if (lamp >= 0) {
        const want = item.loose || from ? 0 : 1, now = size.getX(lamp);
        if (want !== now) { size.setX(lamp, want); pool.setX(lamp, want); size.needsUpdate = pool.needsUpdate = true; }
      }
    }
    if (this.back && t >= 1) { for (const i of this.back.keys()) this.moving.add(i); this.back = null; }
  }
}

/** La luz de cada farol sobre el piso. Multiplica lo que hay abajo, así no tapa el dibujo de la calle. */
function lightPools(lamps: number[]): THREE.InstancedMesh {
  const n = lamps.length / 3, g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  g.setAttribute('aOn', new THREE.InstancedBufferAttribute(new Float32Array(n).fill(1), 1));
  const mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: /* glsl */ `
      attribute float aOn; varying vec2 vP; varying float vA;
      void main() { vP = position.xz * 2.0; vA = aOn; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP; varying float vA;
      void main() { float d = max(0.0, 1.0 - dot(vP, vP)); gl_FragColor = vec4(vec3(5.2, 2.7, 0.7) * d * d * vA, 1.0); }`,
  }), n);
  const m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) mesh.setMatrixAt(i, m.makeScale(22, 1, 22).setPosition(lamps[i * 3], LAND_TOP + 0.03, lamps[i * 3 + 2]));
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return mesh;
}

/** Puntos de luz con halo, para faroles y balizas. */
export function glowPoints(pos: number[], col: number[]): THREE.Points {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aOn', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3).fill(1), 1));
  const points = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
    vertexShader: /* glsl */ `
      attribute float aOn; varying vec3 vC; varying float vA;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float s = 1500.0 / -mv.z;
        vC = color; vA = min(1.0, s / 2.0) * exp(mv.z * 0.0004) * aOn;
        gl_PointSize = clamp(s, 2.0, 60.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vC; varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = max(0.0, 1.0 - d); a = a * a * a + smoothstep(0.16, 0.08, d) * 1.5;
        gl_FragColor = vec4(vC * a * vA, 1.0);
      }`,
  }));
  points.renderOrder = 2;
  points.frustumCulled = false;
  return points;
}
