import * as THREE from 'three';
import type { Vec } from '../core/vec';

const MAX = 700, GRAVITY = 20, LIFE = 5.5;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Rocas que lanza Obsidiana. Como los vidrios, su recorrido queda decidido al salir: suben, caen y dan un salto. */
export class Rocks {
  readonly mesh: THREE.Mesh;
  private readonly time = { value: 0 };
  private readonly geo = new THREE.InstancedBufferGeometry();
  private next = 0;

  constructor() {
    const rock = new THREE.IcosahedronGeometry(0.5, 0), p = rock.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      // La misma sacudida para la misma esquina, o la roca se abriría.
      const k = 0.78 + 0.5 * Math.abs(Math.sin(p.getX(i) * 91 + p.getY(i) * 47 + p.getZ(i) * 23));
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.85, p.getZ(i) * k);
    }
    rock.computeVertexNormals();
    const face = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) face[i] = Math.floor(i / 3) % 5 === 0 ? 1 : 0;
    this.geo.setAttribute('position', p);
    this.geo.setAttribute('normal', rock.getAttribute('normal'));
    this.geo.setAttribute('aHot', new THREE.BufferAttribute(face, 1));
    this.geo.instanceCount = MAX;
    for (const name of ['aFrom', 'aVel', 'aInfo'] as const) {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
      if (name === 'aInfo') for (let i = 0; i < MAX; i++) a.setX(i, -100);
      this.geo.setAttribute(name, a);
    }
    // aFrom: lugar y piso · aVel: velocidad y tamaño · aInfo: nacimiento, giro y eje
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      uniforms: { uTime: this.time },
      vertexShader: /* glsl */ `
        uniform float uTime; attribute vec4 aFrom, aVel, aInfo; attribute float aHot; varying vec3 vN, vV; varying float vHot;
        mat3 around(vec3 k, float a) {
          float c = cos(a), s = sin(a); vec3 t = (1.0 - c) * k;
          return mat3(t.x * k.x + c, t.x * k.y + s * k.z, t.x * k.z - s * k.y, t.x * k.y - s * k.z, t.y * k.y + c, t.y * k.z + s * k.x, t.x * k.z + s * k.y, t.y * k.z - s * k.x, t.z * k.z + c);
        }
        void main() {
          const float g = ${GRAVITY.toFixed(1)};
          float t = uTime - aInfo.x;
          if (t < 0.0 || t > ${LIFE.toFixed(1)}) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          float low = aFrom.w + aVel.w * 0.3;
          float fall = (aVel.y + sqrt(max(aVel.y * aVel.y + 2.0 * g * max(aFrom.y - low, 0.0), 0.0))) / g;
          float hit = (g * fall - aVel.y) * 0.3, hop = 2.0 * hit / g, t2 = clamp(t - fall, 0.0, hop), k = min(t, fall);
          vec3 p = aFrom.xyz + vec3(aVel.x, 0.0, aVel.z) * (k + t2 * 0.45);
          p.y = t < fall ? aFrom.y + aVel.y * k - 0.5 * g * k * k : low + hit * t2 - 0.5 * g * t2 * t2;
          mat3 r = around(normalize(vec3(sin(aInfo.z * 7.0), cos(aInfo.z * 5.0), sin(aInfo.z * 3.0) + 0.2)), aInfo.y * (k + t2 * 0.5));
          vec4 w = vec4(p + r * (position * aVel.w * smoothstep(${LIFE.toFixed(1)}, ${(LIFE - 0.8).toFixed(1)}, t)), 1.0);
          vN = r * normal; vV = cameraPosition - w.xyz; vHot = aHot * exp(-t * 0.7);
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vN, vV; varying float vHot;
        void main() {
          vec3 n = normalize(vN);
          vec3 c = vec3(0.012, 0.011, 0.018) + vec3(0.05, 0.047, 0.075) * max(dot(n, normalize(vec3(0.3, 0.8, -0.6))), 0.0) + vec3(0.045, 0.018, 0.024) * max(dot(n, normalize(vec3(-0.4, 0.3, 0.9))), 0.0);
          c += vec3(0.07, 0.045, 0.1) * pow(1.0 - abs(dot(n, normalize(vV))), 3.0);
          gl_FragColor = vec4(c + vec3(1.3, 0.03, 0.42) * vHot, 1.0);
        }`,
    }));
    this.mesh.frustumCulled = false;
  }

  update(time: number): void { this.time.value = time; }

  throw(pos: Vec, floor: number, vel: [number, number, number], size: number): void {
    const i = this.next, at = (n: string) => this.geo.getAttribute(n) as THREE.BufferAttribute;
    this.next = (this.next + 1) % MAX;
    at('aFrom').setXYZW(i, pos.x, pos.y, pos.z, floor);
    at('aVel').setXYZW(i, ...vel, size);
    at('aInfo').setXYZW(i, this.time.value, rnd(-9, 9), rnd(0, 6), 0);
    for (const n of ['aFrom', 'aVel', 'aInfo']) at(n).needsUpdate = true;
  }

  clear(): void {
    const info = this.geo.getAttribute('aInfo') as THREE.BufferAttribute;
    for (let i = 0; i < MAX; i++) info.setX(i, -100);
    info.needsUpdate = true;
  }
}
