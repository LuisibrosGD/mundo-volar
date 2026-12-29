import * as THREE from 'three';

/** Un filo de luz en la orilla para que lo negro se recorte del fondo. */
export function edge(mat: THREE.MeshStandardMaterial, rim: string, much: number): void {
  const uRim = { value: new THREE.Color(rim).multiplyScalar(much) };
  mat.onBeforeCompile = (s) => {
    s.uniforms.uRim = uRim;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim;')
      .replace('#include <opaque_fragment>', 'outgoingLight += uRim * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => 'traje';
}
