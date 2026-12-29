import * as THREE from 'three';
import { clamp } from '../core/vec';
import { edge } from './edge';

const ROWS = 11, DT = 1 / 120;
export interface CapeShape {
  /** Medio ancho, altura y fondo de donde cuelga, y cuánto rodea los hombros. */
  half: number; y: number; z: number; curl: number;
  /** Hasta dónde llega la espalda, para no atravesarla. */
  back: number;
  /** Cuánto se abre hacia abajo y qué tanto ondea. */
  spread: number; flutter: number;
  /** Largo de cada tira: la orilla rasgada. Hay una columna de tela por cada una. */
  lengths: number[];
  /** Después de estas columnas la tela está cortada, a partir de `cutRow`. */
  cuts: number[]; cutRow: number;
  outside: string; inside: string;
  /** Por cuánto se multiplica el color hacia las puntas. */
  tip: [number, number, number];
}

/**
 * Tela de puntos unidos. Se calcula alrededor del héroe y no en el mundo: a 250 m/s,
 * lo que le importa es el viento que recibe.
 */
export class Cape {
  readonly group = new THREE.Group();
  private readonly p: THREE.Vector3[] = [];
  private readonly old: THREE.Vector3[] = [];
  private readonly geo = new THREE.BufferGeometry();
  private rest = 0;
  private time = 0;
  private readonly last = new THREE.Vector3();

  private readonly cols: number;

  constructor(private readonly shape: CapeShape, rim: string) {
    const COLS = (this.cols = shape.lengths.length);
    for (let i = 0; i < COLS * ROWS; i++) { this.p.push(new THREE.Vector3()); this.old.push(new THREE.Vector3()); }
    const index: number[] = [];
    for (let r = 0; r < ROWS - 1; r++) for (let c = 0; c < COLS - 1; c++) {
      if (this.torn(r + 1, c)) continue;
      const a = r * COLS + c, b = a + 1, d = a + COLS, e = d + 1;
      index.push(a, d, b, b, d, e);
    }
    this.geo.setIndex(index);
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COLS * ROWS * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const color = new Float32Array(COLS * ROWS * 3);
    for (let i = 0; i < COLS * ROWS; i++) for (let k = 0; k < 3; k++) color[i * 3 + k] = 1 + (shape.tip[k] - 1) * (Math.floor(i / COLS) / (ROWS - 1)) ** 1.5;
    this.geo.setAttribute('color', new THREE.BufferAttribute(color, 3));
    const outside = new THREE.MeshStandardMaterial({ color: shape.outside, roughness: 0.85, side: THREE.FrontSide, vertexColors: true });
    const inside = new THREE.MeshStandardMaterial({ color: shape.inside, roughness: 0.75, side: THREE.BackSide, vertexColors: true });
    edge(outside, rim, 0.3);
    edge(inside, rim, 0.12);
    for (const mat of [outside, inside]) {
      const mesh = new THREE.Mesh(this.geo, mat);
      mesh.frustumCulled = false;
      mesh.castShadow = mat === outside;
      this.group.add(mesh);
    }
  }

  private torn(r: number, c: number): boolean { return r >= this.shape.cutRow && this.shape.cuts.includes(c); }

  private anchor(c: number, body: THREE.Matrix4, out: THREE.Vector3): THREE.Vector3 {
    const t = (c / (this.cols - 1)) * 2 - 1, s = this.shape;
    return out.set(t * s.half, s.y - Math.abs(t) * 0.02, s.z - t * t * s.curl).applyMatrix4(body);
  }

  /** Coloca la capa colgando, sin inercia. */
  reset(body: THREE.Matrix4, vel: THREE.Vector3): void {
    const COLS = this.cols, LENGTHS = this.shape.lengths;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c;
      this.anchor(c, body, this.p[i]);
      this.p[i].y -= (r / (ROWS - 1)) * LENGTHS[c];
      this.old[i].copy(this.p[i]);
    }
    // Se acomoda antes de mostrarse; si no, la tela salta hacia arriba al desdoblarse.
    const still = new THREE.Vector3();
    this.last.copy(still);
    for (let i = 0; i < 40; i++) {
      this.update(body, still, 0.05);
      this.old.forEach((o, k) => o.copy(this.p[k]));
    }
    this.last.copy(vel);
  }

  /** `body` ubica el torso respecto al héroe, con los ejes del mundo. */
  update(body: THREE.Matrix4, vel: THREE.Vector3, dt: number): void {
    const COLS = this.cols, { lengths: LENGTHS, spread, back, half } = this.shape, gap = (2 * half) / (COLS - 1);
    this.rest = Math.min(this.rest + dt, 0.05);
    const inverse = body.clone().invert();
    // Solo cayendo de pie se le levanta.
    const top = this.shape.y + 0.12 + clamp((-vel.y - 12) / 40) * 1.6;
    const speed = vel.length();
    // Con el viento real apuntaría derecho a la cámara y no se vería: así cae un poco y se luce.
    const wind = vel.clone().multiplyScalar(-0.19);
    // Cayendo de pie se va hacia atrás; recta hacia arriba parecería tabla.
    if (vel.y < 0) wind.addScaledVector(new THREE.Vector3().setFromMatrixColumn(body, 2), -vel.y * 0.13);
    // Al frenar o acelerar, la tela sigue con lo que traía.
    const pull = this.last.clone().sub(vel).multiplyScalar(0.45 / Math.max(dt, 1e-3)).clampLength(0, 75);
    this.last.copy(vel);
    const move = new THREE.Vector3(), tmp = new THREE.Vector3(), d = new THREE.Vector3();
    while (this.rest >= DT) {
      this.rest -= DT;
      this.time += DT;
      const flap = (1.2 + clamp(speed / 250) * 34) * this.shape.flutter;
      for (let r = 1; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        const i = r * COLS + c, p = this.p[i], o = this.old[i];
        move.subVectors(p, o);
        const phase = this.time * (3 + speed * 0.11) - r * 0.85 + c * 0.5;
        const gust = Math.sin(phase) * flap * (r / ROWS);
        const k = 2.6 * DT;
        o.copy(p);
        p.x += move.x * (1 - k) + (wind.x * 2.6 + pull.x + Math.cos(phase * 0.7) * flap * 0.35) * DT * DT;
        p.y += move.y * (1 - k) + (wind.y * 2.6 + pull.y - 9 + gust) * DT * DT;
        p.z += move.z * (1 - k) + (wind.z * 2.6 + pull.z + gust * 0.3) * DT * DT;
      }
      for (let c = 0; c < COLS; c++) { this.anchor(c, body, this.p[c]); this.old[c].copy(this.p[c]); }
      for (let pass = 0; pass < 7; pass++) {
        for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
          const i = r * COLS + c;
          if (r > 0) this.link(i - COLS, i, LENGTHS[c] / (ROWS - 1), r === 1, d);
          if (c > 0 && r > 0 && !this.torn(r, c - 1)) this.link(i - 1, i, gap * (1 + (r / ROWS) * spread), false, d);
        }
      }
      // No atraviesa la espalda; por los lados sí puede pasar hacia delante al frenar.
      for (let i = COLS; i < this.p.length; i++) {
        tmp.copy(this.p[i]).applyMatrix4(inverse);
        // Un tirón brusco no se la echa sobre la cabeza.
        const over = tmp.y > top;
        if (over) { tmp.y = top; tmp.z = Math.max(tmp.z, back); }
        if (Math.abs(tmp.x) < half + 0.03 && tmp.y < 0.75 && tmp.y > -0.95 && tmp.z < back && tmp.z > -0.5) this.p[i].copy(tmp.setZ(back).applyMatrix4(body));
        else if (over) this.p[i].copy(tmp.applyMatrix4(body));
      }
    }
    const pos = this.geo.getAttribute('position') as THREE.BufferAttribute;
    this.p.forEach((v, i) => pos.setXYZ(i, v.x, v.y, v.z));
    pos.needsUpdate = true;
    this.geo.computeVertexNormals();
  }

  private link(a: number, b: number, want: number, fixed: boolean, d: THREE.Vector3): void {
    d.subVectors(this.p[b], this.p[a]);
    const l = d.length() || 1e-6;
    d.multiplyScalar((l - want) / l);
    if (fixed) this.p[b].sub(d);
    else { this.p[a].addScaledVector(d, 0.5); this.p[b].addScaledVector(d, -0.5); }
  }
}
