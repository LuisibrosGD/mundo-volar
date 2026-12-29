import * as THREE from 'three';
import { HALF, LAND_TOP, LIGHTHOUSE, PANE, PLAZA, type Block } from '../core/blocks';
import type { Glass } from '../core/glass';
import { glowPoints } from './props';
import { MOON, SKY_GLSL } from './sky';

const HEAD = /* glsl */ `
  varying vec3 vPos; varying vec3 vFace;
  ${SKY_GLSL}
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  // 1 dentro de la raya de ancho w centrada en cada entero, y se borra sola a lo lejos.
  float stripe(float v, float w) { float e = fwidth(v); return (1.0 - smoothstep(w * 0.5, w * 0.5 + e, abs(fract(v + 0.5) - 0.5))) * clamp(1.3 - e * 1.6, 0.0, 1.0); }
  vec3 mirror(vec3 n) { vec3 r = reflect(normalize(vPos - cameraPosition), n); return r.y < 0.0 ? vec3(0.03, 0.025, 0.05) : skyColor(r); }`;

interface Extra { vertex: string; main: string; fragment: string; uniforms: Record<string, THREE.IUniform> }

/** Agrega al material la posición en el mundo y el dibujo que se le pida. */
export function drawn(params: THREE.MeshStandardMaterialParameters, body: string, extra?: Extra): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial(params);
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uMoon: { value: MOON } }, extra?.uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vPos; varying vec3 vFace;\n${extra?.vertex ?? ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
        #endif
        vPos = (modelMatrix * wp).xyz; vFace = normal;\n${extra?.main ?? ''}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${HEAD}\n${extra?.fragment ?? ''}`)
      .replace('#include <emissivemap_fragment>', body);
  };
  // Sin esto Three.js cree que las paredes y el piso son el mismo material.
  mat.customProgramCacheKey = () => body;
  return mat;
}

const WINDOWS = /* glsl */ `
  float grime = noise(vPos.xz * 0.35 + vPos.y * 0.05);
  if (abs(vFace.y) < 0.5) {
    bool onX = abs(vFace.x) > 0.5;
    float u = onX ? vPos.z : vPos.x, up = vPos.y - ${LAND_TOP.toFixed(1)};
    vec2 size = vec2(${PANE.w.toFixed(1)}, ${PANE.h.toFixed(1)}), g = vec2(u, up) / size, id = floor(g), f = fract(g), w = fwidth(g);
    float far = clamp(max(w.x, w.y) * 1.6 - 0.15, 0.0, 1.0), style = floor(vC.x + 0.5), shop = step(id.y, 0.5);
    // La ventana dentro de su cuadro: oficinas, franjas, piedra, ladrillo y local.
    vec4 r = style < 0.5 ? vec4(0.09, 0.17, 0.91, 0.84) : style < 1.5 ? vec4(0.012, 0.30, 0.988, 0.86) : style < 2.5 ? vec4(0.26, 0.14, 0.74, 0.82) : vec4(0.23, 0.25, 0.77, 0.78);
    r = mix(r, vec4(0.035, 0.07, 0.965, 0.66), shop);
    vec2 mid = (r.xy + r.zw) * 0.5, half_ = (r.zw - r.xy) * 0.5, c = abs(f - mid), a = 1.0 - smoothstep(half_ - w, half_ + w, c);
    float pane = a.x * a.y, area = half_.x * half_.y * 4.0;

    // Muro
    vec3 wall = diffuseColor.rgb;
    if (style > 2.5) {
      vec2 b = vec2(u / 0.62, up / 0.2); b.x += floor(b.y) * 0.5;
      wall *= vec3(1.0, 0.9, 0.9) * (0.92 + 0.16 * hash(floor(b)) * (1.0 - far)) * (1.0 - 0.22 * max(stripe(b.x, 0.09), stripe(b.y, 0.16)));
    } else if (style > 1.5) {
      wall *= 1.08 - 0.3 * stripe(up / 0.925, 0.05);
      wall *= 1.0 + 0.16 * (1.0 - smoothstep(0.1, 0.13, abs(fract(g.x + 0.5) - 0.5)));
    } else if (style > 0.5) wall *= 0.82 + 0.3 * step(0.93, f.y) - 0.2 * stripe(g.x, 0.02);
    else wall *= 0.95 - 0.28 * max(stripe(g.x, 0.03), stripe(g.y, 0.03));
    wall *= 0.86 + 0.26 * grime * smoothstep(0.0, 30.0, up + 14.0);
    // Repisa clara abajo de la ventana y sombra arriba, para que se vea hundida.
    vec2 q = (f - mid) / half_;
    wall *= 1.0 + 0.3 * step(1.0, style) * (1.0 - shop) * step(abs(q.x), 1.12) * smoothstep(-1.22, -1.16, q.y) * step(q.y, -1.0) * (1.0 - far);
    float recess = smoothstep(0.7, 1.0, q.y) * 0.75 + smoothstep(0.86, 1.0, abs(q.x)) * 0.35;

    // Redondeado: una diferencia mínima entre puntos cambiaría el azar y saldría ruido.
    float side = floor(dot(vFace, vec3(3.0, 0.0, 7.0)) + 0.5) + floor(vC.y * 53.0);
    float unit = floor(id.x / 2.0);
    float on = mix(step(0.68, hash(id + side) * 0.75 + hash(vec2(id.y, side)) * 0.35), step(0.42, hash(vec2(unit, side + 3.0))), shop);
    float tone = mix(hash(id * 1.7 + side + 9.0), hash(vec2(unit * 1.7, side + 5.0)), shop);
    vec3 glow = mix(vec3(1.0, 0.50, 0.17), vec3(0.30, 0.36, 0.56), step(0.86, tone)) * (0.38 + tone * 0.8);
    glow *= mix(min(1.0, 0.48 / area), 0.55, shop);
    // La misma cuenta que core/glass.ts para encontrar la ventana en la tabla.
    vec4 A = floor(vA + 0.5), B = floor(vB + 0.5);
    float col = onX ? id.x - B.y + (vFace.x > 0.0 ? A.w : 0.0) : id.x - B.x + 2.0 * A.w + (vFace.z > 0.0 ? A.z : 0.0);
    float gone = step(0.5, texelFetch(uGlass, ivec2(A.x + col, A.y + id.y - B.z), 0).r);

    // Cuarto detrás del vidrio: se busca con qué pared topa la mirada.
    vec3 V = vPos - cameraPosition;
    vec3 d = vec3(onX ? V.z : V.x, V.y, abs(onX ? V.x : V.z) + 0.001);
    vec3 room = vec3(size.x, size.y, 4.2), p = vec3(f * size, 0.0);
    vec3 t = (mix(vec3(0.0), room, step(0.0, d)) - p) / (d + vec3(equal(d, vec3(0.0))) * 1e-4);
    float hit = min(t.x, min(t.y, t.z)); vec3 h = p + d * hit;
    float shade = hit == t.z ? 1.0 : hit == t.x ? 0.72 : d.y > 0.0 ? 1.35 : 0.34;
    if (hit == t.z) {
      float n = hash(id + side + 21.0);
      shade *= 1.0 - 0.72 * step(h.y, 0.7 + n * 1.1) * step(abs(h.x - 0.6 - n * 2.0), 0.35 + n * 0.8);
      shade *= 1.0 - 0.45 * step(1.9, h.y) * step(h.y, 2.7) * step(abs(h.x - 2.4 + n * 1.5), 0.45);
    }
    shade *= 1.25 - h.z * 0.12;
    float blind = hash(id * 2.3 + side) * (1.0 - shop);
    shade = mix(shade, 0.85 + 0.25 * stripe(up / 0.16, 0.3), step(0.62, blind) * step(1.0 - (blind - 0.62) * 2.6, (q.y + 1.0) * 0.5));
    shade = mix(shade, 0.85, clamp(far * 1.6, 0.0, 1.0));

    // Rota: queda el hueco oscuro, con picos de vidrio en la orilla.
    vec2 e = abs(q);
    float along = (e.x > e.y ? f.y : f.x + 7.0) * 9.0 + tone * 5.0, tooth = floor(along);
    float spike = (1.0 - abs(fract(along) * 2.0 - 1.0)) * hash(vec2(tooth, id.x + id.y * 7.0 + sign(e.x > e.y ? q.x : q.y)));
    float teeth = gone * pane * smoothstep(0.0, 0.04, max(e.x, e.y) - 0.97 + spike * 0.55) * (1.0 - far);
    on *= 1.0 - gone * 0.86;

    // Cada vidrio está puesto con una inclinación mínima distinta: por eso el reflejo cambia de uno a otro.
    vec3 n = normalize(vFace + (vec3(hash(id + 3.1), hash(id + 7.7), hash(id + 1.3)) - 0.5) * 0.05);
    float edge = 0.10 + 0.75 * pow(max(0.0, 1.0 - abs(dot(normalize(V), n))), 4.0);
    float cover = mix(pane, area, far);
    diffuseColor.rgb = mix(wall, vec3(0.02, 0.022, 0.045), cover * (0.9 + gone * 0.08));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.31, 0.46), teeth);
    roughnessFactor = mix(roughnessFactor, 0.35, cover * (1.0 - gone));
    totalEmissiveRadiance += mix(glow * on * pane * 0.42 * shade * (1.0 - recess * 0.7), vec3(0.9, 0.52, 0.27) * 0.052 * (1.0 - gone * 0.8), far);
    totalEmissiveRadiance += mirror(n) * edge * cover * (1.0 - gone) * (1.0 - on * 0.5) * (1.0 - recess * 0.6 * (1.0 - far));
    // Rótulo del local, sobre su vitrina.
    float store = floor(id.x / 2.0), has = shop * step(0.5, hash(vec2(store, side + 11.0)));
    vec2 s = vec2(fract(g.x / 2.0), f.y);
    float band = has * step(0.06, s.x) * step(s.x, 0.94) * smoothstep(0.735, 0.745, s.y) * (1.0 - smoothstep(0.9, 0.91, s.y));
    vec3 paint = 0.5 + 0.5 * cos(6.283 * (hash(vec2(store, side)) + vec3(0.0, 0.35, 0.6)));
    float letters = step(0.35, hash(vec2(floor(s.x * 26.0), store + side))) * step(0.2, s.x) * step(s.x, 0.8) * step(0.78, s.y) * step(s.y, 0.865) * (1.0 - far);
    diffuseColor.rgb = mix(diffuseColor.rgb, paint * 0.12, band);
    totalEmissiveRadiance += band * paint * (0.05 + letters * 0.75);
  } else {
    // Azotea: grava, juntas y manchas de agua.
    vec2 q = vPos.xz;
    diffuseColor.rgb = vec3(0.115, 0.108, 0.15) * (0.75 + 0.5 * noise(q * 0.22 + vC.y * 40.0)) * (0.93 + 0.14 * noise(q * 5.0));
    diffuseColor.rgb *= 1.0 - 0.25 * max(stripe(q.x / 4.0, 0.02), stripe(q.y / 4.0, 0.02));
  }`;

// Avenidas cada 100 metros con sus rayas y cruces; banquetas, plaza de anillos y malecón de ondas.
const GROUND = /* glsl */ `
  vec2 p = vPos.xz, ap = abs(p), w = fwidth(p) + 0.001;
  float calm = 1.0 - clamp(max(w.x, w.y) * 0.8, 0.0, 1.0);
  if (vFace.y > 0.5 && ap.x < ${HALF + 0.5}) {
    float side = max(ap.x, ap.y), town = 1.0 - smoothstep(286.0, 286.0 + max(w.x, w.y), side);
    vec2 q = mod(p + 50.0, 100.0) - 50.0, aq = abs(q);
    vec2 street = (1.0 - smoothstep(vec2(11.0), vec2(11.0) + w, aq)) * town;
    vec2 kerb = (1.0 - smoothstep(vec2(11.35), vec2(11.35) + w, aq)) * town;
    float road = max(street.x, street.y), cross = street.x * street.y, grain = noise(p * 0.16), fine = noise(p * 3.1);

    // Banqueta
    vec3 pave = vec3(0.135, 0.126, 0.168) * (0.84 + 0.3 * grain) * (0.96 + 0.08 * hash(floor(p / 2.5)) * calm);
    pave *= 1.0 - 0.3 * max(stripe(p.x / 2.5, 0.025), stripe(p.y / 2.5, 0.025));
    vec2 z = p - vec2(${PLAZA.x.toFixed(1)}, ${PLAZA.z.toFixed(1)}); float r = length(z);
    if (max(abs(z.x), abs(z.y)) < 35.0) {
      float ring = floor(r / 3.0), a = atan(z.y, z.x) / 6.2832 * (ring * 6.0 + 6.0);
      vec3 stone = mix(vec3(0.185, 0.165, 0.22), vec3(0.10, 0.09, 0.145), mod(ring, 2.0) * 0.8) * (0.85 + 0.25 * hash(vec2(floor(a), ring)) * calm + 0.15 * fine);
      stone *= 1.0 - 0.35 * max(stripe(r / 3.0, 0.03), stripe(a, 0.03));
      float star = smoothstep(0.0, 0.03, 0.36 - abs(fract(atan(z.y, z.x) / 6.2832 * 8.0) - 0.5) * (0.5 + r * 0.055)) * step(7.0, r) * step(r, 17.0);
      stone = mix(stone, vec3(0.33, 0.26, 0.30), star * 0.55);
      pave = mix(stone, pave, smoothstep(29.0, 29.0 + w.x, r));
    }

    // Asfalto con parches, tapas y charcos que reflejan el cielo
    vec3 tar = vec3(0.052, 0.051, 0.075) * (0.72 + 0.55 * grain + 0.22 * fine * calm);
    vec2 along = street.x > street.y ? p.yx : p.xy; float off = street.x > street.y ? q.x : q.y, run = street.x > street.y ? q.y : q.x;
    float far = step(17.5, abs(run)), line = 0.0;
    line += (1.0 - smoothstep(0.08, 0.08 + w.x, abs(abs(off) - 0.22))) * far;
    line += (1.0 - smoothstep(0.07, 0.07 + w.x, abs(abs(off) - 7.3))) * far * 0.6;
    line += (1.0 - smoothstep(0.09, 0.09 + w.x, abs(abs(off) - 3.8))) * far * step(0.55, fract(along.x / 7.0)) * 0.8;
    float zebra = step(12.4, abs(run)) * step(abs(run), 15.6) * step(0.5, fract(off / 1.5 + 0.25)) * step(abs(off), 10.4);
    line = max(line, zebra * 0.85) + step(16.4, abs(run)) * step(abs(run), 16.9) * step(abs(off), 10.4) * 0.8;
    vec3 ink = abs(off) < 0.5 && zebra < 0.5 ? vec3(0.72, 0.52, 0.22) : vec3(0.56, 0.54, 0.62);
    tar = mix(tar, ink, clamp(line, 0.0, 1.0) * (1.0 - cross) * calm * (0.65 + 0.35 * fine));
    vec2 lid = vec2(mod(along.x, 34.0) - 17.0, off - 2.0);
    tar *= 1.0 - 0.5 * step(length(lid), 0.45) * calm;

    // Malecón: ondas de piedra clara y oscura
    float s = ap.x > ap.y ? p.y : p.x, e = ${HALF.toFixed(1)} - side, v = e * 0.42 + sin(s * 0.3) * 0.75;
    float dark = smoothstep(-0.12, 0.12, sin(v * 6.2832) / max(1.0, fwidth(v) * 9.0));
    vec3 walk = mix(vec3(0.25, 0.225, 0.29), vec3(0.085, 0.075, 0.13), dark) * (0.88 + 0.2 * fine);
    walk = mix(walk, vec3(0.19, 0.17, 0.23), step(e, 1.5) + step(12.4, e));

    diffuseColor.rgb = mix(pave, vec3(0.22, 0.20, 0.25), max(kerb.x, kerb.y));
    diffuseColor.rgb = mix(diffuseColor.rgb, tar, road);
    diffuseColor.rgb = mix(walk, diffuseColor.rgb, town);
    float wet = smoothstep(0.52, 0.72, noise(p * 0.07 + 7.0) * 0.7 + grain * 0.3);
    vec3 V = normalize(vPos - cameraPosition);
    totalEmissiveRadiance += mirror(normalize(vec3((fine - 0.5) * 0.05, 1.0, (grain - 0.5) * 0.05))) * (0.03 + 0.8 * pow(max(0.0, 1.0 - abs(V.y)), 4.0)) * mix(0.16, 0.7, wet) * mix(0.35, 1.0, road);
  } else if (vFace.y > 0.5) {
    // Isla: pasto, tierra y un sendero del puente al faro
    float g = noise(p * 0.09), fine = noise(p * 2.3);
    vec3 grass = mix(vec3(0.055, 0.085, 0.09), vec3(0.10, 0.125, 0.12), g) * (0.75 + 0.5 * fine);
    float d = min(abs(p.y + sin(p.x * 0.09) * 1.5) - 2.4, length(p - vec2(${LIGHTHOUSE.x.toFixed(1)}, 0.0)) - 14.5);
    float rim = min(${70}.0 - ap.y, min(p.x - 520.0, 680.0 - p.x));
    vec3 dirt = vec3(0.27, 0.22, 0.27) * (0.8 + 0.35 * fine);
    diffuseColor.rgb = mix(dirt, grass, smoothstep(-0.4, 0.5, d + (fine - 0.5)));
    diffuseColor.rgb = mix(vec3(0.24, 0.21, 0.27) * (0.75 + 0.5 * fine), diffuseColor.rgb, smoothstep(1.0, 5.0, rim + g * 3.0));
  } else {
    // Muro del malecón: sillares, más oscuros donde los moja el mar
    float u = abs(vFace.x) > 0.5 ? p.y : p.x; vec2 b = vec2(u / 2.4, vPos.y / 0.9); b.x += floor(b.y) * 0.5;
    diffuseColor.rgb = vec3(0.21, 0.19, 0.26) * (0.8 + 0.35 * hash(floor(b))) * (1.0 - 0.4 * max(stripe(b.x, 0.03), stripe(b.y, 0.07))) * mix(0.4, 1.0, smoothstep(0.2, 1.1, vPos.y));
  }`;

const BRIDGE_PAINT = /* glsl */ `
  // Tablero con carriles arriba; lo demás, placas remachadas.
  if (vFace.y > 0.5 && abs(vPos.y - 26.0) < 0.2) {
    float z = abs(vPos.z), w = fwidth(vPos.z) + 0.001;
    float line = (1.0 - smoothstep(0.08, 0.08 + w, abs(z - 0.25))) + (1.0 - smoothstep(0.08, 0.08 + w, abs(z - 7.6))) + (1.0 - smoothstep(0.08, 0.08 + w, abs(z - 3.9))) * step(0.5, fract(vPos.x / 7.0));
    diffuseColor.rgb = vec3(0.06, 0.057, 0.085) * (0.7 + 0.6 * noise(vPos.xz * 0.2)) + vec3(0.42, 0.38, 0.42) * line;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.18, 0.24), step(8.6, z));
  } else {
    float u = abs(vFace.x) > 0.5 ? vPos.z : vPos.x;
    diffuseColor.rgb *= (0.85 + 0.25 * noise(vec2(u, vPos.y) * 0.4)) * (1.0 - 0.3 * max(stripe(vPos.y / 4.0, 0.03), stripe(u / 3.0, 0.02)));
  }`;

export interface City { group: THREE.Group; glassChanged(): void }

/** Un cubo por caja, estirado a su medida. */
export function boxes(list: readonly Block[], mat: THREE.Material, shape: THREE.BufferGeometry, tint: (b: Block) => string): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(shape, mat, list.length), m = new THREE.Matrix4(), color = new THREE.Color();
  list.forEach((b, i) => {
    m.makeScale(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z);
    m.setPosition((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2);
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, color.set(tint(b)));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

const WALLS = [['#4a4666', '#3e4263', '#474d70'], ['#4d4a68', '#56506e', '#3b3f5e'], ['#6d6079', '#5f5872', '#756272'], ['#5c4350', '#544056', '#63494f']];
export const wallTint = (style: number, tint: number): string => WALLS[style][Math.floor(tint * 3) % 3];

export function makeCity(blocks: readonly Block[], glass: Glass): City {
  const group = new THREE.Group(), cube = new THREE.BoxGeometry(1, 1, 1);
  const table = new THREE.DataTexture(glass.data, glass.width, glass.height, THREE.RedFormat, THREE.UnsignedByteType);
  table.unpackAlignment = 1;
  table.needsUpdate = true;
  const buildings = blocks.filter((b) => b.kind === 'building'), towers = cube.clone(), slots = glass.slots;
  const give = (name: string, size: number, values: number[]) => towers.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(values), size));
  give('aA', 4, slots.flatMap((s) => [s.ox, s.oy, s.nx, s.nz]));
  give('aB', 4, slots.flatMap((s) => [s.cx, s.cz, s.cy, s.ny]));
  give('aC', 2, buildings.flatMap((b) => [b.style, b.tint]));
  group.add(
    boxes(buildings, drawn({ roughness: 0.8, metalness: 0.05 }, WINDOWS, {
      vertex: 'attribute vec4 aA, aB; attribute vec2 aC; varying vec4 vA, vB; varying vec2 vC;', main: 'vA = aA; vB = aB; vC = aC;',
      fragment: 'uniform sampler2D uGlass; varying vec4 vA, vB; varying vec2 vC;', uniforms: { uGlass: { value: table } },
    }), towers, (b) => wallTint(b.style, b.tint)),
    boxes(blocks.filter((b) => b.kind === 'land'), drawn({ roughness: 0.92 }, GROUND), cube, () => '#ffffff'),
    boxes(blocks.filter((b) => b.kind === 'bridge'), drawn({ roughness: 0.6, metalness: 0.25 }, BRIDGE_PAINT), cube, () => '#8d4a52'),
    lamps(blocks),
  );
  return { group, glassChanged: () => { table.needsUpdate = true; } };
}

/** Luces fijas del malecón y balizas en las azoteas altas. Los faroles son objetos sueltos. */
function lamps(blocks: readonly Block[]): THREE.Points {
  const pos: number[] = [], col: number[] = [];
  const put = (x: number, y: number, z: number, c: [number, number, number]) => { pos.push(x, y, z); col.push(...c); };
  const warm: [number, number, number] = [1.5, 0.8, 0.32], red: [number, number, number] = [2, 0.18, 0.15];
  for (let t = -HALF + 6; t < HALF; t += 12) for (const e of [-HALF + 0.4, HALF - 0.4]) { put(t, LAND_TOP + 1.35, e, warm); put(e, LAND_TOP + 1.35, t, warm); }
  for (const b of blocks) if (b.kind === 'building' && b.max.y > 70) for (const [x, z] of [[b.min.x, b.min.z], [b.max.x, b.max.z]]) put(x, b.max.y + 1.3, z, red);
  return glowPoints(pos, col);
}
