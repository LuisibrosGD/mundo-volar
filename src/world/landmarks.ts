import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BRIDGE, LAND_TOP, LIGHTHOUSE, PLAZA } from '../core/blocks';
import { box, glowPoints, part, type RGB } from './props';

/** El puente colgante, la fuente y el faro: lo redondo y lo delgado que las cajas sólidas no dibujan. */
export class Landmarks {
  readonly group = new THREE.Group();
  private readonly time = { value: 0 };
  private readonly beam: THREE.Group;

  constructor() {
    const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.1 });
    const mesh = new THREE.Mesh(mergeGeometries([...bridge(), ...fountain(), ...lighthouse()]), solid);
    mesh.castShadow = mesh.receiveShadow = true;
    this.beam = lightBeam();
    this.group.add(mesh, bridgeLights(), water(this.time), spray(this.time), this.beam);
  }
  update(time: number): void {
    this.time.value = time;
    this.beam.rotation.y = time * 0.45;
  }
}

/** Altura del cable: cuelga entre las torres y baja recto hasta cada orilla. */
function cableY(x: number): number {
  const [a, b] = BRIDGE.towers, low = BRIDGE.deck + 5, high = BRIDGE.top - 1;
  if (x >= a && x <= b) { const t = (x - a) / (b - a) * 2 - 1; return low + (high - low) * t * t; }
  const t = x < a ? (x - BRIDGE.x0) / (a - BRIDGE.x0) : (BRIDGE.x1 - x) / (BRIDGE.x1 - b);
  return BRIDGE.deck + 1 + (high - BRIDGE.deck - 1) * (t * 0.72 + t * t * 0.28);
}

function bridge(): THREE.BufferGeometry[] {
  const red: RGB = [0.27, 0.075, 0.095], steel: RGB = [0.24, 0.17, 0.22], out: THREE.BufferGeometry[] = [];
  const { x0, x1, deck } = BRIDGE;
  for (const z of [-10.6, 10.6]) {
    const path = new THREE.CatmullRomCurve3(Array.from({ length: 90 }, (_, i) => { const x = x0 + ((x1 - x0) * i) / 89; return new THREE.Vector3(x, cableY(x), z); }));
    out.push(part(new THREE.TubeGeometry(path, 180, 0.3, 6), 0, 0, 0, red));
    for (let x = x0 + 5; x < x1 - 2; x += 5) { const h = cableY(x) - deck; out.push(box(0.1, h, 0.1, x, deck + h / 2, z, steel)); }
    out.push(box(x1 - x0, 0.12, 0.12, (x0 + x1) / 2, deck + 1.1, z, red), box(x1 - x0, 0.08, 0.08, (x0 + x1) / 2, deck + 0.6, z, red));
    // Armadura bajo el tablero
    out.push(box(x1 - x0 - 8, 0.4, 0.4, (x0 + x1) / 2, deck - 5, z * 0.9, red));
    for (let x = x0 + 6, k = 0; x < x1 - 8; x += 5, k++) out.push(part(new THREE.BoxGeometry(0.22, 5.9, 0.22).rotateZ(k % 2 ? 1.03 : -1.03), x + 2.5, deck - 3.5, z * 0.9, red));
  }
  return out;
}

function bridgeLights(): THREE.Points {
  const pos: number[] = [];
  for (const z of [-10.6, 10.6]) {
    for (let x = BRIDGE.x0 + 5; x < BRIDGE.x1; x += 10) pos.push(x, cableY(x) + 0.5, z);
    for (let x = BRIDGE.x0 + 10; x < BRIDGE.x1; x += 15) pos.push(x, BRIDGE.deck + 1.3, z);
  }
  const n = pos.length / 3;
  return glowPoints(pos, Array.from({ length: n }, () => [0.95, 0.62, 0.4]).flat());
}

const ring8 = (r: number) => r / Math.cos(Math.PI / 8);
const drum = (r0: number, r1: number, h: number, x: number, y: number, z: number, c: RGB, n = 8) => part(new THREE.CylinderGeometry(ring8(r0), ring8(r1), h, n).rotateY(Math.PI / 8), x, y, z, c);

function fountain(): THREE.BufferGeometry[] {
  const { x, z } = PLAZA, y = LAND_TOP, stone: RGB = [0.24, 0.21, 0.29], pale: RGB = [0.36, 0.32, 0.4], out: THREE.BufferGeometry[] = [];
  // Brocal: ocho tramos, para que quede hueco.
  for (let i = 0; i < 8; i++) out.push(part(new THREE.BoxGeometry(6.05, 0.95, 0.75).translate(0, 0, 6.75).rotateY((i * Math.PI) / 4), x, y + 0.47, z, i % 2 ? stone : pale));
  out.push(drum(6.5, 6.5, 0.3, x, y + 0.15, z, [0.05, 0.07, 0.12]));
  out.push(drum(0.55, 1, 3.3, x, y + 1.65, z, pale), drum(2.5, 0.7, 0.55, x, y + 2.7, z, stone), drum(0.35, 0.5, 1.5, x, y + 3.6, z, pale), drum(1.25, 0.35, 0.4, x, y + 4.35, z, stone));
  return out;
}

/** Agua de la pila, encendida desde abajo. */
function water(time: { value: number }): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(6.6, 40).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { uTime: time },
    vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float uTime; varying vec2 vP;
      void main() {
        float r = length(vP), k = 0.5 + 0.5 * sin(r * 7.0 - uTime * 5.0) * sin(vP.x * 3.1 + uTime * 1.7) * sin(vP.y * 2.7 - uTime * 1.3);
        gl_FragColor = vec4(mix(vec3(0.03, 0.12, 0.19), vec3(0.16, 0.42, 0.52), k * k) * (1.25 - r * 0.11), 1.0);
      }`,
  }));
  mesh.position.set(PLAZA.x, LAND_TOP + 0.72, PLAZA.z);
  return mesh;
}

/** Chorros: cada gota repite su propio salto. */
function spray(time: { value: number }): THREE.Points {
  const N = 620, a = new Float32Array(N * 4), pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const top = i < 260;
    a.set([top ? Math.random() * 6.283 : (Math.floor(Math.random() * 8) / 8) * 6.283 + 0.39 + (Math.random() - 0.5) * 0.06, Math.random(), top ? 0.7 + Math.random() * 0.5 : 1.75 + Math.random() * 0.25, top ? 0 : 1], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aDrop', new THREE.BufferAttribute(a, 4));
  const points = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { uTime: time }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uTime; attribute vec4 aDrop; varying float vA;
      void main() {
        // De arriba caen al plato; de la orilla suben en arco hacia el centro.
        float life = aDrop.w > 0.5 ? 1.05 : 1.25, t = fract(uTime / life + aDrop.y) * life;
        float r = aDrop.w > 0.5 ? 5.9 - t * 3.1 * aDrop.z / 1.8 : 0.1 + t * aDrop.z * 1.7;
        float y = aDrop.w > 0.5 ? 0.8 + t * 5.4 * aDrop.z / 1.9 - 4.9 * t * t : 4.6 + t * 4.2 * aDrop.z - 4.9 * t * t;
        vec4 mv = viewMatrix * vec4(${PLAZA.x.toFixed(1)} + cos(aDrop.x) * r, ${LAND_TOP.toFixed(1)} + max(y, 0.7), ${PLAZA.z.toFixed(1)} + sin(aDrop.x) * r, 1.0);
        vA = (1.0 - t / life * 0.6) * smoothstep(260.0, 60.0, -mv.z) * step(0.71, y);
        gl_PointSize = clamp(110.0 / -mv.z, 1.0, 9.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: 'varying float vA; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(0.42, 0.66, 0.78) * max(0.0, 1.0 - d) * vA * 0.7, 1.0); }',
  }));
  points.frustumCulled = false;
  points.renderOrder = 2;
  return points;
}

function lighthouse(): THREE.BufferGeometry[] {
  const { x, z } = LIGHTHOUSE, y = LAND_TOP, white: RGB = [0.5, 0.47, 0.55], red: RGB = [0.36, 0.08, 0.1], dark: RGB = [0.09, 0.085, 0.12], out: THREE.BufferGeometry[] = [];
  out.push(drum(10, 10.4, 4, x, y + 2, z, [0.2, 0.18, 0.24]), drum(10.3, 10.3, 0.4, x, y + 3.85, z, [0.3, 0.27, 0.34]));
  for (let i = 0; i < 6; i++) { const h = 38 / 6, r = 4.7 - i * 0.22; out.push(drum(r - 0.22, r, h, x, y + 4 + h * (i + 0.5), z, i % 2 ? red : white)); }
  for (const [k, a] of [[12, 0], [22, 0], [32, 0]]) out.push(box(1, 1.7, 0.3, x, y + k, z + 4.5 - (k / 38) * 1.1 + a, [2, 1.15, 0.5]));
  out.push(box(1.8, 3, 0.3, x - 10.2, y + 1.5, z, dark), drum(6.5, 6.2, 1.2, x, y + 42.6, z, dark));
  for (const h of [44, 44.6]) out.push(part(new THREE.TorusGeometry(6.5, 0.07, 4, 32).rotateX(Math.PI / 2), x, y + h, z, white));
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; out.push(box(0.09, 1.4, 0.09, x + Math.cos(a) * 6.5, y + 43.9, z + Math.sin(a) * 6.5, white)); }
  out.push(drum(1.5, 1.5, 3.2, x, y + 45.6, z, [5, 3.9, 2.5]), drum(3.1, 3.1, 0.5, x, y + 43.5, z, red), drum(3.3, 3.3, 0.4, x, y + 47.6, z, dark), drum(0.15, 3.3, 2.4, x, y + 49, z, red));
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * 6.283; out.push(box(0.16, 4, 0.16, x + Math.cos(a) * 3.1, y + 45.6, z + Math.sin(a) * 3.1, dark)); }
  return out;
}

/** Dos haces opuestos que giran despacio y se pierden en el aire. */
function lightBeam(): THREE.Group {
  const group = new THREE.Group(), LONG = 420;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying float vL; varying vec3 vN, vV; void main() { vL = uv.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: /* glsl */ `
      varying float vL; varying vec3 vN, vV;
      void main() {
        // En la orilla vL puede salir apenas negativo, y su potencia pintaría puntos negros.
        float k = pow(abs(dot(vN, vV)), 2.6);
        gl_FragColor = vec4(vec3(1.0, 0.84, 0.6) * k * pow(max(vL, 0.0), 2.6) * 0.12, 1.0);
      }`,
  });
  for (const s of [-1, 1]) group.add(new THREE.Mesh(new THREE.CylinderGeometry(1.2, 17, LONG, 28, 1, true).translate(0, -LONG / 2, 0).rotateZ(s * (Math.PI / 2 - 0.03)), mat));
  for (const m of group.children) { m.frustumCulled = false; m.renderOrder = 3; }
  group.position.set(LIGHTHOUSE.x, LAND_TOP + 45.6, LIGHTHOUSE.z);
  return group;
}
