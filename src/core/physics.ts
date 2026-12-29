import RAPIER from '@dimforge/rapier3d-compat';
import { toSegment } from './beam';
import { FLOAT, HALF_SIZE, type Prop, type PropKind } from './props';
import { add, clamp, length, norm, scale, type Vec } from './vec';
import { kickAt, type Wave } from './wave';
import { SEA, type Box } from './world';

/** Hay que esperarla una vez antes de crear la física. */
export const startPhysics = (): Promise<void> => RAPIER.init();

export interface Turn { x: number; y: number; z: number; w: number }
export interface Item {
  readonly prop: Prop; readonly body: RAPIER.RigidBody;
  /** Su lugar, ya asentado. */
  home: Vec; homeTurn: Turn;
  /** Dónde está y dónde estaba un paso antes, para dibujar entre ambos. */
  pos: Vec; turn: Turn; lastPos: Vec; lastTurn: Turn;
  vel: Vec;
  /** Ya se movió alguna vez: un poste así se apaga. */
  loose: boolean;
  /** Se hundió: no se dibuja ni se calcula. */
  gone: boolean;
  wet: boolean; rest: number;
  /** Segundos que le quedan como proyectil: al pegar, rompe lo que haya alrededor. */
  hot: number;
}
export interface Bump { type: 'bump' | 'splash'; pos: Vec; strength: number; kind: PropKind; hard?: boolean }

/** Qué tan fácil sale volando cada cosa. */
const EASE: Record<PropKind, number> = { car: 0.8, post: 0.75, bench: 1.1, crate: 1.25, boat: 0.75 };
const REACH: Record<PropKind, number> = { car: 2, post: 1.1, bench: 1.6, crate: 1.5, boat: 2.6 };
const TOP = 75;

const turnOf = (p: Prop): Turn => ({ x: 0, y: Math.sin(p.yaw / 2), z: 0, w: Math.cos(p.yaw / 2) });
const spin = (k: number): Vec => ({ x: (Math.random() - 0.5) * k, y: (Math.random() - 0.5) * k, z: (Math.random() - 0.5) * k });

/** Los objetos sueltos del barrio. El héroe no choca con ellos: se los lleva por delante. */
export class Physics {
  readonly items: Item[];
  /** Lo que chocó en el último paso, para darle sonido y polvo. */
  bumps: Bump[] = [];
  awake = 0;
  private readonly world = new RAPIER.World({ x: 0, y: -14, z: 0 });
  private readonly byHandle = new Map<number, Item>();

  constructor(blocks: readonly Box[], props: readonly Prop[]) {
    this.world.timestep = 1 / 60;
    for (const b of blocks) {
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid((b.max.x - b.min.x) / 2, (b.max.y - b.min.y) / 2, (b.max.z - b.min.z) / 2)
          .setTranslation((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2).setFriction(0.8),
      );
    }
    this.items = props.map((prop) => {
      const h = HALF_SIZE[prop.kind], turn = turnOf(prop);
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic().setTranslation(prop.pos.x, prop.pos.y, prop.pos.z).setRotation(turn)
          .setLinearDamping(0.1).setAngularDamping(0.5).setSleeping(true),
      );
      const shape = (c: RAPIER.ColliderDesc) => this.world.createCollider(c.setFriction(0.6).setRestitution(0.28), body);
      if (prop.kind === 'post') {
        shape(RAPIER.ColliderDesc.cuboid(0.08, h.y, 0.08));
        shape(RAPIER.ColliderDesc.cuboid(h.x, 0.12, h.z).setTranslation(0, 0.12 - h.y, 0));
      } else shape(RAPIER.ColliderDesc.cuboid(h.x, h.y, h.z).setDensity(prop.kind === 'car' ? 0.6 : 0.4));
      const item: Item = {
        prop, body, home: { ...prop.pos }, homeTurn: turn, pos: { ...prop.pos }, turn, lastPos: { ...prop.pos }, lastTurn: turn,
        vel: { x: 0, y: 0, z: 0 }, loose: false, gone: false, wet: false, rest: 0, hot: 0,
      };
      this.byHandle.set(body.handle, item);
      return item;
    });
    // Al nacer se acomodan unos milímetros. Se hace aquí, para que en el juego ya estén dormidos.
    for (let i = 0; i < 240 && (i < 2 || this.awake > 0); i++) this.step();
    for (const i of this.items) {
      i.home = i.lastPos = i.pos;
      i.homeTurn = i.lastTurn = i.turn;
      i.loose = i.wet = false;
    }
    this.bumps = [];
  }

  step(): void {
    this.bumps = [];
    for (const i of this.items) { i.lastPos = i.pos; i.lastTurn = i.turn; i.rest = Math.max(0, i.rest - 1 / 60); }
    this.world.step();
    const active: Item[] = [];
    this.world.forEachActiveRigidBody((b) => { const i = this.byHandle.get(b.handle); if (i && !b.isSleeping()) active.push(i); });
    this.awake = active.length;
    for (const i of active) {
      const v = i.body.linvel();
      i.pos = { ...i.body.translation() };
      i.turn = { ...i.body.rotation() };
      const jolt = length(add(v, i.vel, -1));
      i.vel = { x: v.x, y: v.y, z: v.z };
      if (length(add(i.pos, i.home, -1)) > 0.12) i.loose = true;
      i.hot = Math.max(0, i.hot - 1 / 60);
      const hard = i.hot > 0 && jolt > 12;
      if (hard) i.hot = 0;
      if (jolt > 5) this.bumps.push({ type: 'bump', pos: i.pos, strength: clamp(jolt / 40), kind: i.prop.kind, hard });
      if (i.pos.y - HALF_SIZE[i.prop.kind].y * 0.5 < SEA) this.swim(i);
    }
  }

  private swim(i: Item): void {
    if (!i.wet) {
      i.wet = true;
      if (i.vel.y < -4) this.bumps.push({ type: 'splash', pos: { x: i.pos.x, y: SEA, z: i.pos.z }, strength: clamp(-i.vel.y / 40), kind: i.prop.kind });
    }
    const v = i.vel, w = i.body.angvel();
    if (i.prop.kind !== 'boat') {
      if (i.pos.y < -4) { i.gone = true; i.body.setEnabled(false); return; }
      i.body.setLinvel({ x: v.x * 0.93, y: Math.max(-3, v.y * 0.9), z: v.z * 0.93 }, false);
      return;
    }
    // Resorte hacia la línea de flotación, y otro que lo endereza.
    const q = i.turn, up = { x: 2 * (q.x * q.y - q.w * q.z), y: 1 - 2 * (q.x * q.x + q.z * q.z), z: 2 * (q.y * q.z + q.w * q.x) };
    const vy = (v.y + (14 + (SEA + FLOAT - i.pos.y) * 30) / 60) * 0.95;
    const turn = { x: (w.x - up.z * 0.35) * 0.95, y: w.y * 0.97, z: (w.z + up.x * 0.35) * 0.95 };
    i.body.setLinvel({ x: v.x * 0.98, y: vy, z: v.z * 0.98 }, false);
    i.body.setAngvel(turn, false);
    if (length(v) < 0.4 && length(turn) < 0.15 && up.y > 0.98 && Math.abs(i.pos.y - SEA - FLOAT) < 0.2) i.body.sleep();
  }

  private launch(i: Item, v: Vec, turn: Vec, top = TOP): void {
    const fast = length(v);
    const to = fast > top ? scale(v, top / fast) : v;
    i.body.setLinvel(to, true);
    i.body.setAngvel(turn, true);
    i.vel = to;
  }

  /** Empuja lo que el frente acaba de alcanzar. Devuelve cuántas cosas fueron. */
  push(w: Wave, from: number, to: number): number {
    let n = 0;
    for (const i of this.items) {
      if (i.gone) continue;
      const away = add(i.pos, w.pos, -1), d = length(away);
      if (to <= 0 || d > to || (d <= from && from > 0)) continue;
      const flat = Math.hypot(away.x, away.z), a = Math.random() * 6.283;
      const out = flat > 0.5 ? { x: away.x / flat, y: 0, z: away.z / flat } : { x: Math.cos(a), y: 0, z: Math.sin(a) };
      // Lo que Espectro juntó sale con todo: no arrastra la velocidad que traía hacia adentro.
      const pulled = w.wave === 'pull';
      const k = (pulled ? 1.4 : 1) * kickAt(w, d) * EASE[i.prop.kind] * (0.85 + Math.random() * 0.3);
      const dir = norm({ x: out.x, y: (w.wave === 'quake' ? 1.1 : 0.5) + Math.random() * 0.25, z: out.z });
      this.launch(i, add(scale(i.vel, pulled ? 0 : 0.3), dir, k), spin(5 + k * 0.45));
      n++;
    }
    return n;
  }

  /** Junta hacia el centro lo que está dentro del radio. */
  gather(w: Wave): void {
    for (const i of this.items) {
      if (i.gone) continue;
      const to = add(w.pos, i.pos, -1), d = length(to);
      if (d > w.radius) continue;
      // Se detienen antes de llegar: encimados saldrían disparados.
      const want = add(scale(norm(to), Math.max(0, Math.min(50, (d - 5) * 4)) * EASE[i.prop.kind]), { x: 0, y: 1, z: 0 }, 2.5);
      const tumble = length(i.vel) < 1 ? spin(6) : i.body.angvel();
      this.launch(i, add(scale(i.vel, 0.8), want, 0.2), tumble);
    }
  }

  /** El rayo empuja sin parar lo que toca entre `a` y `b`. Devuelve cuántas cosas fueron. */
  blow(a: Vec, b: Vec, dir: Vec, width: number, push: number, dt: number): number {
    // Un poco hacia arriba: si no, lo que está en el piso solo se arrastraría.
    const way = norm({ x: dir.x, y: Math.max(dir.y, 0) + 0.32, z: dir.z });
    let n = 0;
    for (const i of this.items) {
      if (i.gone || toSegment(i.pos, a, b) > REACH[i.prop.kind] + width) continue;
      const w = i.body.angvel(), turn = length(w) < 1 ? spin(9) : { x: w.x, y: w.y, z: w.z };
      this.launch(i, add(i.vel, way, push * EASE[i.prop.kind] * dt), turn);
      n++;
    }
    return n;
  }

  /** Sostiene algo en el aire y lo acerca a `spot`. `rate` es el paso del mundo: lento, tiene que ir más rápido para seguir al héroe. */
  carry(i: Item, spot: Vec, vel: Vec, rate: number): void {
    const to = add(spot, i.pos, -1), d = length(to), w = i.body.angvel();
    i.rest = 0.3;
    i.hot = 0;
    this.launch(i, scale(add(vel, norm(to), Math.min(70, d * 7)), 1 / rate), length(w) < 0.6 ? spin(2.5) : scale(w, 0.985), 420);
  }
  /** Lo lanza como proyectil. */
  hurl(i: Item, v: Vec): void {
    i.rest = 0.5;
    i.hot = 3;
    i.body.enableCcd(true);
    this.launch(i, v, spin(12), 340);
  }

  /** Se lleva lo que toca el héroe al ir de `a` a `b`. */
  plough(a: Vec, b: Vec, vel: Vec): Item[] {
    const speed = length(vel), hit: Item[] = [];
    if (speed < 1) return hit;
    const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz;
    for (const i of this.items) {
      if (i.gone || i.rest > 0) continue;
      const t = l2 > 1e-6 ? clamp(((i.pos.x - a.x) * dx + (i.pos.z - a.z) * dz) / l2) : 1;
      const ox = i.pos.x - (a.x + dx * t), oz = i.pos.z - (a.z + dz * t), oy = i.pos.y - (a.y + (b.y - a.y) * t);
      if (Math.hypot(ox, oz) > REACH[i.prop.kind] || Math.abs(oy) > HALF_SIZE[i.prop.kind].y + 0.95) continue;
      if (speed < 25) {
        // A pie: lo va empujando, si es que camina hacia él.
        if (vel.x * ox + vel.z * oz > 0) this.launch(i, { x: vel.x * 1.1, y: i.vel.y, z: vel.z * 1.1 }, scale(spin(1), 1));
        continue;
      }
      i.rest = 0.3;
      const k = 0.5 * EASE[i.prop.kind];
      this.launch(i, { x: vel.x * k + ox * 6, y: Math.max(0, vel.y) * k + 5 + speed * 0.06, z: vel.z * k + oz * 6 }, spin(6 + speed * 0.1));
      hit.push(i);
    }
    return hit;
  }

  reset(): void {
    for (const i of this.items) {
      const { body, home, homeTurn } = i;
      // Mover lo que nadie tocó lo despertaría para nada.
      if (i.pos === home && !i.gone) continue;
      if (i.gone) body.setEnabled(true);
      body.setTranslation(home, false);
      body.setRotation(homeTurn, false);
      body.setLinvel({ x: 0, y: 0, z: 0 }, false);
      body.setAngvel({ x: 0, y: 0, z: 0 }, false);
      i.pos = i.lastPos = home;
      i.turn = i.lastTurn = homeTurn;
      i.vel = { x: 0, y: 0, z: 0 };
      i.loose = i.gone = i.wet = false;
      i.rest = i.hot = 0;
    }
    for (const i of this.items) if (!i.body.isSleeping()) i.body.sleep();
    this.bumps = [];
    this.awake = 0;
  }
}
