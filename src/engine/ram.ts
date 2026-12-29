import * as THREE from 'three';
import type { HeroData } from '../core/heroes';
import { norm, type Vec } from '../core/vec';
import { KIND, type Look } from '../heroes/looks';

/** El escudo de energía que lleva delante al embestir. */
export class RamShell {
  readonly mesh: THREE.Mesh;
  private level = 0;
  private time = 0;
  private warm = 2;
  private readonly u = { uTime: { value: 0 }, uLevel: { value: 0 }, uKind: { value: 0 }, uHot: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3() } };

  constructor() {
    // Una bala hueca: la punta adelante, abierta atrás para que se vea al héroe.
    const shape = Array.from({ length: 22 }, (_, i) => { const s = i / 21; return new THREE.Vector2(1.75 * Math.sqrt(s) + 0.001, 2.3 - s * 6.5); });
    this.mesh = new THREE.Mesh(new THREE.LatheGeometry(shape, 40), new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        varying vec2 vUv; varying vec3 vN, vTo;
        void main() { vUv = uv; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vTo = -p.xyz; gl_Position = projectionMatrix * p; }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uLevel, uKind; uniform vec3 uHot, uMid; varying vec2 vUv; varying vec3 vN, vTo;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float w = 16.0;
          return mix(mix(hash(vec2(mod(i.x, w), i.y)), hash(vec2(mod(i.x + 1.0, w), i.y)), f.x), mix(hash(vec2(mod(i.x, w), i.y + 1.0)), hash(vec2(mod(i.x + 1.0, w), i.y + 1.0)), f.x), f.y); }
        void main() {
          float edge = 1.0 - min(1.0, abs(dot(normalize(vN), normalize(vTo)))), s = vUv.y, n = noise(vec2(vUv.x * 16.0, s * 5.0 - uTime * 16.0)), v;
          if (uKind < 0.5) v = smoothstep(0.35, 0.85, n + (1.0 - s) * 0.25);
          else if (uKind < 1.5) v = smoothstep(0.86, 1.0, sin((vUv.x * 4.0 + s * 3.0 - uTime * 3.0) * 6.2832));
          else v = smoothstep(0.09, 0.0, abs(n - 0.5)) * 1.1;
          vec3 c = uHot * (v * 0.34 + edge * edge * 0.3) + uMid * edge * 0.35;
          gl_FragColor = vec4(c * smoothstep(1.0, 0.45, s) * smoothstep(0.0, 0.08, s) * smoothstep(2.0, 6.0, length(vTo)) * uLevel, 1.0);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }

  wear(look: Look, hero: HeroData): void {
    this.u.uHot.value.set(...look.hot);
    this.u.uMid.value.set(...look.mid);
    this.u.uKind.value = KIND[hero.wave];
  }

  draw(pos: Vec, vel: Vec, on: boolean, dt: number): void {
    this.time += dt;
    this.level += (+on - this.level) * (1 - Math.exp(-(on ? 30 : 14) * dt));
    this.mesh.visible = this.level > 0.02 || this.warm > 0;
    if (this.warm > 0) this.warm--;
    this.u.uTime.value = this.time;
    this.u.uLevel.value = this.level;
    const d = norm(vel);
    this.mesh.position.set(pos.x, pos.y, pos.z);
    if (on) this.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(d.x, d.y, d.z));
  }
}
