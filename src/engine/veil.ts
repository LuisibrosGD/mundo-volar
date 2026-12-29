import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

/** Cómo se ve el tiempo lento: colores apagados, orillas con el tono del héroe y una ola al empezar. */
export class Veil {
  readonly pass = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uLevel: { value: 0 }, uAge: { value: 9 }, uWide: { value: 1 }, uTint: { value: new THREE.Color() } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse; uniform float uLevel, uAge, uWide; uniform vec3 uTint; varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * vec2(uWide, 1.0); float r = length(p), front = uAge * 2.2;
        float swell = smoothstep(0.16, 0.0, abs(r - front)) * smoothstep(0.7, 0.0, uAge);
        vec3 c = texture2D(tDiffuse, vUv - normalize(p + 1e-5) / vec2(uWide, 1.0) * swell * 0.035).rgb;
        float light = dot(c, vec3(0.25, 0.6, 0.15)), rim = smoothstep(0.35, 1.05, r);
        c = mix(c, vec3(light) * mix(vec3(1.0), uTint * 1.6, 0.14), uLevel * 0.6);
        c = c * (1.0 - uLevel * rim * 0.45) + uTint * (uLevel * rim * 0.045 + swell * 0.1);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  private warm = 2;

  wear(color: string): void { (this.pass.uniforms.uTint.value as THREE.Color).set(color); }
  start(): void { this.pass.uniforms.uAge.value = 0; }
  update(level: number, wide: number, dt: number): void {
    const u = this.pass.uniforms;
    u.uAge.value = Math.min(9, u.uAge.value + dt);
    u.uLevel.value = level;
    u.uWide.value = wide;
    this.pass.enabled = level > 0.001 || this.warm > 0;
    if (this.warm > 0) this.warm--;
  }
}
