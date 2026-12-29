import * as THREE from 'three';
import { FLIGHT, type Flight, type FlightEvent } from '../core/flight';
import { clamp, length, lerp, smooth, type Vec } from '../core/vec';
import { SEA } from '../core/world';
import type { Bump } from '../core/physics';
import type { WaveKind } from '../core/heroes';
import { KIND, type Look, type RGB } from '../heroes/looks';
import type { HeroFigure } from './hero';

const MAX = 4000, TRAIL = 48, LINES = 700;
const rnd = (a = -1, b = 1) => a + Math.random() * (b - a);

/** Todo lo que deja el héroe a su paso. Nada de esto afecta el vuelo. */
export class Effects {
  readonly group = new THREE.Group();
  private readonly dots: THREE.Points;
  private readonly dotUniforms = { uTime: { value: 0 }, uTall: { value: 900 } };
  private next = 0;
  private dirty = false;
  private readonly rings: { mesh: THREE.Mesh; born: number; life: number; from: number; to: number; power: number; vel: THREE.Vector3 }[] = [];
  private readonly lineUniforms = { uAt: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3() }, uAlpha: { value: 0 } };
  private readonly trails: { mesh: THREE.Mesh; points: THREE.Vector3[]; tip: 'legR' | 'legL' }[] = [];
  private readonly cone: THREE.Mesh;
  private readonly coneAlpha = { value: 0 };
  private time = 0;
  /** El reloj de lo que ya salió al mundo: chispas, polvo y anillos. Va más lento con el tiempo lento. */
  private clock = 0;
  /** Lo que se forma detrás del héroe mientras carga. */
  private readonly aura: THREE.Mesh;
  private readonly auraUniforms = { uLevel: { value: 0 }, uTime: { value: 0 }, uFloor: { value: 0 }, uKind: { value: 0 }, uHot: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3() } };
  private readonly trailHot = { value: new THREE.Vector3() };
  private readonly trailDeep = { value: new THREE.Vector3() };
  private look!: Look;
  private spray = 0;

  constructor() {
    const g = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['aVel', 3], ['aColor', 3], ['aInfo', 4]] as const) {
      g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(MAX * size), size).setUsage(THREE.DynamicDrawUsage));
    }
    // aInfo: nacimiento, duración, tamaño, peso
    (g.getAttribute('aInfo').array as Float32Array).fill(-100);
    this.dots = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.dotUniforms, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `
        uniform float uTime, uTall; attribute vec3 aVel, aColor; attribute vec4 aInfo; varying vec4 vC;
        void main() {
          float t = uTime - aInfo.x, k = t / aInfo.y;
          if (t < 0.0 || k > 1.0 || aInfo.y <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
          vec3 p = position + aVel * (1.0 - exp(-2.2 * t)) / 2.2 - vec3(0.0, 0.5 * aInfo.w * t * t, 0.0);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(aInfo.z * (0.6 + k * 1.8) * uTall / -mv.z, 1.0, 420.0);
          vC = vec4(aColor, (1.0 - k) * smoothstep(0.0, 0.08, k) * smoothstep(2.0, 11.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `varying vec4 vC; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.1, d) * vC.a * 0.36; if (a < 0.004) discard; gl_FragColor = vec4(vC.rgb, a); }`,
    }));
    this.dots.frustumCulled = false;
    this.dots.renderOrder = 5;
    this.group.add(this.dots);

    // Rayas de aire: una caja de líneas que se repite alrededor de la cámara.
    const base: number[] = [], end: number[] = [];
    for (let i = 0; i < LINES; i++) {
      const p = [Math.random(), Math.random(), Math.random()];
      base.push(...p, ...p);
      end.push(0, 1);
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(base, 3));
    lg.setAttribute('aEnd', new THREE.Float32BufferAttribute(end, 1));
    const lines = new THREE.LineSegments(lg, new THREE.ShaderMaterial({
      uniforms: this.lineUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        uniform vec3 uAt, uVel; attribute float aEnd; varying float vA;
        void main() {
          vec3 box = vec3(90.0);
          vec3 rel = (fract(position - uAt / box) - 0.5) * box;
          float edge = 1.0 - smoothstep(28.0, 45.0, length(rel));
          float near = smoothstep(3.0, 9.0, length(rel - normalize(uVel + 1e-4) * dot(rel, normalize(uVel + 1e-4))));
          vec3 p = uAt + rel - uVel * 0.035 * aEnd;
          vA = edge * near * (1.0 - aEnd);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `uniform float uAlpha; varying float vA; void main() { gl_FragColor = vec4(vec3(0.75, 0.72, 0.95) * vA * uAlpha, 1.0); }`,
    }));
    lines.frustumCulled = false;
    lines.renderOrder = 6;
    this.group.add(lines);

    for (const tip of ['legR', 'legL'] as const) {
      const tg = new THREE.BufferGeometry();
      tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL * 6), 3).setUsage(THREE.DynamicDrawUsage));
      const a: number[] = [], idx: number[] = [];
      for (let i = 0; i < TRAIL; i++) {
        a.push(1 - i / (TRAIL - 1), 1 - i / (TRAIL - 1));
        if (i < TRAIL - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
      }
      tg.setAttribute('aK', new THREE.Float32BufferAttribute(a, 1));
      tg.setIndex(idx);
      const mesh = new THREE.Mesh(tg, new THREE.ShaderMaterial({
        uniforms: { uAlpha: { value: 0 }, uHot: this.trailHot, uDeep: this.trailDeep }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        vertexShader: `attribute float aK; varying float vK; void main() { vec4 mv = viewMatrix * vec4(position, 1.0); vK = aK * smoothstep(1.5, 9.0, length(mv.xyz)); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform float uAlpha; uniform vec3 uHot, uDeep; varying float vK; void main() { gl_FragColor = vec4(mix(uDeep, uHot, vK) * vK * vK * uAlpha, 1.0); }`,
      }));
      mesh.frustumCulled = false;
      mesh.renderOrder = 4;
      this.group.add(mesh);
      this.trails.push({ mesh, points: [], tip });
    }

    // Cono de vapor que lo envuelve mientras va por encima de la barrera.
    this.cone = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 2.6, 4.2, 40, 1, true), new THREE.ShaderMaterial({
      uniforms: { uAlpha: this.coneAlpha }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; varying vec3 vN, vTo; void main() { vUv = uv; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vTo = -p.xyz; gl_Position = projectionMatrix * p; }`,
      // Solo se marca la orilla: relleno, taparía al héroe y lo que hay detrás.
      fragmentShader: `uniform float uAlpha; varying vec2 vUv; varying vec3 vN, vTo; void main() { float edge = 1.0 - min(1.0, abs(dot(normalize(vN), normalize(vTo)))); float a = smoothstep(0.0, 0.5, vUv.y) * smoothstep(1.0, 0.8, vUv.y); gl_FragColor = vec4(vec3(0.6, 0.58, 0.8) * a * uAlpha * (0.04 + 0.7 * edge * edge), 1.0); }`,
    }));
    this.cone.renderOrder = 4;
    this.group.add(this.cone);

    this.aura = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: this.auraUniforms, transparent: true, depthWrite: false,
      // El centro oscurece lo de atrás y la orilla suma luz: por eso la mezcla propia.
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `varying vec2 vP; varying float vY; void main() { vP = position.xy; vec4 w = modelMatrix * vec4(position, 1.0); vY = w.y; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        uniform float uLevel, uTime, uFloor, uKind; uniform vec3 uHot, uMid; varying vec2 vP; varying float vY;
        float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
        void main() {
          float r = length(vP), a = atan(vP.y, vP.x), dark = 0.0;
          vec3 c = vec3(0.0);
          if (uKind < 0.5) {
            // Eclipse: sol negro con corona.
            float ray = 0.6 + 0.4 * sin(a * 7.0 + uTime * 1.7) * sin(a * 11.0 - uTime * 2.3) + 0.18 * sin(a * 23.0 + uTime * 5.0);
            dark = smoothstep(0.47, 0.45, r);
            float corona = exp(-max(r - 0.46, 0.0) * mix(13.0, 5.5, uLevel) / max(ray, 0.2)) * (1.0 - dark) * smoothstep(1.0, 0.75, r);
            c = vec3(1.25, 0.34, 0.1) * corona + vec3(1.7, 0.95, 0.45) * smoothstep(0.035, 0.0, abs(r - 0.465));
          } else if (uKind < 1.5) {
            // Espectro: remolino que se traga la luz.
            float s = sin(a * 3.0 + 7.0 * log(r + 0.04) + uTime * 9.0), t = sin(a * 5.0 + 11.0 * log(r + 0.04) + uTime * 13.0);
            float arms = smoothstep(0.1, 1.0, s) * 0.8 + smoothstep(0.55, 1.0, t) * 0.5;
            dark = smoothstep(0.62, 0.05, r) * 0.95;
            c = (uMid * arms * 1.3 + uHot * pow(max(arms - 0.55, 0.0), 2.0) * 0.8) * smoothstep(1.0, 0.45, r) * smoothstep(0.08, 0.3, r);
            c += uHot * 0.5 * smoothstep(0.02, 0.0, abs(r - 0.17 - 0.01 * sin(a * 9.0 + uTime * 6.0)));
          } else {
            // Obsidiana: púas de roca con el filo encendido.
            for (int k = 0; k < 2; k++) {
              float n = k == 0 ? 11.0 : 17.0, x = (a / 6.28318 + 0.5) * n + float(k) * 0.37, i = mod(floor(x), n), f = fract(x);
              float len = (0.3 + 0.62 * hash(i + float(k) * 40.0)) * (0.35 + 0.65 * uLevel) * (1.0 + 0.03 * sin(uTime * 40.0 + i * 3.0));
              float lean = 0.5 + 0.25 * (hash(i + 9.0) - 0.5), tri = f < lean ? f / lean : (1.0 - f) / (1.0 - lean);
              float d = tri - r / len, body = smoothstep(0.0, 0.03, d);
              c = mix(c, uMid * 0.12 * step(lean, f), body) + uHot * 0.75 * body * smoothstep(0.13, 0.02, d) * smoothstep(0.05, 0.3, r);
              dark = max(dark, body * 0.96);
            }
          }
          gl_FragColor = vec4(c * uLevel, dark * 0.88 * smoothstep(0.0, 0.5, uLevel)) * smoothstep(0.0, 1.6, vY - uFloor);
        }`,
    }));
    this.aura.renderOrder = 1;
    this.aura.visible = false;
    this.group.add(this.aura);

    for (let i = 0; i < 8; i++) {
      const mesh = new THREE.Mesh(new THREE.RingGeometry(0.62, 1, 72, 1), new THREE.ShaderMaterial({
        uniforms: { uAlpha: { value: 0 }, uTint: { value: new THREE.Color() } }, transparent: true, depthWrite: false,
        side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        vertexShader: `varying float vR; void main() { vR = length(position.xy); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform float uAlpha; uniform vec3 uTint; varying float vR; void main() { float a = smoothstep(0.62, 0.93, vR) * smoothstep(1.0, 0.97, vR); gl_FragColor = vec4(uTint * a * uAlpha, 1.0); }`,
      }));
      mesh.visible = i === 0;
      mesh.frustumCulled = false;
      mesh.renderOrder = 4;
      this.group.add(mesh);
      this.rings.push({ mesh, born: -100, life: 1, from: 1, to: 2, power: 1, vel: new THREE.Vector3() });
    }
  }

  private dot(p: Vec, v: [number, number, number], color: [number, number, number], life: number, size: number, weight: number): void {
    const g = this.dots.geometry, i = this.next;
    this.next = (this.next + 1) % MAX;
    (g.getAttribute('position') as THREE.BufferAttribute).setXYZ(i, p.x, p.y, p.z);
    (g.getAttribute('aVel') as THREE.BufferAttribute).setXYZ(i, ...v);
    (g.getAttribute('aColor') as THREE.BufferAttribute).setXYZ(i, ...color);
    (g.getAttribute('aInfo') as THREE.BufferAttribute).setXYZW(i, this.clock, life, size, weight);
    this.dirty = true;
  }

  private ring(p: Vec, n: Vec, from: number, to: number, life: number, power: number, tint: string, vel?: THREE.Vector3): void {
    const r = this.rings.reduce((a, b) => (b.born < a.born ? b : a));
    Object.assign(r, { born: this.clock, life, from, to, power });
    r.vel.set(0, 0, 0);
    if (vel) r.vel.copy(vel);
    r.mesh.position.set(p.x, p.y, p.z);
    r.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(n.x, n.y, n.z).normalize());
    (r.mesh.material as THREE.ShaderMaterial).uniforms.uTint.value.set(tint);
    r.mesh.visible = true;
  }

  on(e: FlightEvent, vel: Vec): void {
    const { pos: p, n, strength: s } = e;
    const burst = (count: number, out: number, up: number, color: [number, number, number], life: number, size: number, weight: number) => {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2, k = rnd(0.4, 1) * out;
        this.dot({ x: p.x, y: p.y + 0.2, z: p.z }, [Math.cos(a) * k + n.x * up, n.y * up * rnd(0.2, 1), Math.sin(a) * k + n.z * up], color, life * rnd(0.6, 1.2), size * rnd(0.6, 1.3), weight);
      }
    };
    const dust: [number, number, number] = [0.42, 0.34, 0.42], foam: [number, number, number] = [0.62, 0.62, 0.82];
    if (e.type === 'boom') {
      // Avanza un poco más lento que él: si se quedara quieto, nadie alcanzaría a verlo.
      const ahead = new THREE.Vector3(vel.x, vel.y, vel.z);
      this.ring(p, n, 1, 20, 0.8, 1.5, '#d8d2ff', ahead.clone().multiplyScalar(0.99));
      this.ring(p, n, 0.5, 9, 0.5, 2.4, '#ffd9c4', ahead.clone().multiplyScalar(1.02));
      for (let i = 0; i < 150; i++) {
        const v = new THREE.Vector3(rnd(), rnd(), rnd()).cross(new THREE.Vector3(n.x, n.y, n.z)).normalize().multiplyScalar(rnd(25, 60));
        this.dot(p, [v.x * 0.5 + vel.x, v.y * 0.5 + vel.y, v.z * 0.5 + vel.z], [0.6, 0.56, 0.78], rnd(0.4, 0.9), rnd(0.3, 0.8), 0);
      }
    } else if (e.type === 'impact') {
      this.ring({ x: p.x, y: p.y + 0.3, z: p.z }, n, 1, 10 + s * 45, 0.5 + s * 0.4, 1 + s * 2, this.look.ring);
      burst(90 + s * 240, 16 + s * 60, 4 + s * 12, dust, 1.3, 0.8 + s * 1.1, 6);
      burst(40 + s * 90, 20 + s * 40, 14 + s * 20, this.spark(), 0.8, 0.13, 16);
    } else if (e.type === 'splash') {
      this.ring({ x: p.x, y: 0.4, z: p.z }, n, 1, 8 + s * 34, 1.1, 0.7, '#b9b8ff');
      burst(120 + s * 300, 6 + s * 22, 18 + s * 52, foam, 1.7, 0.8 + s, 26);
    } else if (e.type === 'crash' || e.type === 'ram') {
      this.ring({ x: p.x + n.x * 0.3, y: p.y + n.y * 0.3, z: p.z + n.z * 0.3 }, n, 0.5, 5 + s * 14, 0.35, e.type === 'ram' ? 0.8 : 1.4, e.type === 'ram' ? this.look.ring : '#ffc39a');
      burst(50 + s * 140, 9 + s * 18, 8 + s * 12, dust, 1.1, 0.7 + s, 7);
      burst(40, 12, 14, [2.4, 1.0, 0.35], 0.6, 0.1, 18);
    } else if (e.type === 'scrape') {
      burst(6, 4, 6, [2.6, 1.1, 0.35], 0.45, 0.09, 14);
      burst(2, 3, 3, dust, 0.8, 0.9, 1);
    } else if (e.type === 'takeoff') {
      this.ring({ x: p.x, y: p.y - 0.8, z: p.z }, n, 0.5, 9, 0.45, 0.8, '#c9bfe8');
      burst(60, 14, 2, dust, 0.9, 0.9, 1);
    } else if (e.type === 'jump') {
      p.y -= 0.8;
      burst(18 + s * 70, 6 + s * 14, 1.5 + s * 2, dust, 0.7 + s * 0.3, 0.6 + s * 0.4, 1);
      if (s > 0.15) {
        this.ring(p, n, 0.4, 3 + s * 9, 0.4, 0.4 + s, this.look.ring);
        burst(10 + s * 40, 5 + s * 8, 4 + s * 16, this.spark(), 0.6, 0.09, 12);
      }
    }
    else if (e.type === 'land') burst(16 + s * 60, 5 + s * 14, 1 + s * 3, dust, 0.7 + s, 0.5 + s, 1);
  }

  /** Polvo o agua que levanta la onda al avanzar por el piso. */
  front(c: Vec, floor: number, r: number, power: number, wet: boolean, kind: WaveKind): void {
    const up = kind === 'quake' ? 2.6 : 1;
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * 6.283, x = Math.cos(a), z = Math.sin(a), v = 8 + power * 26;
      this.dot({ x: c.x + x * r, y: floor + 0.3, z: c.z + z * r }, [x * v, (wet ? rnd(5, 14) : rnd(1, 6)) * up, z * v],
        wet || kind === 'pull' ? [0.5, 0.62, 0.82] : [0.42, 0.33, 0.38], rnd(0.6, 1.4), wet ? rnd(0.3, 0.8) : rnd(0.7, 1.7), wet ? 18 : 2);
    }
  }

  bump(b: Bump): void {
    const s = b.strength;
    if (b.type === 'splash') for (let i = 0; i < 14 + s * 30; i++) this.dot(b.pos, [rnd() * 5, rnd(4, 10 + s * 10), rnd() * 5], [0.6, 0.6, 0.82], rnd(0.6, 1.2), rnd(0.2, 0.6), 18);
    else if (b.kind !== 'crate' && b.kind !== 'bench') for (let i = 0; i < 3 + s * 12; i++) this.dot(b.pos, [rnd() * 9, rnd(1, 9), rnd() * 9], [2.6, 1.1, 0.35], rnd(0.3, 0.6), rnd(0.05, 0.1), 16);
  }

  /** Donde pega el rayo: chispas y humo, o vapor si es agua. */
  burn(p: Vec, n: Vec, wet: boolean): void {
    const at = { x: p.x + n.x * 0.2, y: p.y + n.y * 0.2, z: p.z + n.z * 0.2 };
    if (wet) {
      for (let i = 0; i < 3; i++) this.dot(at, [rnd() * 6, rnd(4, 17), rnd() * 6], [0.6, 0.6, 0.8], rnd(0.5, 1.1), rnd(0.3, 0.9), 15);
      return;
    }
    for (let i = 0; i < 3; i++) this.dot(at, [n.x * rnd(3, 14) + rnd() * 8, n.y * rnd(3, 14) + rnd(-3, 8), n.z * rnd(3, 14) + rnd() * 8], this.spark(), rnd(0.25, 0.6), rnd(0.06, 0.14), 14);
    if (Math.random() < 0.35) this.dot(at, [n.x * 3 + rnd() * 2, rnd(1, 5), n.z * 3 + rnd() * 2], [0.3, 0.25, 0.32], rnd(0.8, 1.6), rnd(0.5, 1.1), -1);
  }

  /** Lo que levanta la telequinesis se despega con polvo y chispas. */
  lift(p: Vec): void {
    for (let i = 0; i < 16; i++) this.dot({ x: p.x + rnd() * 2, y: p.y - 0.6, z: p.z + rnd() * 2 }, [rnd() * 4, rnd(0.5, 5), rnd() * 4], i % 2 ? this.spark() : [0.4, 0.33, 0.4], rnd(0.5, 1), i % 2 ? rnd(0.06, 0.13) : rnd(0.4, 0.8), i % 2 ? -4 : 1);
  }

  /** El arranque de la embestida: un anillo que se queda atrás. */
  dash(p: Vec, dir: Vec): void {
    this.ring(p, dir, 0.4, 6.5, 0.45, 1.2, this.look.ring);
    for (let i = 0; i < 46; i++) {
      const v = new THREE.Vector3(rnd(), rnd(), rnd()).normalize().multiplyScalar(rnd(4, 16));
      this.dot(p, [v.x - dir.x * 14, v.y - dir.y * 14, v.z - dir.z * 14], this.spark(), rnd(0.3, 0.7), rnd(0.06, 0.15), 4);
    }
  }
  /** Chispas que va dejando. */
  wake(p: Vec): void {
    for (let i = 0; i < 7; i++) this.dot({ x: p.x + rnd() * 0.8, y: p.y + rnd() * 0.8, z: p.z + rnd() * 0.8 }, [rnd() * 7, rnd() * 7, rnd() * 7], this.spark(), rnd(0.35, 0.8), rnd(0.06, 0.16), 2);
  }

  charge(pos: Vec, level: number, floor: number, camera: THREE.Camera): void {
    const m = this.aura, u = this.auraUniforms;
    m.visible = level > 0.02 || this.time < 0.3; // al arrancar, para que ya esté lista
    if (!m.visible) return;
    const away = new THREE.Vector3(pos.x, pos.y + 0.15, pos.z).sub(camera.position).normalize();
    m.position.set(pos.x, pos.y + 0.15, pos.z).addScaledVector(away, 1.1);
    m.quaternion.copy(camera.quaternion);
    m.scale.setScalar(1.6 + level * 2.6 + (level >= 1 ? Math.sin(this.time * 30) * 0.07 : 0));
    u.uFloor.value = floor;
    u.uLevel.value = level;
    u.uTime.value = this.time;
  }

  /** Cambia los colores de estelas, chispas y carga a los del héroe. */
  wear(look: Look, kind: WaveKind): void {
    this.look = look;
    this.trailHot.value.set(...look.hot);
    this.trailDeep.value.set(...look.deep);
    this.auraUniforms.uHot.value.set(...look.hot);
    this.auraUniforms.uMid.value.set(...look.mid);
    this.auraUniforms.uKind.value = KIND[kind];
  }

  /** Destello al cambiar de héroe. */
  swap(pos: Vec, vel: Vec, camera: THREE.Camera): void {
    const with_ = new THREE.Vector3(vel.x, vel.y, vel.z), n = new THREE.Vector3(pos.x, pos.y, pos.z).sub(camera.position);
    this.ring(pos, n, 0.3, 3.4, 0.35, 1.6, this.look.ring, with_);
    for (let i = 0; i < 70; i++) {
      const d = new THREE.Vector3(rnd(), rnd(), rnd()).normalize(), k = rnd(3, 11);
      this.dot({ x: pos.x + d.x * 0.4, y: pos.y + d.y * 0.9, z: pos.z + d.z * 0.4 }, [d.x * k + vel.x, d.y * k + vel.y, d.z * k + vel.z], this.spark(), rnd(0.25, 0.6), rnd(0.05, 0.14), 0);
    }
  }

  /** Chispas que se juntan en los pies mientras carga el salto. */
  brace(pos: Vec, vel: Vec, level: number): void {
    if (Math.random() > 0.25 + level * 0.6) return;
    const a = Math.random() * 6.283, r = 1 + Math.random() * 0.9, x = Math.cos(a) * r, z = Math.sin(a) * r;
    this.dot({ x: pos.x + x, y: pos.y - 0.85 + Math.random() * 0.4, z: pos.z + z }, [vel.x - x * 3.4, 0.4, vel.z - z * 3.4], this.spark(), 0.28, 0.05 + level * 0.07, 0);
  }

  /** Motas que corren hacia el centro mientras Espectro atrae. */
  gather(c: Vec, radius: number, floor: number): void {
    for (let i = 0; i < 26; i++) {
      const d = new THREE.Vector3(rnd(), rnd(-0.5, 0.6), rnd()).normalize(), r = radius * Math.sqrt(rnd(0.05, 0.9)), v = r * 3.2;
      const y = Math.max(floor + 0.3, c.y + d.y * r);
      this.dot({ x: c.x + d.x * r, y, z: c.z + d.z * r }, [-d.x * v, (c.y - y) * 3, -d.z * v], Math.random() < 0.5 ? this.spark() : [0.3, 0.24, 0.6], rnd(0.35, 0.6), rnd(0.12, 0.45), 0);
    }
  }

  private spark(): RGB { const h = this.look.hot; return [h[0] * 1.15, h[1] * 1.15, h[2] * 1.15]; }

  update(f: Flight, pos: Vec, hero: HeroFigure, camera: THREE.Camera, floor: number, tall: number, dt: number, rate = 1): void {
    this.time += dt;
    this.clock += dt * rate;
    this.dotUniforms.uTime.value = this.clock;
    this.dotUniforms.uTall.value = tall;
    const speed = length(f.vel);

    this.lineUniforms.uAt.value.copy(camera.position);
    this.lineUniforms.uVel.value.set(f.vel.x, f.vel.y, f.vel.z);
    this.lineUniforms.uAlpha.value = clamp((speed - 45) / 190) * 0.55;

    // Volar bajo levanta agua o polvo.
    const high = pos.y - floor;
    if (high < 14 && speed > 35) {
      this.spray += dt * (1 - high / 14) * speed * 2.2;
      const wet = floor <= SEA;
      while (this.spray > 1) {
        this.spray -= 1;
        const side = Math.random() < 0.5 ? -1 : 1, k = Math.random() * dt;
        const sx = (-f.vel.z / speed) * side, sz = (f.vel.x / speed) * side;
        const w = rnd(4, 11) * (0.5 + speed / 200);
        this.dot({ x: pos.x - f.vel.x * k + sx, y: floor + 0.2, z: pos.z - f.vel.z * k + sz },
          [sx * w + f.vel.x * 0.8, rnd(4, 12) * (wet ? 1.3 : 0.5), sz * w + f.vel.z * 0.8],
          wet ? [0.6, 0.6, 0.8] : [0.36, 0.3, 0.38], rnd(0.7, 1.5), wet ? rnd(0.16, 0.5) : rnd(0.4, 0.9), wet ? 14 : 1);
      }
    } else this.spray = 0;

    if (this.dirty) {
      for (const a of Object.values(this.dots.geometry.attributes)) (a as THREE.BufferAttribute).needsUpdate = true;
      this.dirty = false;
    }

    // Al arrancar se dibujan sin brillo, para que la primera vez que hagan falta no haya un tirón.
    const warm = this.time < 0.3;
    for (const r of this.rings) {
      if (!r.mesh.visible) continue;
      const k = (this.clock - r.born) / r.life;
      if (k >= 1) { r.mesh.visible = warm; continue; }
      r.mesh.position.addScaledVector(r.vel, dt * rate);
      r.mesh.scale.setScalar(r.from + (r.to - r.from) * (1 - Math.pow(1 - k, 2.4)));
      let seen = 1;
      if (r.vel.lengthSq() > 0) {
        // El anillo viaja con el héroe: visto desde delante queda pegado a la cámara y taparía todo.
        const way = r.vel.clone().normalize(), to = r.mesh.position.clone().sub(camera.position).normalize();
        seen = lerp(0.12, 1, smooth((way.dot(to) + 0.2) / 0.9));
      }
      (r.mesh.material as THREE.ShaderMaterial).uniforms.uAlpha.value = (1 - k) * (1 - k) * r.power * seen;
    }

    const over = clamp((speed - FLIGHT.boom + 12) / 35);
    this.cone.visible = over > 0.01 || warm;
    if (this.cone.visible) {
      this.coneAlpha.value = over * (0.3 + Math.random() * 0.08);
      const dir = new THREE.Vector3(f.vel.x, f.vel.y, f.vel.z).normalize();
      this.cone.position.set(pos.x, pos.y, pos.z).addScaledVector(dir, -0.7);
      this.cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    }

    const show = clamp((speed - 60) / 110);
    const tip = new THREE.Vector3(), along = new THREE.Vector3(), view = new THREE.Vector3();
    for (const t of this.trails) {
      hero.tip(t.tip, tip);
      t.points.unshift(tip.clone());
      if (t.points.length > TRAIL) t.points.pop();
      t.mesh.visible = show > 0.01 || warm;
      (t.mesh.material as THREE.ShaderMaterial).uniforms.uAlpha.value = show * 0.5;
      if (!t.mesh.visible) continue;
      const a = t.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < TRAIL; i++) {
        const p = t.points[Math.min(i, t.points.length - 1)], q = t.points[Math.min(i + 1, t.points.length - 1)];
        along.subVectors(p, q);
        view.subVectors(camera.position, p).cross(along).normalize().multiplyScalar(0.022 * (1 - i / TRAIL) + 0.006);
        a.setXYZ(i * 2, p.x + view.x, p.y + view.y, p.z + view.z);
        a.setXYZ(i * 2 + 1, p.x - view.x, p.y - view.y, p.z - view.z);
      }
      a.needsUpdate = true;
    }
  }

  /** Corta las estelas, para que no crucen la ciudad al volver al inicio. */
  reset(): void { for (const t of this.trails) t.points.length = 0; }
}
