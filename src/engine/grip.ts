import * as THREE from 'three';
import { aim } from '../core/beam';
import { choose, GRIP, gripOf, slotOf, throwAt } from '../core/grip';
import type { HeroData } from '../core/heroes';
import type { Item, Physics } from '../core/physics';
import { HALF_SIZE } from '../core/props';
import { add, approach, length, lerp, lookDir, type Vec } from '../core/vec';
import type { Box } from '../core/world';
import { KIND, type Look } from '../heroes/looks';
import type { Audio } from './audio';
import type { Effects } from './effects';

const MAX = 8;
const GLOW = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const;

/** Telequinesis: levanta cosas, las lleva flotando y las lanza. */
export class Grip {
  readonly group = new THREE.Group();
  held: Item[] = [];
  /** Qué tanto se nota, de 0 a 1. */
  level = 0;
  private was = false;
  private time = 0;
  private warm = 2;
  private readonly u = { uTime: { value: 0 }, uLevel: { value: 0 }, uKind: { value: 0 }, uFrom: { value: new THREE.Vector3() }, uHot: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3() } };
  private readonly at = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
  private readonly meshes: THREE.Mesh<THREE.InstancedBufferGeometry>[];

  constructor(private readonly p: { physics: Physics; effects: Effects; audio: Audio; blocks: readonly Box[] }) {
    const make = (plane: THREE.PlaneGeometry, vertexShader: string, fragmentShader: string) => {
      const g = new THREE.InstancedBufferGeometry();
      g.index = plane.index;
      g.setAttribute('position', plane.getAttribute('position'));
      g.setAttribute('aAt', this.at);
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...GLOW, uniforms: this.u, side: THREE.DoubleSide, vertexShader, fragmentShader }));
      m.frustumCulled = false;
      m.renderOrder = 5;
      this.group.add(m);
      return m;
    };
    // aAt: lugar y tamaño. Un halo hueco alrededor de cada cosa, para no taparla, y un hilo hasta la mano.
    const halo = make(new THREE.PlaneGeometry(2, 2), /* glsl */ `
      attribute vec4 aAt; varying vec2 vP; varying float vSeed;
      void main() { vP = position.xy; vSeed = float(gl_InstanceID); vec4 mv = viewMatrix * vec4(aAt.xyz, 1.0); mv.xy += position.xy * aAt.w; gl_Position = projectionMatrix * mv; }`, /* glsl */ `
      uniform float uTime, uLevel, uKind; uniform vec3 uHot, uMid; varying vec2 vP; varying float vSeed;
      void main() {
        float r = length(vP), a = atan(vP.y, vP.x), t = uTime + vSeed * 1.7, ring;
        // Fuego que ondea, dos arcos fríos que giran, o brasas sueltas.
        if (uKind < 0.5) ring = smoothstep(0.2, 0.0, abs(r - 0.7 - 0.05 * sin(a * 5.0 + t * 7.0) - 0.04 * sin(a * 9.0 - t * 11.0))) * (0.6 + 0.4 * sin(a * 3.0 - t * 5.0));
        else if (uKind < 1.5) ring = smoothstep(0.05, 0.0, abs(r - 0.74)) * smoothstep(0.1, 0.9, sin(a * 2.0 + t * 4.0)) * 1.3 + smoothstep(0.04, 0.0, abs(r - 0.6)) * smoothstep(0.2, 1.0, sin(a * 3.0 - t * 5.0));
        else ring = smoothstep(0.12, 0.0, abs(r - 0.72)) * smoothstep(0.15, 0.35, fract(a * 1.432 + t * 0.35)) * (0.6 + 0.4 * sin(t * 9.0 + a * 4.0));
        gl_FragColor = vec4((uHot * ring * 0.28 + uMid * exp(-abs(r - 0.7) * 7.0) * 0.18) * smoothstep(1.0, 0.85, r) * uLevel, 1.0);
      }`);
    const strand = make(new THREE.PlaneGeometry(2, 1, 1, 24).translate(0, 0.5, 0), /* glsl */ `
      uniform vec3 uFrom; uniform float uTime; attribute vec4 aAt; varying vec2 vP;
      void main() {
        float k = position.y, s = float(gl_InstanceID); vec3 axis = aAt.xyz - uFrom, p = uFrom + axis * k;
        vec3 side = normalize(cross(axis, cameraPosition - p) + 1e-5), up = normalize(cross(side, axis) + 1e-5);
        float bow = sin(k * 3.1416) * 0.35;
        p += (side * sin(k * 9.0 - uTime * 8.0 + s * 2.0) + up * cos(k * 7.0 - uTime * 6.0 + s)) * bow * 0.6 + vec3(0.0, bow, 0.0);
        vP = position.xy;
        gl_Position = projectionMatrix * viewMatrix * vec4(p + side * position.x * (0.05 + 0.05 * k), 1.0);
      }`, /* glsl */ `
      uniform float uTime, uLevel; uniform vec3 uHot, uMid; varying vec2 vP;
      void main() {
        float pulse = 0.35 + 0.65 * smoothstep(0.4, 1.0, sin(vP.y * 14.0 - uTime * 16.0));
        gl_FragColor = vec4((uHot * 0.24 * pulse + uMid * 0.24) * smoothstep(1.0, 0.0, abs(vP.x)) * smoothstep(1.0, 0.8, vP.y) * uLevel, 1.0);
      }`);
    this.meshes = [halo, strand];
  }

  get busy(): boolean { return this.held.length > 0; }
  wear(look: Look, hero: HeroData): void {
    this.u.uHot.value.set(...look.hot);
    this.u.uMid.value.set(...look.mid);
    this.u.uKind.value = KIND[hero.wave];
  }

  /** `rate` es el paso del mundo. Devuelve cuántas cosas lanzó. */
  step(holding: boolean, pos: Vec, vel: Vec, eye: Vec, view: { yaw: number; pitch: number }, hero: HeroData, rate: number, dt: number): number {
    const { physics, effects, audio, blocks } = this.p, spec = gripOf(hero), look = lookDir(view.yaw, view.pitch);
    const fresh = holding && !this.was;
    this.was = holding;
    let thrown = 0;
    if (fresh && !this.busy) {
      // De izquierda a derecha, para que no se crucen al subir.
      const side = (i: Item) => (i.pos.x - pos.x) * Math.cos(view.yaw) - (i.pos.z - pos.z) * Math.sin(view.yaw);
      this.held = choose(physics.items, pos, eye, look, spec, blocks).sort((a, b) => side(b) - side(a));
      audio.grab(this.held.length, hero.wave);
      for (const i of this.held) effects.lift(i.pos);
    } else if (!holding && this.busy) {
      const target = aim(pos, eye, look, 220, blocks).to;
      for (const i of this.held) physics.hurl(i, throwAt(i.pos, target, spec.throw, vel));
      thrown = this.held.length;
      audio.hurl(hero.wave);
      this.held = [];
    }
    const n = this.held.length;
    this.held.forEach((i, k) => physics.carry(i, slotOf(k, n, pos, view.yaw), vel, rate));
    this.held = this.held.filter((i) => !i.gone && length(add(i.pos, pos, -1)) < Math.max(GRIP.lose, spec.reach + 12));
    this.level = approach(this.level, this.busy ? 1 : 0, dt / 0.2);
    return thrown;
  }

  /** `k`: en qué punto entre los dos últimos pasos de la física se dibuja. */
  draw(hand: THREE.Vector3, k: number, dt: number): void {
    this.time += dt;
    this.u.uTime.value = this.time;
    this.u.uLevel.value = this.level;
    this.u.uFrom.value.copy(hand);
    this.held.slice(0, MAX).forEach((i, n) => {
      const h = HALF_SIZE[i.prop.kind], a = i.lastPos, b = i.pos;
      this.at.setXYZW(n, lerp(a.x, b.x, k), lerp(a.y, b.y, k), lerp(a.z, b.z, k), Math.min(3.4, Math.max(h.x, h.y, h.z) * 1.35 + 0.5));
    });
    this.at.needsUpdate = this.busy;
    for (const m of this.meshes) {
      m.geometry.instanceCount = this.warm > 0 ? 1 : this.held.length;
      m.visible = this.busy || this.warm > 0;
    }
    if (this.warm > 0) this.warm--;
  }

  /** Las suelta sin lanzarlas. */
  drop(): void { this.held = []; this.was = true; }
}
