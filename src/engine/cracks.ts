import * as THREE from 'three';
import type { Box } from '../core/world';
import type { Vec } from '../core/vec';

const LIFE = 9;
interface Crack { mesh: THREE.Mesh; age: number }

/** Grietas encendidas que deja Obsidiana en el piso. Se enfrían y desaparecen. */
export class Cracks {
  readonly group = new THREE.Group();
  private readonly list: Crack[] = [];
  private warm = 2;

  constructor() {
    for (let i = 0; i < 4; i++) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
        uniforms: { uR: { value: 1 }, uFront: { value: 0 }, uAge: { value: 0 }, uSeed: { value: 0 }, uClip: { value: new THREE.Vector4() } },
        transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader: `varying vec2 vP; varying vec3 vW; void main() { vP = position.xz; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: /* glsl */ `
          uniform float uR, uFront, uAge, uSeed; uniform vec4 uClip; varying vec2 vP; varying vec3 vW;
          vec2 hash2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))) + uSeed) * 43758.5453); }
          /** Distancia a la orilla entre dos celdas: ahí va la grieta. */
          float edge(vec2 p) {
            vec2 n = floor(p), f = fract(p), near = vec2(0.0), at = vec2(0.0); float best = 9.0;
            for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
              vec2 g = vec2(i, j), d = g + hash2(n + g) - f; float l = dot(d, d);
              if (l < best) { best = l; at = d; near = g; }
            }
            best = 9.0;
            for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
              vec2 g = near + vec2(i, j), d = g + hash2(n + g) - f;
              if (dot(at - d, at - d) > 0.0001) best = min(best, dot(0.5 * (at + d), normalize(d - at)));
            }
            return best;
          }
          void main() {
            // No se asoma fuera del malecón ni de la azotea.
            if (vW.x < uClip.x || vW.x > uClip.z || vW.z < uClip.y || vW.z > uClip.w) discard;
            float m = length(vP) * uR, r = m / uR;
            if (r > 1.0 || m > uFront) discard;
            float reach = 1.0 - smoothstep(0.45, 1.0, r + (hash2(floor(vP * uR / 9.0)).x - 0.5) * 0.35);
            // Celdas chicas al centro, donde pegó, y grandes hacia afuera.
            vec2 q = vP * uR;
            // Quebrada a dos tamaños, para que no parezca mosaico.
            q += (abs(fract(q.yx * 0.31 + uSeed) - 0.5) - 0.25) * 1.9 + (abs(fract(q.yx * 1.27 + 0.3) - 0.5) - 0.25) * 0.5;
            float big = edge(q / 8.5), small = edge(q / 2.3), inner = smoothstep(9.0, 2.0, m);
            float width = (0.004 + 0.021 * reach * reach) * (0.45 + 1.1 * hash2(floor(q / 3.0)).y);
            float crack = max(smoothstep(width, width * 0.35, big) * step(0.02, reach), smoothstep(0.045, 0.012, small) * inner);
            float halo = exp(-big * 26.0) * reach * 0.4 + exp(-small * 9.0) * inner * 0.45;
            float hot = exp(-uAge * 0.55) * (0.85 + 0.15 * sin(uAge * 9.0 + m)), gone = smoothstep(${LIFE.toFixed(1)}, ${(LIFE - 2.5).toFixed(1)}, uAge);
            float lead = smoothstep(3.0, 0.0, uFront - m) * exp(-uAge * 5.0);
            vec3 c = vec3(1.9, 0.1, 0.72) * crack * hot + vec3(0.6, 0.015, 0.24) * halo * hot + vec3(0.9, 0.12, 0.45) * lead;
            float dark = max(max(crack, smoothstep(width * 3.0, width, big) * step(0.02, reach) * 0.75), (halo * 0.5 + inner * 0.4) * step(0.02, reach));
            gl_FragColor = vec4(c * gone, dark * gone);
          }`,
      }));
      mesh.renderOrder = 0.5;
      mesh.frustumCulled = false;
      mesh.scale.setScalar(0.0001);
      this.group.add(mesh);
      this.list.push({ mesh, age: LIFE });
    }
  }

  open(center: Vec, floor: number, radius: number, block: Box): THREE.Mesh {
    const c = this.list.reduce((a, b) => (b.age > a.age ? b : a)), u = (c.mesh.material as THREE.ShaderMaterial).uniforms;
    c.age = 0;
    c.mesh.visible = true;
    c.mesh.position.set(center.x, floor + 0.07, center.z);
    c.mesh.scale.set(radius, 1, radius);
    u.uR.value = radius; u.uFront.value = 0; u.uSeed.value = Math.random() * 50;
    u.uClip.value.set(block.min.x, block.min.z, block.max.x, block.max.z);
    return c.mesh;
  }

  update(dt: number): void {
    if (this.warm > 0) { if (--this.warm === 0) for (const c of this.list) if (c.age >= LIFE) c.mesh.visible = false; return; }
    for (const c of this.list) {
      if (!c.mesh.visible) continue;
      c.age += dt;
      (c.mesh.material as THREE.ShaderMaterial).uniforms.uAge.value = c.age;
      if (c.age >= LIFE) c.mesh.visible = false;
    }
  }
  clear(): void { for (const c of this.list) c.age = Math.max(c.age, LIFE - 0.4); }
}
