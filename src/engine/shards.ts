import * as THREE from 'three';
import type { Pane } from '../core/glass';
import { floorBelow, type Box } from '../core/world';

const MAX = 9000, GRAVITY = 14, LIFE = 5;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Pedazos de vidrio. Todo su recorrido queda decidido al romperse; la tarjeta gráfica hace el resto. */
export class Shards {
  readonly mesh: THREE.Mesh;
  private readonly time = { value: 0 };
  private readonly geo = new THREE.InstancedBufferGeometry();
  private next = 0;

  constructor(private readonly blocks: readonly Box[]) {
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.4, 0, 0.6, -0.2, 0, -0.1, 0.6, 0], 3));
    this.geo.instanceCount = MAX;
    for (const name of ['aFrom', 'aVel', 'aInfo'] as const) {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
      if (name === 'aInfo') for (let i = 0; i < MAX; i++) a.setX(i, -100);
      this.geo.setAttribute(name, a);
    }
    // aFrom: lugar y piso · aVel: velocidad y tamaño · aInfo: nacimiento, giro, eje y tono
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      uniforms: { uTime: this.time }, side: THREE.DoubleSide, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `
        uniform float uTime; attribute vec4 aFrom, aVel, aInfo; varying float vShine; varying float vTone;
        mat3 around(vec3 k, float a) {
          float c = cos(a), s = sin(a); vec3 t = (1.0 - c) * k;
          return mat3(t.x * k.x + c, t.x * k.y + s * k.z, t.x * k.z - s * k.y, t.x * k.y - s * k.z, t.y * k.y + c, t.y * k.z + s * k.x, t.x * k.z + s * k.y, t.y * k.z - s * k.x, t.z * k.z + c);
        }
        void main() {
          float t = uTime - aInfo.x;
          if (t < 0.0 || t > ${LIFE.toFixed(1)}) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          float fall = (aVel.y + sqrt(max(aVel.y * aVel.y + ${(2 * GRAVITY).toFixed(1)} * (aFrom.y - aFrom.w), 0.0))) / ${GRAVITY.toFixed(1)};
          float k = min(t, fall);
          vec3 p = aFrom.xyz + aVel.xyz * k - vec3(0.0, ${(GRAVITY / 2).toFixed(1)} * k * k, 0.0);
          p.y = max(p.y, aFrom.w + 0.04);
          vec3 axis = normalize(vec3(sin(aInfo.z * 7.0), cos(aInfo.z * 5.0), sin(aInfo.z * 3.0) + 0.2));
          mat3 r = t < fall ? around(axis, aInfo.y * k) : around(vec3(1.0, 0.0, 0.0), 1.5708) * around(vec3(0.0, 0.0, 1.0), aInfo.z);
          vec3 n = r * vec3(0.0, 0.0, 1.0);
          vec4 mv = viewMatrix * vec4(p + r * (position * aVel.w * smoothstep(${LIFE.toFixed(1)}, ${(LIFE - 1).toFixed(1)}, t)), 1.0);
          vShine = pow(abs(dot(n, normalize(vec3(0.3, 0.55, -0.75)))), 14.0);
          vTone = aInfo.w;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying float vShine; varying float vTone;
        void main() { gl_FragColor = vec4(mix(vec3(0.35, 0.36, 0.55), vec3(0.62, 0.48, 0.42), vTone) + vShine * 1.7, 0.5 + vShine * 0.5); }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
  }

  update(time: number): void { this.time.value = time; }

  burst(panes: readonly Pane[], power: number): void {
    if (!panes.length) return;
    const each = Math.max(1, Math.min(7, Math.floor(1400 / panes.length)));
    const from = this.geo.getAttribute('aFrom') as THREE.BufferAttribute, vel = this.geo.getAttribute('aVel') as THREE.BufferAttribute, info = this.geo.getAttribute('aInfo') as THREE.BufferAttribute;
    for (const { pos, n } of panes) {
      const floor = floorBelow({ x: pos.x + n.x * 2, y: pos.y, z: pos.z + n.z * 2 }, this.blocks);
      for (let k = 0; k < each; k++) {
        const i = this.next, side = rnd(-1.3, 1.3), out = rnd(1.5, 5 + power * 9);
        this.next = (this.next + 1) % MAX;
        from.setXYZW(i, pos.x + n.z * side + n.x * 0.1, pos.y + rnd(-1.2, 1.2), pos.z + n.x * side + n.z * 0.1, floor);
        vel.setXYZW(i, n.x * out + rnd(-2, 2), rnd(-1, 4 + power * 4), n.z * out + rnd(-2, 2), rnd(0.12, 0.5));
        info.setXYZW(i, this.time.value + rnd(0, 0.05), rnd(-12, 12), rnd(0, 6), Math.random());
      }
    }
    from.needsUpdate = vel.needsUpdate = info.needsUpdate = true;
  }

  clear(): void {
    const info = this.geo.getAttribute('aInfo') as THREE.BufferAttribute;
    for (let i = 0; i < MAX; i++) info.setX(i, -100);
    info.needsUpdate = true;
  }
}
