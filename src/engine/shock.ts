import * as THREE from 'three';
import type { Glass } from '../core/glass';
import type { Physics } from '../core/physics';
import type { HeroData } from '../core/heroes';
import { clamp, type Vec } from '../core/vec';
import { advance, isOver, WAVE, waveOf, type Wave } from '../core/wave';
import { KIND, LOOKS } from '../heroes/looks';
import { floorBelow, SEA, type Box } from '../core/world';
import type { City } from '../world/city';
import type { Sea } from '../world/sea';
import type { Puffs } from '../world/sky';
import type { Trees } from '../world/trees';
import type { Audio } from './audio';
import type { Cracks } from './cracks';
import type { Effects } from './effects';
import type { Rocks } from './rocks';
import type { Shards } from './shards';

interface Parts {
  physics: Physics; glass: Glass; city: City; trees: Trees; sea: Sea; clouds: Puffs; mist: Puffs;
  effects: Effects; shards: Shards; rocks: Rocks; cracks: Cracks; audio: Audio; blocks: readonly Box[];
}
interface Meshes { shell: THREE.Mesh; ring: THREE.Mesh; ground: THREE.Mesh; wall: THREE.Mesh }
interface Look extends Meshes { wave: Wave; floor: number; panes: number; crack: THREE.Mesh | null; under: Box | undefined }

const RAYS = /* glsl */ `
  uniform float uAge, uPower, uSeed, uKind, uPull; uniform vec3 uHot, uMid;
  float hash(float n) { return fract(sin(n * 127.1 + uSeed) * 43758.5453); }
  float ray(float a, float n) { float x = a * n, i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash(mod(i, n * 6.2832)), hash(mod(i + 1.0, n * 6.2832)), f); }
  /** Púas rectas, como cristales de roca. */
  float spikes(float a, float n) { float x = a / 6.28318 * n, i = mod(floor(x), n), f = fract(x), m = 0.3 + 0.4 * hash(i + 5.0); return (0.25 + 0.75 * hash(i)) * (f < m ? f / m : (1.0 - f) / (1.0 - m)); }
  /** Lo que se levanta del borde: llamas, velos o púas. x: cuerpo, y: parte más viva. */
  vec2 rise(float a, float up) {
    vec2 f = vec2(0.0);
    if (uKind < 0.5) {
      float tall = 0.25 + 0.75 * ray(a + uAge * 0.3, 14.0) * (0.4 + 0.6 * ray(a - uAge * 0.5, 47.0)), core = smoothstep(tall * 0.35, 0.0, up);
      f = vec2(smoothstep(tall, 0.0, up), core * core);
    } else if (uKind < 1.5) {
      float veil = 0.45 + 0.35 * ray(a + uAge * 1.4, 6.0), thread = pow(ray(a + up * 0.12, 90.0), 3.0);
      f = vec2(smoothstep(veil, 0.0, up) * (0.35 + thread * 1.3), smoothstep(0.1, 0.0, up) * 0.9 + thread * smoothstep(veil * 0.6, 0.0, up) * 0.5);
    } else {
      float tall = max(spikes(a, 46.0), spikes(a + 0.7, 83.0) * 0.7), d = tall - up;
      f = vec2(step(0.0, d) * (0.45 + 0.55 * smoothstep(0.7, 0.0, up)), step(0.0, d) * smoothstep(0.09, 0.0, d) + smoothstep(0.05, 0.0, up));
    }
    return f;
  }`;

const RING = /* glsl */ `${RAYS}
  varying vec2 vP; varying vec3 vW;
  void main() {
    float r = length(vP), a = atan(vP.y, vP.x) + 3.14159;
    if (r > 1.0) discard;
    // Vista de canto o muy de cerca deslumbraría.
    vec3 to = cameraPosition - vW; float far = length(to);
    float calm = smoothstep(0.02, 0.35, abs(to.y) / far) * smoothstep(4.0, 22.0, far);
    if (uPull > 0.0) {
      // Brazos que giran y se cierran hacia el centro.
      float s = sin(a * 4.0 + log(r + 0.03) * 9.0 + uPull * 16.0), arms = smoothstep(0.35, 1.0, s) * smoothstep(1.0, 0.7, r) * smoothstep(0.0, 0.15, r);
      gl_FragColor = vec4((uMid * arms * 1.4 + uHot * pow(arms, 4.0) * 0.35) * sin(uPull * 3.14159) * calm, 1.0);
      return;
    }
    float reach = uKind > 1.5 ? 0.06 + 0.22 * spikes(a, 60.0) : 0.10 + 0.30 * ray(a, 9.0) * ray(a, 31.0);
    float flame = uKind > 0.5 && uKind < 1.5
      ? smoothstep(0.03, 0.0, abs(r - 0.9)) * 0.5 + smoothstep(0.02, 0.0, abs(r - 0.8)) * 0.25 + smoothstep(0.7, 1.0, r) * 0.25
      : smoothstep(1.0 - reach, 1.0, r) * smoothstep(1.0, 0.985, r);
    float edge = smoothstep(0.955, 0.985, r) * smoothstep(1.0, 0.99, r);
    vec3 c = mix(uMid, uHot * 1.15, flame) * flame * 0.75 + (uHot * 0.75 + 0.25) * edge;
    gl_FragColor = vec4(c * pow(1.0 - uAge, 1.3) * calm * (0.5 + uPower * 0.5), 1.0);
  }`;

/** Lo que avanza de pie por el piso: es lo que se ve desde la calle. */
const WALL = /* glsl */ `${RAYS}
  varying vec3 vP; varying vec3 vW;
  void main() {
    vec2 f = rise(atan(vP.z, vP.x) + 3.14159, vP.y);
    gl_FragColor = vec4((uMid * f.x + (uHot * 0.55 + 0.1) * f.y) * pow(1.0 - uAge, 1.2) * (0.5 + uPower * 0.6) * smoothstep(2.0, 9.0, length(cameraPosition - vW)), 1.0);
  }`;

/** La esfera y, en el aire, una franja a la altura del héroe que se ve desde adentro. */
const SHELL = /* glsl */ `${RAYS}
  uniform float uAir; varying vec3 vN, vV, vW;
  void main() {
    float a = atan(vN.z, vN.x) + 3.14159, up = abs(vN.y), close = smoothstep(4.0, 20.0, length(cameraPosition - vW));
    if (uPull > 0.0) {
      // Hilos que se enroscan mientras la esfera se cierra.
      float thread = pow(ray(a + vN.y * 1.6 + uPull * 1.5, 26.0), 5.0) * smoothstep(0.85, 0.1, up);
      gl_FragColor = vec4((uMid * thread * 1.6 + uHot * thread * thread * 0.5) * sin(uPull * 3.14159) * close, 1.0);
      return;
    }
    float f = pow(1.0 - abs(dot(vN, vV)), 4.0);
    vec3 c = mix(uMid, uHot * 0.5 + 0.4, f) * f * (0.35 + uPower * 0.5) * (1.0 - uAge);
    vec2 e = rise(a + step(0.0, vN.y), up * 2.1);
    c += uAir * (uMid * e.x * 0.8 + (uHot * 0.55 + 0.15) * e.y * 0.9) * (0.55 + uPower * 0.5);
    gl_FragColor = vec4(c * pow(1.0 - uAge, 0.8) * close, 1.0);
  }`;

/** La onda en camino, con el aspecto de cada héroe, y todo lo que provoca al pasar. */
export class Shock {
  readonly group = new THREE.Group();
  private readonly looks: Look[] = [];
  constructor(private readonly p: Parts) { for (let i = 0; i < 4; i++) this.spare.push(this.make()); }

  /** Se reutilizan: crear una onda nueva a media partida daría un tirón. */
  private readonly spare: Meshes[] = [];
  private warm = 2;

  private make(): Meshes {
    const base = () => ({ uAge: { value: 0 }, uPower: { value: 0 }, uSeed: { value: 0 }, uKind: { value: 0 }, uPull: { value: 0 }, uHot: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3() } });
    const glow = (geo: THREE.BufferGeometry, vary: string, frag: string) => {
      const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
        uniforms: base(),
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        vertexShader: `varying ${vary}; varying vec3 vW; void main() { vP = ${vary.startsWith('vec2') ? 'position.xz' : 'position'}; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: frag,
      }));
      m.renderOrder = 4;
      return m;
    };
    const flat = () => glow(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), 'vec2 vP', RING);
    const wall = glow(new THREE.CylinderGeometry(1, 1, 1, 128, 1, true).translate(0, 0.5, 0), 'vec3 vP', WALL);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({
      uniforms: { ...base(), uAir: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec3 vN, vV, vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(position); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: SHELL,
    }));
    shell.renderOrder = 4;
    const all: Meshes = { shell, ring: flat(), ground: flat(), wall };
    for (const m of Object.values(all)) { m.frustumCulled = false; m.scale.setScalar(0.0001); this.group.add(m); }
    return all;
  }

  release(pos: Vec, charge: number, speed: number, hero: HeroData): Wave {
    const wave = waveOf(pos, charge, speed, hero), floor = floorBelow(pos, this.p.blocks), look = LOOKS[hero.id], meshes = this.spare.pop() ?? this.make();
    const under = this.p.blocks.find((b) => b.max.y === floor && pos.x >= b.min.x && pos.x <= b.max.x && pos.z >= b.min.z && pos.z <= b.max.z);
    // Solo se agrieta si la onda llega al piso, y nunca el agua.
    const low = Math.sqrt(Math.max(0, wave.radius ** 2 - (pos.y - floor) ** 2)), breaks = hero.wave === 'quake' && under && low > 3;
    const crack = breaks ? this.p.cracks.open(pos, floor, low, under) : null;
    if (hero.wave === 'quake') this.scatter(pos, floor, wave.power);
    if (hero.wave === 'pull') this.p.trees.shake(wave, 0, wave.radius, -0.8);
    this.looks.push({ wave, floor, panes: 0, crack, under, ...meshes });
    const { shell, ring, ground, wall } = meshes;
    for (const m of [shell, ring, ground, wall]) {
      const u = (m.material as THREE.ShaderMaterial).uniforms;
      u.uPower.value = wave.power; u.uSeed.value = Math.random() * 10; u.uAge.value = 0;
      u.uKind.value = KIND[hero.wave]; u.uHot.value.set(...look.hot); u.uMid.value.set(...look.mid);
      if (u.uAir) u.uAir.value = pos.y - floor > 3 ? 1 : 0;
    }
    shell.visible = true;
    shell.position.set(pos.x, pos.y, pos.z);
    ring.position.copy(shell.position);
    ground.position.set(pos.x, floor + 0.35, pos.z);
    wall.position.set(pos.x, floor, pos.z);

    const { sea, clouds, mist, audio } = this.p;
    const high = pos.y - SEA;
    if (floor <= SEA && high < wave.radius) sea.ripple(pos.x, pos.z, wave.radius, 1 - high / wave.radius);
    clouds.push(pos, wave.radius * 2.6);
    mist.push(pos, wave.radius * 0.8);
    audio.wave(wave.power, hero.wave);
    return wave;
  }

  /** Pedazos de roca que saltan alrededor del héroe. */
  private scatter(pos: Vec, floor: number, power: number): void {
    for (let i = 0; i < 26 + power * 50; i++) {
      const a = Math.random() * 6.283, out = 6 + Math.random() * (14 + power * 22);
      this.p.rocks.throw({ x: pos.x + Math.cos(a) * 1.5, y: Math.max(floor + 0.3, pos.y - 0.5), z: pos.z + Math.sin(a) * 1.5 }, floor,
        [Math.cos(a) * out, 5 + Math.random() * (10 + power * 14), Math.sin(a) * out], 0.15 + Math.random() ** 2 * (0.6 + power * 0.7));
    }
  }

  step(dt: number): void {
    const { physics, glass, city, trees, effects, shards, audio, rocks } = this.p;
    for (const l of this.looks) {
      if (isOver(l.wave)) continue;
      if (l.wave.pull > 0) {
        physics.gather(l.wave);
        effects.gather(l.wave.pos, l.wave.radius, l.floor);
      }
      const [from, to] = advance(l.wave, dt);
      if (to <= 0) continue;
      physics.push(l.wave, from, to);
      trees.shake(l.wave, from, to);
      const panes = glass.shatter(l.wave.pos, from, to, l.wave.radius);
      if (panes.length) {
        city.glassChanged();
        shards.burst(panes, l.wave.power);
        if (l.panes === 0) audio.glass(0.4 + l.wave.power * 0.6);
        l.panes += panes.length;
      }
      const high = l.wave.pos.y - l.floor;
      if (high >= l.wave.front) continue;
      const low = Math.sqrt(l.wave.front ** 2 - high ** 2), { pos, power, wave } = l.wave;
      effects.front(pos, l.floor, low, power, l.floor <= SEA, wave);
      if (!l.crack || !l.under) continue;
      (l.crack.material as THREE.ShaderMaterial).uniforms.uFront.value = low;
      // El suelo truena y lanza rocas justo donde va el frente.
      for (let i = 0; i < 5 + power * 5; i++) {
        const a = Math.random() * 6.283, x = pos.x + Math.cos(a) * low, z = pos.z + Math.sin(a) * low, b = l.under;
        if (x < b.min.x || x > b.max.x || z < b.min.z || z > b.max.z) continue;
        const out = 2 + Math.random() * 7;
        rocks.throw({ x, y: l.floor + 0.2, z }, l.floor, [Math.cos(a) * out, 6 + Math.random() * (9 + power * 12), Math.sin(a) * out], 0.15 + Math.random() ** 2 * (0.7 + power * 0.9));
      }
    }
  }

  private wait = 0;
  /** Lo que rompe la embestida al pasar junto a una fachada. */
  graze(pos: Vec, r: number): void {
    const { glass, city, shards, audio } = this.p, panes = glass.shatter(pos, 0, r, r);
    this.wait--;
    if (!panes.length) return;
    city.glassChanged();
    shards.burst(panes, 0.7);
    if (this.wait <= 0) { audio.glass(0.5); this.wait = 6; }
  }

  /** Chocar de frente rompe los vidrios de alrededor. */
  crash(pos: Vec, strength: number): void {
    const { glass, city, shards, audio } = this.p, r = 4 + strength * 10;
    const panes = glass.shatter(pos, 0, r, r);
    if (!panes.length) return;
    city.glassChanged();
    shards.burst(panes, strength * 0.6);
    audio.glass(0.3 + strength * 0.5);
  }

  draw(): void {
    // Los primeros cuadros las dibujan diminutas, para que la tarjeta gráfica las tenga listas.
    if (this.warm > 0 && --this.warm === 0) for (const s of this.spare) for (const m of Object.values(s) as THREE.Mesh[]) m.visible = false;
    for (let i = this.looks.length - 1; i >= 0; i--) {
      const { wave, floor, shell, ring, ground, wall } = this.looks[i], age = clamp(wave.age / wave.life);
      if (isOver(wave)) {
        for (const m of [shell, ring, ground, wall]) m.visible = false;
        this.spare.push({ shell, ring, ground, wall });
        this.looks.splice(i, 1);
        continue;
      }
      const pulling = wave.pull > 0 ? 1 - wave.pull / WAVE.pull : 0;
      // Mientras atrae, la esfera se cierra y los remolinos se quedan de su tamaño.
      const size = Math.max(0.01, pulling ? wave.radius * (1 - pulling * 0.8) : wave.front), wide = pulling ? wave.radius : wave.front;
      const high = wave.pos.y - floor, low = Math.sqrt(Math.max(0, wide ** 2 - high ** 2));
      shell.scale.setScalar(size);
      ring.scale.setScalar(Math.max(0.01, wide));
      ground.scale.setScalar(Math.max(0.01, low));
      // Cerca del piso, los dos anillos se encimarían.
      ring.visible = high > 3;
      ground.visible = low > 0.5;
      wall.visible = ground.visible && !pulling;
      wall.scale.set(Math.max(0.01, low), 2 + wave.power * 6, Math.max(0.01, low));
      for (const m of [shell, ring, ground, wall]) {
        const u = (m.material as THREE.ShaderMaterial).uniforms;
        u.uAge.value = age;
        u.uPull.value = pulling;
      }
    }
  }

  /** Quita las ondas en camino, para que no vuelvan a tirar lo recién acomodado. */
  clear(): void { for (const l of this.looks) { l.wave.pull = 0; l.wave.age = l.wave.life; } }
}
