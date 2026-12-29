import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FLIGHT, springOf, type Flight, type Input } from '../core/flight';
import { clamp, length, smooth, type Vec } from '../core/vec';
import type { Look } from '../heroes/looks';
import { Cape } from './cape';
import { edge } from './edge';

/** Ángulos en radianes. Brazos y piernas: adelante, hacia afuera, codo o rodilla. */
export interface Pose {
  pitch: number; drop: number; torso: number; head: number;
  armR: Limb; armL: Limb; legR: Limb; legL: Limb;
}
type Limb = [number, number, number];

const POSES = {
  stand: { pitch: 0, drop: 0, torso: 0, head: 0, armR: [0, 0.16, 0.2], armL: [0, 0.16, 0.2], legR: [0.04, 0.07, -0.04], legL: [-0.04, 0.07, -0.04] },
  hover: { pitch: -0.1, drop: 0, torso: -0.05, head: 0.05, armR: [-0.05, 0.42, 0.45], armL: [0.05, 0.42, 0.4], legR: [0.5, 0.06, -0.95], legL: [-0.08, 0.05, -0.2] },
  fly: { pitch: -1.08, drop: 0, torso: 0.05, head: 0.8, armR: [-0.4, 0.34, 0.12], armL: [-0.4, 0.34, 0.12], legR: [-0.02, 0.06, -0.12], legL: [-0.12, 0.06, -0.3] },
  max: { pitch: -1.46, drop: 0, torso: 0.06, head: 1.0, armR: [3.02, 0.04, 0], armL: [-0.12, 0.16, 0.12], legR: [-0.06, 0.03, -0.03], legL: [-0.02, 0.03, -0.1] },
  brake: { pitch: 0.55, drop: 0, torso: 0.1, head: -0.35, armR: [0.7, 1.05, 0.35], armL: [0.7, 1.05, 0.35], legR: [0.95, 0.16, -0.8], legL: [0.6, 0.16, -0.45] },
  kneel: { pitch: -0.3, drop: -0.42, torso: -0.35, head: 0.1, armR: [1.0, 0.05, 0.05], armL: [-0.6, 0.75, 0.5], legR: [0.1, 0.12, -1.6], legL: [1.65, 0.14, -1.5] },
  stun: { pitch: 0.75, drop: 0, torso: 0.2, head: -0.3, armR: [0.9, 0.8, 0.3], armL: [1.2, 0.6, 0.4], legR: [0.8, 0.25, -0.4], legL: [1.0, 0.1, -0.7] },
  charge: { pitch: -0.12, drop: 0, torso: -0.42, head: -0.15, armR: [0.95, -0.42, 1.95], armL: [0.95, -0.42, 1.95], legR: [1.05, 0.05, -1.5], legL: [0.7, 0.05, -1.25] },
  burst: { pitch: 0.1, drop: 0, torso: 0.32, head: 0.25, armR: [-0.35, 1.45, 0.08], armL: [-0.35, 1.45, 0.08], legR: [-0.1, 0.24, -0.25], legL: [-0.3, 0.2, -0.45] },
  crouch: { pitch: 0, drop: -0.24, torso: -0.5, head: 0.4, armR: [-0.95, 0.35, 0.35], armL: [-0.95, 0.35, 0.35], legR: [0.98, 0.14, -1.52], legL: [0.92, 0.14, -1.46] },
  leap: { pitch: -0.12, drop: 0, torso: -0.12, head: 0.1, armR: [-0.7, 0.35, 0.7], armL: [1.3, 0.3, 0.8], legR: [1.35, 0.08, -1.5], legL: [-0.35, 0.06, -0.5] },
  slam: { pitch: -0.3, drop: 0, torso: -0.2, head: -0.1, armR: [2.5, 0.35, 0.9], armL: [-0.5, 0.95, 0.4], legR: [0.35, 0.14, -1.25], legL: [1.25, 0.16, -1.35] },
  fall: { pitch: -0.05, drop: 0, torso: 0.08, head: -0.15, armR: [0.3, 1.25, 0.35], armL: [0.1, 1.15, 0.45], legR: [0.55, 0.12, -0.8], legL: [0.1, 0.12, -0.45] },
} satisfies Record<string, Pose>;
type LimbKey = 'armR' | 'armL' | 'legR' | 'legL';

const mixLimb = (a: Limb, b: Limb, t: number): Limb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mixPose = (a: Pose, b: Pose, t: number): Pose => ({
  pitch: a.pitch + (b.pitch - a.pitch) * t, drop: a.drop + (b.drop - a.drop) * t,
  torso: a.torso + (b.torso - a.torso) * t, head: a.head + (b.head - a.head) * t,
  armR: mixLimb(a.armR, b.armR, t), armL: mixLimb(a.armL, b.armL, t), legR: mixLimb(a.legR, b.legR, t), legL: mixLimb(a.legL, b.legL, t),
});
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

function paint(p: { color: string; rough: number; metal: number }, rim: string): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: p.color, roughness: p.rough, metalness: p.metal });
  edge(mat, rim, 0.5);
  return mat;
}

/** Un héroe: piezas rígidas unidas por articulaciones, y su capa. */
export class HeroFigure {
  readonly group = new THREE.Group();
  bank = 0;
  /** Segundos que faltan del gesto de soltar la onda. */
  burst = 0;
  /** Hacia dónde apunta el rayo; null si no lo usa. */
  aim: { yaw: number; pitch: number } | null = null;
  private aiming = 0;
  private aimPitch = 0;
  private readonly body = new THREE.Group();
  private readonly torso: THREE.Object3D;
  private readonly head: THREE.Object3D;
  private readonly limbs: Record<LimbKey, { root: THREE.Object3D; joint: THREE.Object3D; side: number }>;
  private readonly glow: THREE.MeshStandardMaterial;
  private readonly cape: Cape;
  private readonly poses: Record<keyof typeof POSES, Pose>;
  private pose: Pose = POSES.hover;
  private yaw = 0;
  private pitch = 0;
  private stride = 0;
  private pace = 0;
  private push = 0;
  private fresh = true;

  static async load(look: Look): Promise<HeroFigure> {
    const bytes = Uint8Array.from(atob(look.glb.slice(look.glb.indexOf(',') + 1)), (c) => c.charCodeAt(0));
    return new HeroFigure(look, (await new GLTFLoader().parseAsync(bytes.buffer, '')).scene);
  }

  private constructor(readonly look: Look, model: THREE.Object3D) {
    this.poses = { ...POSES, ...look.poses };
    this.glow = new THREE.MeshStandardMaterial({ color: '#0c0610', emissive: look.glow, emissiveIntensity: 2 });
    const mats: Record<string, THREE.Material> = {
      armor: paint(look.paint.armor, look.rim), dark: paint(look.paint.dark, look.rim), accent: paint(look.paint.accent, look.rim),
      glow: this.glow, core: new THREE.MeshBasicMaterial({ color: new THREE.Color(look.glow).lerp(new THREE.Color('#ffffff'), 0.7).multiplyScalar(2) }),
      void: new THREE.MeshBasicMaterial({ color: '#030208' }),
    };
    model.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.material = mats[(o.material as THREE.Material).name] ?? mats.dark;
      o.castShadow = o.receiveShadow = true;
    });
    const node = (name: string): THREE.Object3D => {
      const o = model.getObjectByName(name);
      if (!o) throw new Error(`Al modelo le falta la pieza ${name}`);
      return o;
    };
    const limb = (key: LimbKey) => ({ root: node(key), joint: node(`${key}2`), side: key.endsWith('R') ? 1 : -1 });
    this.limbs = { armR: limb('armR'), armL: limb('armL'), legR: limb('legR'), legL: limb('legL') };
    this.torso = node('torso');
    this.head = node('head');
    this.body.add(this.torso, this.limbs.legR.root, this.limbs.legL.root);
    this.cape = new Cape(look.cape, look.rim);
    this.group.add(this.body, this.cape.group);
  }

  /** Punta de una mano o de un pie, en el mundo. */
  tip(which: LimbKey, out: THREE.Vector3): THREE.Vector3 {
    return this.limbs[which].joint.localToWorld(out.set(0, -0.4, 0));
  }

  /** De dónde sale el rayo: una mano, o entre las dos. */
  muzzle(out: THREE.Vector3): THREE.Vector3 {
    this.tip('armR', out);
    return this.look.beam === 'both' ? out.lerp(this.tip('armL', new THREE.Vector3()), 0.5) : out;
  }

  reset(): void { this.fresh = true; }

  /** Toma la postura del héroe anterior, para que el cambio no dé un salto. */
  follow(other: HeroFigure): void {
    this.fresh = true;
    this.bank = other.bank;
    this.pose = other.pose;
    this.yaw = other.yaw;
    this.pitch = other.pitch;
    this.taken = true;
  }
  private taken = false;

  update(f: Flight, pos: Vec, input: Input, charge: number, dt: number, time: number): void {
    const speed = length(f.vel), flat = Math.hypot(f.vel.x, f.vel.z);
    const ease = (rate: number) => 1 - Math.exp(-rate * dt);
    this.group.position.set(pos.x, pos.y, pos.z);

    // Hacia dónde apunta: despacio, a donde miras; rápido, a donde vas.
    const walking = f.mode === 'ground', foot = walking || f.mode === 'jump';
    const goes = foot ? flat > 1 : f.mode !== 'hover' && speed > 14 && !f.braking;
    if (this.aim) this.aimPitch = this.aim.pitch;
    this.aiming += (+(this.aim !== null) - this.aiming) * ease(this.aim ? 26 : 9);
    const wantYaw = this.aim && f.stun <= 0 ? this.aim.yaw : goes && flat > 1 ? Math.atan2(-f.vel.x, -f.vel.z) : f.stun > 0 ? this.yaw : input.yaw;
    const wantPitch = goes && !foot ? Math.asin(clamp(f.vel.y / speed, -0.99, 0.99)) : 0;
    const turn = wrap(wantYaw - this.yaw);
    if (this.fresh && !this.taken) { this.yaw = wantYaw; this.pitch = 0; this.bank = 0; }
    this.yaw += turn * ease(12);
    this.pitch += (wantPitch - this.pitch) * ease(f.ram > 0 ? 40 : 12);
    const lean = foot ? clamp(turn * 1.6 * (flat / 70), -0.4, 0.4) : clamp(turn * 3.2 + (+input.left - +input.right) * 0.45, -1.15, 1.15);
    this.bank += (lean - this.bank) * ease(6);

    const spring = Math.sqrt(springOf(f));
    let want: Pose;
    if (f.stun > 0) want = this.poses.stun;
    else if (walking && f.kneel > 0.12) want = this.poses.kneel;
    else if (walking) {
      // Al cargar el salto se agacha; corriendo, menos, para no perder el paso.
      const run = this.runPose(flat, dt);
      want = { ...mixPose(run, this.poses.crouch, spring * (1 - 0.62 * clamp(flat / 14))), pitch: run.pitch };
    }
    else if (f.mode === 'jump') {
      want = mixPose(this.poses.leap, this.poses.fall, smooth((4 - f.vel.y) / 16));
      // Cae de alto: puño arriba, listo para pegar en el suelo.
      want = mixPose(want, this.poses.slam, smooth((-f.vel.y - 40) / 30));
    }
    else if (f.braking) want = this.poses.brake;
    else if (f.mode === 'dive' || f.ram > 0) want = this.poses.max;
    else {
      want = mixPose(this.poses.hover, this.poses.fly, f.mode === 'fly' ? smooth((speed - 8) / 26) : 0);
      want = mixPose(want, this.poses.max, smooth((speed - 95) / 90));
    }
    this.burst = Math.max(0, this.burst - dt);
    if (f.stun <= 0 && f.kneel <= 0.12 && (charge > 0 || this.burst > 0)) {
      const act = this.burst > 0 ? this.poses.burst : this.poses.charge, k = this.burst > 0 ? 1 : smooth(charge * 4);
      // Volando rápido solo mueve los brazos; quieto, todo el cuerpo.
      const all = walking ? 0 : k * (1 - smooth(speed / 45)), mixed = mixPose(want, act, all);
      want = { ...mixed, torso: want.torso + (act.torso - want.torso) * k, armR: mixLimb(want.armR, act.armR, k), armL: mixLimb(want.armL, act.armL, k) };
    }
    this.pose = this.fresh && !this.taken ? want : mixPose(this.pose, want, ease(f.ram > 0 || f.kneel > 0.5 || f.lift > 0 || f.stun > 0.4 || this.burst > 0.3 ? 28 : 9));
    const p = this.pose, still = 1 - smooth(speed / 30), breath = Math.sin(time * 1.7) * still;

    this.body.rotation.set(this.pitch, this.yaw, this.bank, 'YXZ');
    this.body.rotateX(p.pitch + breath * 0.02);
    this.body.position.y = p.drop + (walking ? 0 : breath * 0.07);
    this.torso.rotation.x = p.torso + breath * 0.02;
    this.head.rotation.x = p.head;
    for (const key of ['armR', 'armL', 'legR', 'legL'] as const) {
      const { root, joint, side } = this.limbs[key], [x, z, bend] = p[key];
      root.rotation.set(x + breath * 0.04, 0, side * (z + (key[0] === 'a' ? breath * 0.03 : 0)));
      joint.rotation.x = bend;
    }
    if (this.aiming > 0.01) {
      // El brazo compensa la inclinación del cuerpo, para que siempre señale al blanco.
      const reach = Math.PI / 2 + this.aimPitch - (this.pitch + p.pitch + this.torso.rotation.x);
      for (const key of this.look.beam === 'both' ? (['armR', 'armL'] as const) : (['armR'] as const)) {
        const { root, joint, side } = this.limbs[key];
        root.rotation.x += (reach - root.rotation.x) * this.aiming;
        root.rotation.z += (side * (this.look.beam === 'both' ? -0.16 : -0.03) - root.rotation.z) * this.aiming;
        joint.rotation.x *= 1 - this.aiming;
      }
    }
    // El brillo dice cuánta fuerza llevas.
    this.glow.emissiveIntensity = 1.3 + smooth(speed / FLIGHT.max) * 9 + charge * charge * 14 + spring * 7 + this.burst * 20 + this.aiming * 1.2 + (speed > FLIGHT.boom ? Math.sin(time * 40) * 0.8 : 0);

    this.group.updateMatrixWorld(true);
    const local = this.torso.matrixWorld.clone();
    local.elements[12] -= pos.x; local.elements[13] -= pos.y; local.elements[14] -= pos.z;
    const vel = new THREE.Vector3(f.vel.x, f.vel.y, f.vel.z);
    if (this.fresh) this.cape.reset(local, vel);
    this.cape.update(local, vel, dt);
    this.fresh = this.taken = false;
  }

  private runPose(flat: number, dt: number): Pose {
    // Se inclina con la velocidad y otro poco mientras acelera; al frenar se echa hacia atrás.
    const gain = clamp((flat - this.pace) / Math.max(dt, 1e-3) / 15, -1.5, 1);
    this.pace = flat;
    this.push += (gain * clamp(flat / 10) - this.push) * (1 - Math.exp(-7 * dt));
    const lean = 0.05 * clamp(flat / 7) + 0.33 * smooth(flat / 45) + 0.2 * this.push;
    this.stride += dt * Math.min(25, 3.5 + flat * 0.62);
    const k = clamp(flat / 7), fast = clamp((flat - 7) / 13), s = Math.sin(this.stride) * k * (0.6 + fast * 0.5);
    const c = Math.cos(this.stride) * k;
    const b = this.poses.stand;
    return {
      ...b, pitch: -lean, torso: -lean * 0.55, head: lean * 1.1, drop: Math.abs(c) * 0.04,
      armR: [-s, 0.14, 0.3 + k * 0.9], armL: [s, 0.14, 0.3 + k * 0.9],
      // Las piernas compensan parte de la inclinación, o los pies quedarían atrás.
      legR: [s + lean * 0.7, 0.05, -0.1 - Math.max(0, -c) * (0.7 + fast)], legL: [-s + lean * 0.7, 0.05, -0.1 - Math.max(0, c) * (0.7 + fast)],
    };
  }
}
