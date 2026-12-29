import * as THREE from 'three';
import { HALF, ISLAND } from '../core/blocks';
import { HAZE, MOON, SKY_GLSL } from './sky';

/** Mar sin orilla a la vista: un plano que acompaña al héroe, con olas fijas al mundo. */
export class Sea {
  readonly mesh: THREE.Mesh;
  private readonly uniforms = { uMoon: { value: MOON }, uTime: { value: 0 }, uHaze: { value: HAZE }, uRing: { value: [0, 1, 2].map(() => new THREE.Vector4(0, 0, 0, 0)) } };
  private readonly rings = [0, 1, 2].map(() => ({ x: 0, z: 0, radius: 1, power: 0, born: -100 }));
  private time = 0;
  constructor() {
    this.mesh = new THREE.Mesh(
      new THREE.CircleGeometry(8800, 64).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: `varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: /* glsl */ `
          uniform float uTime; uniform vec3 uHaze; uniform vec4 uRing[3]; varying vec3 vW; vec2 off;
          ${SKY_GLSL}
          float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float noise(vec2 p) {
            vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
          }
          float wave(vec2 p) {
            float up = 0.0;
            for (int i = 0; i < 3; i++) { float k = (length(p + off - uRing[i].xy) - uRing[i].z) / (2.0 + uRing[i].z * 0.05); up += uRing[i].w * exp(-k * k); }
            return up + noise(p * 0.035 + uTime * 0.12) * 2.2 + noise(p * 0.13 - uTime * 0.28) * 0.7 + noise(p.yx * 0.5 + uTime * 0.7) * 0.16;
          }
          float shore(vec2 p) {
            vec2 a = abs(p) - ${HALF.toFixed(1)}, b = abs(p - vec2(${((ISLAND.x0 + ISLAND.x1) / 2).toFixed(1)}, 0.0)) - vec2(${((ISLAND.x1 - ISLAND.x0) / 2).toFixed(1)}, ${ISLAND.z.toFixed(1)});
            return min(length(max(a, 0.0)), length(max(b, 0.0)));
          }
          void main() {
            vec3 v = vW - cameraPosition; float d = length(v); v /= d;
            vec2 p = mod(vW.xz + 4096.0, 8192.0); off = vW.xz - p; float e = 0.25 + d * 0.004;
            float h = wave(p);
            vec3 n = normalize(vec3((h - wave(p + vec2(e, 0.0))) / e, 1.0 + d * 0.0016, (h - wave(p + vec2(0.0, e))) / e));
            vec3 r = reflect(v, n); r.y = abs(r.y);
            float f = 0.03 + 0.97 * pow(1.0 - max(dot(-v, n), 0.0), 5.0);
            vec3 c = mix(vec3(0.012, 0.022, 0.062), skyColor(r), clamp(f, 0.0, 0.85));
            c += vec3(0.95, 0.85, 1.0) * pow(max(dot(r, uMoon), 0.0), 240.0) * 1.6;
            c += vec3(0.10, 0.10, 0.16) * smoothstep(2.05, 2.7, h) * (1.0 - smoothstep(60.0, 500.0, d));
            // Espuma que entra y sale en la orilla.
            float s = shore(vW.xz) + (noise(p * 0.35) - 0.5) * 3.0, lap = 2.6 + sin(uTime * 0.8 + noise(p * 0.03) * 9.0) * 1.3;
            float foam = smoothstep(lap + 1.5, lap - 1.5, s) * (0.35 + 0.65 * noise(p * 1.7 + uTime * 0.35)) + 0.5 * smoothstep(0.7, 0.0, abs(s - lap - 3.5)) * noise(p * 1.1 - uTime * 0.2);
            c += vec3(0.36, 0.33, 0.44) * foam * (1.0 - smoothstep(150.0, 900.0, d));
            c = mix(c, skyColor(normalize(vec3(v.x, 0.012, v.z))), 1.0 - exp(-pow(d * 0.00026, 2.0)));
            gl_FragColor = vec4(c, 1.0);
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
  }
  update(x: number, z: number, time: number): void {
    this.mesh.position.set(x, 0, z);
    this.uniforms.uTime.value = this.time = time;
    this.rings.forEach((r, i) => {
      const t = time - r.born;
      this.uniforms.uRing.value[i].set(r.x, r.z, r.radius * 1.5 * (1 - Math.exp(-1.9 * t)), t < 5 ? r.power * Math.exp(-0.9 * t) : 0);
    });
  }
  /** Un anillo que se abre sobre el agua. */
  ripple(x: number, z: number, radius: number, power: number): void {
    const r = this.rings.reduce((a, b) => (b.born < a.born ? b : a));
    Object.assign(r, { x, z, radius, power: 1.2 + power * 3.2, born: this.time });
  }
}
