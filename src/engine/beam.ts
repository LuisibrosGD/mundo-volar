import * as THREE from 'three';
import { aim, BEAM, beamOf, sweep, type Shot } from '../core/beam';
import type { Glass } from '../core/glass';
import type { HeroData } from '../core/heroes';
import type { Physics } from '../core/physics';
import { add, approach, clamp, type Vec } from '../core/vec';
import type { Box } from '../core/world';
import { KIND, type Look } from '../heroes/looks';
import type { City } from '../world/city';
import type { Sea } from '../world/sea';
import type { Trees } from '../world/trees';
import type { Audio } from './audio';
import type { Effects } from './effects';
import type { Shards } from './shards';

interface Parts {
  physics: Physics; glass: Glass; city: City; trees: Trees; sea: Sea; effects: Effects; shards: Shards; audio: Audio; blocks: readonly Box[];
}
const MARKS = 500, MARK_LIFE = 7, LONG = 72;
/** Suma luz donde el alfa es 0 y tapa donde es 1: así un mismo rayo lleva fuego y roca. */
const MIX = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
const NOISE = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }`;

/** El rayo: lo que se ve, lo que rompe y la marca caliente que deja. */
export class Beam {
  readonly group = new THREE.Group();
  /** Qué tan formado está, de 0 a 1. */
  level = 0;
  private left = 0;
  private last: Shot | null = null;
  private time = 0;
  private steam = 0;
  private ring = 0;
  private crackle = 0;
  private warm = 2;
  private next = 0;
  private readonly u = {
    uFrom: { value: new THREE.Vector3() }, uTo: { value: new THREE.Vector3() }, uWide: { value: 1 }, uTime: { value: 0 }, uLevel: { value: 0 },
    uKind: { value: 0 }, uOpen: { value: 0 }, uHot: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3() },
  };
  private readonly ray: THREE.Mesh;
  private readonly tipFlash: THREE.Mesh;
  private readonly handFlash: THREE.Mesh;
  private readonly marks: THREE.Mesh;
  private readonly markGeo = new THREE.InstancedBufferGeometry();

  constructor(private readonly p: Parts) {
    const strip = new THREE.PlaneGeometry(2, 1, 1, LONG).translate(0, 0.5, 0);
    this.ray = new THREE.Mesh(strip, new THREE.ShaderMaterial({
      ...MIX, uniforms: this.u, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        uniform vec3 uFrom, uTo; uniform float uWide; varying float vX, vD, vK, vNear;
        void main() {
          // Más puntos cerca del héroe, que es donde se nota la forma.
          float k = position.y * position.y; vec3 axis = uTo - uFrom, p = uFrom + axis * k;
          vX = position.x; vK = k; vD = length(axis) * k;
          vec3 to = cameraPosition - p; vNear = length(to);
          p += normalize(cross(axis, to) + 1e-5) * position.x * uWide * mix(0.3, 1.0, smoothstep(0.0, 7.0, vD));
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uLevel, uKind, uOpen; uniform vec3 uHot, uMid; varying float vX, vD, vK, vNear;
        ${NOISE}
        void main() {
          float x = abs(vX), dark = 0.0; vec3 c = vec3(0.0);
          float run = uTime * 46.0;
          if (uKind < 0.5) {
            // Fuego solar: núcleo claro y lenguas que corren hacia adelante.
            float tongue = 0.24 + 0.62 * noise(vec2(vD * 0.55 - run, vX * 2.5)) * (0.5 + 0.5 * noise(vec2(vD * 1.9 - run * 1.6, vX * 5.0)));
            float core = smoothstep(0.2, 0.05, x);
            c = uMid * smoothstep(tongue, tongue * 0.3, x) * 1.1 + uHot * smoothstep(tongue * 0.6, 0.0, x) * 0.45 + (uHot * 0.45 + 0.4) * core;
          } else if (uKind < 1.5) {
            // Energía fría: un hilo fino con dos hebras que le dan vueltas.
            float turn = vD * 0.9 - uTime * 24.0, a = sin(turn) * 0.62, b = sin(turn + 3.1416) * 0.62;
            c = uHot * smoothstep(0.09, 0.03, abs(vX - a)) * (0.3 + 0.35 * cos(turn)) + uHot * smoothstep(0.09, 0.03, abs(vX - b)) * (0.3 - 0.35 * cos(turn));
            c = max(c, 0.0) + (uHot * 0.4 + 0.35) * smoothstep(0.1, 0.03, x) + uMid * exp(-x * 4.0) * (0.6 + 0.4 * noise(vec2(vD * 0.7 - run, 0.0)));
          } else {
            // Magma: roca oscura con grietas encendidas y el centro al rojo.
            vec2 q = vec2(vD * 0.42 - run * 0.55, vX * 2.6 + 20.0);
            float edge = 0.5 + 0.34 * noise(vec2(vD * 1.1 - run * 0.55, step(0.0, vX) * 9.0)), body = smoothstep(edge, edge - 0.05, x);
            float lump = noise(q * 1.7) * 0.65 + noise(q * 4.1) * 0.35, crack = smoothstep(0.075, 0.0, abs(lump - 0.5)), heart = smoothstep(0.26, 0.02, x + (lump - 0.5) * 0.35);
            dark = body * (1.0 - heart) * 0.95;
            c = body * (uHot * (heart * 0.5 + crack * 0.42) + uMid * 0.16 * (1.0 - heart) * lump) + uMid * exp(-max(x - edge, 0.0) * 8.0) * (1.0 - body) * 0.6;
          }
          // Pegado a la cámara deslumbraría; al final, si no tocó nada, se deshace.
          float fade = uLevel * smoothstep(1.0, 0.86, x) * mix(1.0, smoothstep(1.0, 0.45, vK), uOpen) * mix(0.35, 1.0, smoothstep(2.0, 11.0, vNear)) * smoothstep(0.0, 0.25, vD);
          gl_FragColor = vec4(c, dark) * fade;
        }`,
    }));
    const flash = (order: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
        ...MIX, uniforms: this.u, depthTest: order > 5,
        vertexShader: `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform float uTime, uLevel; uniform vec3 uHot, uMid; varying vec2 vP;
          ${NOISE}
          void main() {
            float r = length(vP), a = atan(vP.y, vP.x), spike = 0.35 + 0.65 * noise(vec2(cos(a) * 4.0 + uTime * 21.0, sin(a) * 4.0 - uTime * 17.0));
            vec3 c = uMid * smoothstep(spike, 0.0, r) + uHot * 0.5 * smoothstep(spike * 0.5, 0.0, r) + 0.3 * smoothstep(0.16, 0.0, r);
            gl_FragColor = vec4(c * uLevel * smoothstep(1.0, 0.7, r), 0.0);
          }`,
      }));
      m.renderOrder = order;
      return m;
    };
    this.tipFlash = flash(6);
    this.handFlash = flash(6.5);
    this.ray.renderOrder = 5.5;

    const quad = new THREE.PlaneGeometry(2, 2);
    this.markGeo.index = quad.index;
    this.markGeo.setAttribute('position', quad.getAttribute('position'));
    this.markGeo.instanceCount = MARKS;
    for (const name of ['aAt', 'aFace'] as const) {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(MARKS * 4), 4).setUsage(THREE.DynamicDrawUsage);
      if (name === 'aAt') for (let i = 0; i < MARKS; i++) a.setW(i, -100);
      this.markGeo.setAttribute(name, a);
    }
    // aAt: lugar y nacimiento · aFace: hacia dónde mira y tamaño
    this.marks = new THREE.Mesh(this.markGeo, new THREE.ShaderMaterial({
      ...MIX, uniforms: this.u, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      vertexShader: /* glsl */ `
        uniform float uTime; attribute vec4 aAt, aFace; varying vec2 vP; varying float vAge, vSeed;
        void main() {
          vAge = uTime - aAt.w; vP = position.xy; vSeed = fract(aAt.x * 0.37 + aAt.y * 0.71 + aAt.z * 0.53);
          if (vAge > ${MARK_LIFE.toFixed(1)}) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          vec3 n = aFace.xyz, u = normalize(cross(n, abs(n.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0))), v = cross(n, u);
          gl_Position = projectionMatrix * viewMatrix * vec4(aAt.xyz + n * 0.07 + (u * position.x + v * position.y) * aFace.w, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uHot, uMid; varying vec2 vP; varying float vAge, vSeed;
        ${NOISE}
        void main() {
          float a = atan(vP.y, vP.x), r = length(vP) / (0.7 + 0.3 * noise(vec2(a * 2.2, vSeed * 50.0)));
          if (r > 1.0) discard;
          float gone = smoothstep(${MARK_LIFE.toFixed(1)}, ${(MARK_LIFE - 2).toFixed(1)}, vAge), hot = exp(-vAge * 1.5);
          gl_FragColor = vec4(uMid * exp(-r * 3.0) * hot * 0.5 + uHot * smoothstep(0.75, 0.0, r) * hot * hot * 0.13, smoothstep(1.0, 0.25, r) * 0.34) * gone;
        }`,
    }));
    this.marks.renderOrder = 0.6;
    for (const m of [this.ray, this.tipFlash, this.handFlash, this.marks]) { m.frustumCulled = false; this.group.add(m); }
  }

  wear(look: Look, hero: HeroData): void {
    this.u.uHot.value.set(...look.hot);
    this.u.uMid.value.set(...look.mid);
    this.u.uKind.value = KIND[hero.wave];
  }

  /** `eye` y `look`: desde dónde y hacia dónde ve la cámara. */
  step(holding: boolean, pos: Vec, eye: Vec, look: Vec, hero: HeroData, dt: number, rate = 1): void {
    this.left = holding ? BEAM.least : Math.max(0, this.left - dt);
    if (holding && this.level === 0) this.p.audio.beamOn(hero.wave);
    this.level = approach(this.level, this.left > 0 ? 1 : 0, dt / BEAM.form);
    if (this.level < 0.5) { this.last = null; return; }

    const b = beamOf(hero), { physics, glass, city, trees, sea, effects, shards, audio, blocks } = this.p;
    const shot = aim(pos, eye, look, b.reach, blocks);
    physics.blow(pos, shot.to, shot.dir, b.width, b.push, dt * rate);
    trees.blow(pos, shot.to, shot.dir, 3 + b.width);
    this.crackle -= dt;
    if (shot.hit === 'solid') {
      let broken = 0;
      for (const at of sweep(this.last, shot, 0.7)) {
        this.mark(at, shot.n, 0.75 + b.width * 0.55);
        const panes = glass.shatter(at, 0, b.glass, b.glass);
        if (panes.length) { shards.burst(panes, 0.5); broken += panes.length; }
      }
      if (broken) {
        city.glassChanged();
        // Barriendo una fachada se rompen decenas por segundo: un sonido por cada una saturaría.
        if (this.crackle <= 0) { audio.glass(clamp(0.25 + broken * 0.05, 0, 0.6)); this.crackle = 0.13; }
      }
      effects.burn(shot.to, shot.n, false);
    } else if (shot.hit === 'sea') {
      this.steam -= dt;
      this.ring -= dt;
      if (this.steam <= 0) { effects.burn(shot.to, shot.n, true); this.steam = 0.02; }
      if (this.ring <= 0) { sea.ripple(shot.to.x, shot.to.z, 9 + b.width * 5, 0.05); this.ring = 0.35; }
    }
    this.last = shot;
  }

  /** Una marca por cada medio paso, no una por cuadro: quieto quemaría siempre el mismo lugar. */
  private mark(at: Vec, n: Vec, size: number): void {
    const pos = this.markGeo.getAttribute('aAt') as THREE.BufferAttribute, face = this.markGeo.getAttribute('aFace') as THREE.BufferAttribute;
    const old = (this.next + MARKS - 1) % MARKS;
    if (this.time - pos.getW(old) < 1 && Math.hypot(pos.getX(old) - at.x, pos.getY(old) - at.y, pos.getZ(old) - at.z) < size * 0.45) {
      pos.setW(old, this.time);
      pos.needsUpdate = true;
      return;
    }
    pos.setXYZW(this.next, at.x, at.y, at.z, this.time);
    face.setXYZW(this.next, n.x, n.y, n.z, size);
    pos.needsUpdate = face.needsUpdate = true;
    this.next = (this.next + 1) % MARKS;
  }

  draw(pos: Vec, hand: THREE.Vector3, look: Vec, hero: HeroData, camera: THREE.Camera, dt: number): void {
    this.time += dt;
    this.u.uTime.value = this.time;
    const on = this.level > 0.01;
    // Los primeros cuadros se dibuja sin brillo, para que ya esté lista.
    for (const m of [this.ray, this.tipFlash, this.handFlash]) m.visible = on || this.warm > 0;
    if (this.warm > 0) this.warm--;
    this.u.uLevel.value = this.level;
    if (!on) return;
    const b = beamOf(hero), shot = aim(pos, camera.position, look, b.reach, this.p.blocks), wide = b.width * (0.65 + 0.35 * this.level);
    this.u.uFrom.value.copy(hand);
    // Al formarse sale disparado hacia adelante.
    this.u.uTo.value.set(shot.to.x, shot.to.y, shot.to.z).lerp(hand, 1 - Math.min(1, this.level * 1.6));
    this.u.uWide.value = wide;
    this.u.uOpen.value = shot.hit ? 0 : 1;
    this.tipFlash.visible = shot.hit !== null && this.level > 0.6;
    const at = add(shot.to, shot.n, 0.3);
    this.tipFlash.position.set(at.x, at.y, at.z);
    const far = this.tipFlash.position.distanceTo(camera.position);
    // De cerca llenaría la pantalla.
    this.tipFlash.scale.setScalar(wide * 2.1 * Math.min(1, 0.3 + far / 28) + far * 0.012);
    this.handFlash.position.copy(hand);
    this.handFlash.scale.setScalar(0.3 + wide * 0.1);
    for (const m of [this.tipFlash, this.handFlash]) m.quaternion.copy(camera.quaternion);
  }

  get touching(): boolean { return this.last?.hit != null; }
  cancel(): void { this.left = 0; }
  clear(): void {
    const a = this.markGeo.getAttribute('aAt') as THREE.BufferAttribute;
    for (let i = 0; i < MARKS; i++) a.setW(i, -100);
    a.needsUpdate = true;
  }
}
