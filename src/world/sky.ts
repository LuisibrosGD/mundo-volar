import * as THREE from 'three';

/** Hacia dónde está la luna: al fondo de la avenida central. */
export const MOON = new THREE.Vector3(0.06, 0.2, -1).normalize();
export const HAZE = new THREE.Color('#8d6f9f');

/** El mismo cielo lo usan la bóveda y el reflejo del mar. */
export const SKY_GLSL = /* glsl */ `
  uniform vec3 uMoon;
  vec3 skyColor(vec3 d) {
    float h = max(d.y, 0.0);
    vec3 c = mix(vec3(0.42, 0.20, 0.29), vec3(0.135, 0.085, 0.27), smoothstep(0.0, 0.2, h));
    c = mix(c, vec3(0.028, 0.026, 0.105), smoothstep(0.12, 0.75, h));
    // El último sol queda detrás, al sur.
    c += vec3(0.42, 0.13, 0.05) * pow(max(d.z * 0.5 + 0.5, 0.0), 4.0) * exp(-h * 7.0);
    float m = max(dot(d, uMoon), 0.0);
    c += vec3(0.42, 0.36, 0.62) * (pow(m, 90.0) * 0.5 + pow(m, 9.0) * 0.16);
    return c;
  }`;

export function makeSky(): THREE.Group {
  const group = new THREE.Group();
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(9000, 48, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uMoon: { value: MOON } },
      vertexShader: `varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec3 vD;
        ${SKY_GLSL}
        float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
        }
        void main() {
          vec3 d = normalize(vD);
          vec3 c = skyColor(d);
          vec3 q = d * 210.0, cell = floor(q);
          float star = step(0.9965, hash(cell)) * smoothstep(0.42, 0.0, length(fract(q) - 0.5));
          c += star * vec3(0.9, 0.9, 1.1) * smoothstep(0.12, 0.45, d.y);
          float a = acos(clamp(dot(d, uMoon), -1.0, 1.0)) / 0.105;
          if (a < 1.05) {
            vec3 u = normalize(cross(vec3(0, 1, 0), uMoon)), v = cross(uMoon, u);
            vec2 p = vec2(dot(d, u), dot(d, v)) * 34.0;
            float seas = noise(p) * 0.6 + noise(p * 2.7 + 4.0) * 0.4;
            vec3 face = vec3(1.05, 0.98, 1.0) * mix(0.72, 1.12, smoothstep(0.35, 0.62, seas)) * (1.0 - 0.22 * a * a);
            c = mix(c, face, smoothstep(1.0, 0.975, a));
          }
          gl_FragColor = vec4(c, 1.0);
        }`,
    }),
  );
  dome.renderOrder = -2;
  group.add(dome);
  return group;
}

/** Montañas lejanas: solo silueta, en tres filas que se aclaran con la distancia. */
export function makeMountains(): THREE.Group {
  const group = new THREE.Group();
  const rows: [number, number, string][] = [[8300, 900, '#6d5580'], [7600, 620, '#4d3f68'], [6900, 360, '#332d50']];
  rows.forEach(([radius, tall, color], k) => {
    const N = 260, pos: number[] = [], index: number[] = [];
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2;
      const ridge = Math.abs(Math.sin(a * 7 + k * 2)) * 0.45 + Math.abs(Math.sin(a * 17 + k)) * 0.3 + Math.abs(Math.sin(a * 41 + k * 5)) * 0.15;
      // Hacia el sur se abren al mar.
      const open = 0.12 + 0.88 * Math.min(1, Math.max(0, 0.75 - Math.sin(a)));
      pos.push(Math.cos(a) * radius, -60, Math.sin(a) * radius, Math.cos(a) * radius, tall * (0.15 + ridge) * open, Math.sin(a) * radius);
      if (i < N) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(index);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, fog: false }));
    m.frustumCulled = false;
    group.add(m);
  });
  return group;
}

/** Ciudad lejana al pie de las montañas: silueta con ventanas. Hacia el sur solo hay mar. */
export function makeSkyline(): THREE.Mesh {
  const rnd = seeded(23), pos: number[] = [], uv: number[] = [], shade: number[] = [];
  for (let i = 0; i < 900; i++) {
    const a = rnd() * Math.PI * 2, south = Math.sin(a);
    if (south > 0.45 + rnd() * 0.25) continue;
    // Se junta en varios centros altos en vez de repartirse parejo.
    const core = Math.max(0, Math.cos(a * 5 + 1.3)) ** 3, r = 5750 + rnd() * 900;
    const h = (45 + rnd() * 90) * (1 + core * (1 + rnd() * 2.2)), w = 40 + rnd() * 75, cx = Math.cos(a) * r, cz = Math.sin(a) * r, tx = -Math.sin(a) * w / 2, tz = Math.cos(a) * w / 2;
    for (const [s, k] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { pos.push(cx + tx * s, -5 + k * h, cz + tz * s); uv.push(i * 7 + ((s + 1) / 2) * (w / 13), (k * h) / 15); shade.push((r - 5750) / 900); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aFar', new THREE.Float32BufferAttribute(shade, 1));
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: 'attribute float aFar; varying vec2 vU; varying float vF, vY; void main() { vU = uv; vF = aFar; vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec2 vU; varying float vF, vY;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        vec3 c = mix(vec3(0.040, 0.030, 0.075), vec3(0.085, 0.060, 0.13), vF);
        c = mix(vec3(0.30, 0.17, 0.27), c, smoothstep(-10.0, 70.0, vY));
        vec2 f = abs(fract(vU) - 0.5), w = fwidth(vU);
        float on = step(0.72, hash(floor(vU))), dot_ = step(max(f.x, f.y), 0.3), soft = clamp(max(w.x, w.y) * 1.4 - 0.2, 0.0, 1.0);
        gl_FragColor = vec4(c + vec3(0.90, 0.46, 0.18) * mix(on * dot_, 0.07, soft) * 0.42 * (1.0 - vF * 0.5), 1.0);
      }`,
  }));
  mesh.frustumCulled = false;
  return mesh;
}

const seeded = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

interface Puff { x: number; y: number; z: number; size: number }
interface PuffStyle { near: [number, number]; far: [number, number]; alpha: number; low: string; high: string; flat: number; drift: number; floor: boolean }

/** Manchas suaves que se atraviesan y que la onda aparta. */
export class Puffs {
  readonly mesh: THREE.InstancedMesh;
  private readonly uniforms = { uMap: { value: puff() }, uMoon: { value: MOON }, uTime: { value: 0 }, uPush: { value: [0, 1, 2].map(() => new THREE.Vector4(0, -9999, 0, 0)) } };
  private readonly holes = [0, 1, 2].map(() => ({ size: 0, born: -100 }));
  private time = 0;
  constructor(places: readonly Puff[], style: PuffStyle) {
    const range = (r: [number, number]) => r.map((v) => v.toFixed(1)).join(', ');
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `
        uniform vec4 uPush[3]; uniform float uTime;
        varying vec2 vUv; varying float vNear; varying float vLow; varying vec3 vW;
        void main() {
          vUv = uv; vLow = position.y;
          vec4 c = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float s = length(instanceMatrix[0].xyz), id = float(gl_InstanceID);
          c.xz += vec2(sin(uTime * 0.11 + id), cos(uTime * 0.09 + id * 1.7)) * ${style.drift.toFixed(1)};
          for (int i = 0; i < 3; i++) if (uPush[i].w > 0.5) {
            vec3 away = c.xyz - uPush[i].xyz; float d = length(away) + 0.01;
            c.xyz += away / d * uPush[i].w * exp(-d / (uPush[i].w + s * 0.5)) * 1.8;
          }
          vec4 mv = viewMatrix * c;
          vNear = -mv.z;
          mv.xy += position.xy * vec2(s, s * ${style.flat.toFixed(2)});
          vW = (inverse(viewMatrix) * mv).xyz;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; uniform vec3 uMoon;
        varying vec2 vUv; varying float vNear; varying float vLow; varying vec3 vW;
        void main() {
          float a = texture2D(uMap, vUv).a;
          // Muy cerca se desvanecen: si no, una sola mancha taparía toda la pantalla.
          a *= smoothstep(${range(style.near)}, vNear) * (1.0 - smoothstep(${range(style.far)}, vNear)) * ${style.alpha.toFixed(3)};
          ${style.floor ? `// Sin corte contra el piso, y desde arriba se quita: se vería como mancha.
          a *= smoothstep(0.0, 5.0, vW.y - (max(abs(vW.x), abs(vW.z)) < 300.0 ? 2.0 : 0.0));
          a *= 1.0 - smoothstep(0.12, 0.42, normalize(cameraPosition - vW).y);` : ''}
          if (a < 0.003) discard;
          float toMoon = pow(max(dot(normalize(vW - cameraPosition), uMoon), 0.0), 3.0);
          vec3 c = mix(${style.low}, ${style.high}, vLow + 0.5);
          c += vec3(0.30, 0.27, 0.38) * toMoon * ${style.floor ? '0.4' : '1.0'};
          c = mix(c, vec3(0.27, 0.16, 0.30), smoothstep(800.0, 5000.0, vNear) * 0.7);
          gl_FragColor = vec4(c, a);
        }`,
    });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, places.length);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    const m = new THREE.Matrix4();
    places.forEach((p, i) => this.mesh.setMatrixAt(i, m.makeScale(p.size, p.size, p.size).setPosition(p.x, p.y, p.z)));
  }
  update(time: number): void {
    this.time = this.uniforms.uTime.value = time;
    this.holes.forEach((h, i) => {
      const t = time - h.born;
      this.uniforms.uPush.value[i].w = t < 14 ? h.size * (1 - Math.exp(-6 * t)) * Math.min(1, (14 - t) / 9) : 0;
    });
  }
  /** Abre un hueco que tarda unos segundos en cerrarse. */
  push(pos: { x: number; y: number; z: number }, size: number): void {
    const i = this.holes.indexOf(this.holes.reduce((a, b) => (b.born < a.born ? b : a)));
    this.holes[i] = { size, born: this.time };
    this.uniforms.uPush.value[i].set(pos.x, pos.y, pos.z, 0);
  }
}

const CLOUDS: PuffStyle = { near: [8, 90], far: [4500, 7000], alpha: 0.34, low: 'vec3(0.20, 0.13, 0.26)', high: 'vec3(0.55, 0.42, 0.62)', flat: 0.62, drift: 0, floor: false };
export function makeClouds(): Puffs {
  const COUNT = 620, rnd = seeded(5), out: Puff[] = [];
  while (out.length < COUNT) {
    const a = rnd() * Math.PI * 2, r = 250 + Math.sqrt(rnd()) * 4300, big = 60 + rnd() * 130;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, y = 260 + rnd() * 420;
    const puffs = 8 + Math.floor(rnd() * 8);
    for (let i = 0; i < puffs && out.length < COUNT; i++) {
      const size = big * (0.9 + rnd() * 1.1);
      out.push({ size, x: x + (rnd() - 0.5) * big * 3.6, y: y + rnd() * big * 0.5, z: z + (rnd() - 0.5) * big * 2.2 });
    }
  }
  return new Puffs(out, CLOUDS);
}

const MIST: PuffStyle = { near: [6, 42], far: [420, 950], alpha: 0.15, low: 'vec3(0.36, 0.23, 0.27)', high: 'vec3(0.30, 0.25, 0.42)', flat: 0.4, drift: 3, floor: true };
/** Neblina baja por el centro de las avenidas, el malecón y la bahía. */
export function makeMist(): Puffs {
  const rnd = seeded(77), out: Puff[] = [];
  const put = (x: number, z: number, big: number) => out.push({ x, z, y: 4 + rnd() * 4, size: big * (0.8 + rnd() * 0.6) });
  for (const street of [-200, -100, 0, 100, 200]) for (let t = -285; t <= 285; t += 17) {
    put(street + (rnd() - 0.5) * 12, t + rnd() * 8, 27);
    put(t + rnd() * 8, street + (rnd() - 0.5) * 12, 27);
  }
  for (let i = 0; i < 150; i++) { const a = rnd() * 6.283, r = 345 + rnd() * 330; put(Math.cos(a) * r * 1.1, Math.sin(a) * r, 75); }
  return new Puffs(out, MIST);
}

function puff(): THREE.Texture {
  const S = 128, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 46; i++) {
    const a = rnd() * 6.283, d = Math.sqrt(rnd()) * S * 0.27, r = S * (0.09 + rnd() * 0.13);
    const x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(255,255,255,0.3)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, S, S);
  }
  return new THREE.CanvasTexture(c);
}
