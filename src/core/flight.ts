import {
  add, angleBetween, approach, approachVec, clamp, dot, length, lerp, lookDir, norm, scale, smooth, turnToward, vec, type Vec,
} from './vec';
import { contact, floorBelow, SEA, type Box } from './world';

/** Radio de la esfera que representa al héroe en los choques. */
export const RADIUS = 0.95;

/** Metros y segundos. Aquí se afina cómo se siente volar. */
export const FLIGHT = {
  cruise: 40, fast: 120, max: 250,
  drift: 22, driftFast: 60, backward: 12,
  /** A pie: corriendo acelera poco a poco hasta `run`, siempre menos que volando. */
  walk: 7, run: 70, runGain: 15, runBrake: 60,
  /** Salto con gravedad, y empujón al despegar. */
  hop: 17, hopMax: 43, fall: 32, fallMax: 250,
  /** Al despegar: hacia arriba si está quieto; si avanza, sale ya lanzado hacia donde mira. */
  jump: 48, dash: 55, dashFast: 95, doubleTap: 0.35,
  /** Hasta aquí Espacio es un toque; de aquí a `springFull` carga el salto. En segundos. */
  springTap: 0.15, springFull: 1,
  launch: 80, surge: 115, climbToMax: 48, ease: 60, brake: 250, dive: 95,
  /** Vueltas en radianes por segundo, a paso de crucero y a la máxima. */
  turnSlow: 4, turnMax: 1.15,
  boom: 200, boomReset: 170,
  diveHeight: 40, diveHold: 0.3,
  crashSpeed: 30, impactSpeed: 45, steep: 0.6, stun: 0.5,
  edge: 5000, edgeBack: 4800, ceiling: 2000,
} as const;

/** Embestida: una línea recta que casi nada detiene. */
export const RAM = {
  speed: 240, time: 0.42, wait: 0.7,
  /** Velocidad con la que sigue al terminar. */
  after: 75,
  /** Más de frente que esto, pega; menos, resbala por la pared y sigue. */
  steep: 0.35,
} as const;

/** Lo que distingue a cada héroe, relativo a la base. */
export interface Hero { name: string; speed: number; turn: number }

export interface Input {
  forward: boolean; back: boolean; left: boolean; right: boolean; up: boolean; down: boolean; boost: boolean;
  /** Dejar de volar y caer. */
  drop: boolean;
  yaw: number; pitch: number;
}
export const NO_INPUT: Input = {
  forward: false, back: false, left: false, right: false, up: false, down: false, boost: false, drop: false, yaw: 0, pitch: 0,
};

/** `jump` es ir por el aire sin volar: tras un salto o al caer de una orilla. */
export type Mode = 'ground' | 'jump' | 'hover' | 'fly' | 'dive';
export interface Flight {
  pos: Vec; vel: Vec; mode: Mode;
  /** Segundos que faltan de aturdimiento, de caída con rodilla y de despegue. */
  stun: number; kneel: number; lift: number;
  sonic: boolean; returning: boolean; braking: boolean;
  diveHeld: number; scrapeWait: number;
  /** Si Espacio ya venía presionado: cada salto pide una pulsación nueva. */
  upHeld: boolean;
  /** Segundos que lleva cargando el salto. */
  spring: number;
  /** Segundos desde la última pulsación de Espacio. */
  tapAge: number;
  /** Segundos que le quedan a la embestida, hacia dónde va y cuánto falta para la siguiente. */
  ram: number; ramDir: Vec; ramWait: number;
}
/** Qué tan cargado va el salto, de 0 a 1. */
export const springOf = (f: Flight): number => clamp((f.spring - FLIGHT.springTap) / (FLIGHT.springFull - FLIGHT.springTap));
export type EventType = 'jump' | 'takeoff' | 'land' | 'impact' | 'crash' | 'scrape' | 'boom' | 'splash' | 'ram';
/** `strength` va de 0 a 1. */
export interface FlightEvent { type: EventType; strength: number; pos: Vec; n: Vec }

export const newFlight = (pos: Vec): Flight => ({
  pos: { ...pos }, vel: vec(), mode: 'hover', stun: 0, kneel: 0, lift: 0,
  sonic: false, returning: false, braking: false, diveHeld: 0, scrapeWait: 0, upHeld: false, spring: 0, tapAge: 9, ram: 0, ramDir: vec(), ramWait: 0,
});

const UP = vec(0, 1, 0);

export const canRam = (f: Flight): boolean => f.ram <= 0 && f.ramWait <= 0 && f.stun <= 0;
/** Sale disparado hacia `dir`, también desde el suelo o cayendo. */
export function startRam(f: Flight, dir: Vec): void {
  f.ram = RAM.time;
  // A pie, mirar un poco hacia abajo no lo estrella contra el piso: sale al ras.
  f.ramDir = norm(f.mode === 'ground' && dir.y < 0 ? { ...norm({ ...dir, y: 0 }), y: -0.06 } : dir);
  f.ramWait = RAM.time + RAM.wait;
  f.mode = 'fly';
  f.kneel = f.spring = f.diveHeld = f.lift = 0;
  // Tiene su propio golpe: el estampido de la barrera sobraría en cada embestida.
  f.sonic = true;
}

/** Avanza un paso y dice lo que pasó. Cambia `f`. */
export function step(f: Flight, input: Input, dt: number, boxes: readonly Box[], hero: Hero): FlightEvent[] {
  const events: FlightEvent[] = [];
  f.stun = Math.max(0, f.stun - dt);
  if (f.stun < 1e-6) f.stun = 0;
  f.kneel = Math.max(0, f.kneel - dt);
  f.lift = Math.max(0, f.lift - dt);
  f.scrapeWait = Math.max(0, f.scrapeWait - dt);
  f.braking = false;
  f.ramWait = Math.max(0, f.ramWait - dt);

  const tapped = input.up && !f.upHeld;
  const twice = tapped && f.tapAge < FLIGHT.doubleTap;
  f.tapAge = tapped ? 0 : f.tapAge + dt;
  f.upHeld = input.up;
  if (input.drop && !input.up && f.stun <= 0 && f.ram <= 0 && f.mode !== 'ground' && f.mode !== 'jump') {
    f.mode = 'jump';
    f.lift = f.diveHeld = 0;
    f.vel.y = Math.min(f.vel.y, 0);
  }

  // En el suelo, dos toques seguidos bastan aunque el primero no haya alcanzado a saltar.
  if (f.ram > 0) charge(f, dt, hero);
  else if (f.stun <= 0 && (f.mode === 'jump' ? tapped : f.mode === 'ground' && twice)) takeOff(f, input, events);
  else if (f.mode === 'ground') walk(f, input, dt, hero, tapped, events);
  else if (f.mode === 'jump') leap(f, input, dt);
  else fly(f, input, dt, boxes, hero);

  const wasGround = f.mode === 'ground';
  const touched = move(f, input, dt, boxes, events);
  if (wasGround && !touched && f.mode === 'ground') {
    // Se acabó el piso: sale con el salto que llevaba cargado, o cae.
    if (f.spring > 0) hop(f, events);
    else { f.mode = 'jump'; f.vel.y = 0; }
  }
  if (f.mode !== 'ground') f.spring = 0;
  settle(f, input, boxes, events);

  const speed = length(f.vel);
  if (speed >= FLIGHT.boom && !f.sonic) {
    f.sonic = true;
    events.push({ type: 'boom', strength: 1, pos: { ...f.pos }, n: norm(f.vel) });
  } else if (speed < FLIGHT.boomReset) f.sonic = false;
  return events;
}

function charge(f: Flight, dt: number, hero: Hero): void {
  f.ram = Math.max(0, f.ram - dt);
  if (f.ram < 1e-6) f.ram = 0;
  f.mode = 'fly';
  f.vel = scale(f.ramDir, f.ram > 0 ? RAM.speed * hero.speed : RAM.after);
  f.vel.y = Math.min(f.vel.y, Math.max(0, (FLIGHT.ceiling - f.pos.y) * 2.5));
}

const wishOf = (input: Input): Vec =>
  norm(add(scale(lookDir(input.yaw, 0), +input.forward - +input.back), rightOf(input.yaw), +input.right - +input.left));

function hop(f: Flight, events: FlightEvent[]): void {
  const level = springOf(f);
  f.spring = 0;
  f.mode = 'jump';
  f.vel = { x: f.vel.x, y: lerp(FLIGHT.hop, FLIGHT.hopMax, level), z: f.vel.z };
  events.push({ type: 'jump', strength: level, pos: { ...f.pos }, n: UP });
}

function walk(f: Flight, input: Input, dt: number, hero: Hero, tapped: boolean, events: FlightEvent[]): void {
  // Mientras se mantiene Espacio sigue caminando o corriendo; salta al soltarlo.
  if (input.up && (tapped || f.spring > 0)) f.spring += dt;
  else if (f.spring > 0) {
    if (f.kneel <= 0) return hop(f, events);
    f.spring = 0;
  }
  const wish = wishOf(input), now = { x: f.vel.x, y: 0, z: f.vel.z }, speed = length(now);
  const pace = f.kneel > 0 || length(wish) < 0.1 ? 0 : input.boost ? FLIGHT.run * hero.speed : FLIGHT.walk;
  let v: Vec;
  if (speed <= FLIGHT.walk + 0.5) v = approachVec(now, scale(wish, Math.min(pace, FLIGHT.walk + 1)), 90 * dt);
  else {
    // Ya corriendo: gana velocidad de a poco y, cuanto más rápido va, más abre la curva.
    const heading = scale(now, 1 / speed), back = pace > 0 && angleBetween(heading, wish) > 2;
    const next = back ? speed - 2 * FLIGHT.runBrake * dt : approach(speed, pace, (speed < pace ? FLIGHT.runGain : FLIGHT.runBrake * (speed > FLIGHT.run * 1.2 ? 2.5 : 1)) * dt);
    const rate = lerp(12, 2.2, clamp(speed / FLIGHT.run)) * hero.turn;
    v = scale(pace > 0 && !back ? turnToward(heading, wish, rate * dt) : heading, Math.max(0, next));
  }
  // El empujón hacia abajo mantiene el contacto; si no hay piso, se acabó la azotea.
  f.vel = { x: v.x, y: -6, z: v.z };
}

/** Deja el suelo o la caída y sale volando de inmediato. */
function takeOff(f: Flight, input: Input, events: FlightEvent[]): void {
  f.lift = 0.3;
  f.kneel = f.spring = 0;
  if (input.forward && !input.back) {
    const flat = Math.hypot(f.vel.x, f.vel.z), look = lookDir(input.yaw, Math.max(input.pitch, 0.25));
    f.mode = 'fly';
    f.vel = scale(look, Math.max(flat, input.boost ? FLIGHT.dashFast : FLIGHT.dash));
  } else {
    f.mode = 'hover';
    f.vel = { x: f.vel.x, y: Math.max(f.vel.y, FLIGHT.jump), z: f.vel.z };
  }
  events.push({ type: 'takeoff', strength: 0.5, pos: { ...f.pos }, n: UP });
}

/** En el aire sin volar: cae, conserva la carrera y se corrige un poco. */
function leap(f: Flight, input: Input, dt: number): void {
  const wish = wishOf(input), now = { x: f.vel.x, y: 0, z: f.vel.z };
  let v = f.stun > 0 || length(wish) < 0.1 ? now : approachVec(now, scale(wish, Math.max(length(now), FLIGHT.walk)), 25 * dt);
  // Si venía volando rápido, el aire lo frena: así cae y no sigue de largo.
  if (length(v) > FLIGHT.run * 1.2) v = scale(v, Math.exp(-1.4 * dt));
  f.vel = { x: v.x, y: Math.max(-FLIGHT.fallMax, f.vel.y - FLIGHT.fall * dt), z: v.z };
}

const rightOf = (yaw: number): Vec => ({ x: Math.cos(yaw), y: 0, z: -Math.sin(yaw) });

function fly(f: Flight, input: Input, dt: number, boxes: readonly Box[], hero: Hero): void {
  if (f.stun > 0) {
    f.vel = scale(f.vel, Math.exp(-3 * dt));
    f.vel.y -= 10 * dt;
    f.mode = 'hover';
    return;
  }
  const speed = length(f.vel);
  const look = lookDir(input.yaw, input.pitch);
  const ahead = input.forward && !input.back;

  f.diveHeld = input.down && !input.back ? f.diveHeld + dt : 0;
  const diving = f.mode === 'dive'
    ? f.diveHeld > 0
    : f.diveHeld > FLIGHT.diveHold && f.pos.y - floorBelow(f.pos, boxes) > FLIGHT.diveHeight;

  if (input.back && (speed > FLIGHT.backward + 2 || dot(f.vel, look) > 1)) {
    f.braking = speed > FLIGHT.cruise * 0.5;
    f.vel = scale(norm(f.vel), Math.max(0, speed - FLIGHT.brake * dt));
    f.mode = speed > 25 ? 'fly' : 'hover';
    return;
  }

  let wish: Vec, target: number;
  const sideways = +input.right - +input.left, upward = +input.up - +input.down;
  if (diving) {
    wish = lookDir(input.yaw, Math.min(input.pitch, -1.25));
    target = FLIGHT.max * hero.speed;
  } else if (input.back) {
    wish = scale(lookDir(input.yaw, 0), -1);
    target = FLIGHT.backward;
  } else {
    wish = ahead ? look : vec();
    wish = add(wish, rightOf(input.yaw), sideways * (ahead ? 0.5 : 1));
    wish = norm(add(wish, UP, upward * (ahead ? 0.6 : 1)));
    target = ahead
      ? input.boost ? FLIGHT.max * hero.speed : FLIGHT.cruise
      : input.boost ? FLIGHT.driftFast : FLIGHT.drift;
  }

  const r = Math.hypot(f.pos.x, f.pos.z);
  f.returning = r > (f.returning ? FLIGHT.edgeBack : FLIGHT.edge);

  if (length(wish) < 1e-6) {
    f.vel = scale(norm(f.vel), Math.max(0, speed - (30 + 0.3 * speed) * dt));
    f.mode = speed > 25 ? 'fly' : 'hover';
  } else {
    if (f.returning) wish = norm({ x: -f.pos.x / r, y: wish.y * 0.3, z: -f.pos.z / r });
    if (speed < 25) {
      f.vel = approachVec(f.vel, scale(wish, target), (diving ? FLIGHT.dive : FLIGHT.launch) * dt);
    } else {
      const heading = scale(f.vel, 1 / speed);
      const pace = smooth((speed - FLIGHT.cruise) / (FLIGHT.max - FLIGHT.cruise));
      const rate = lerp(FLIGHT.turnSlow, FLIGHT.turnMax, Math.sqrt(pace)) * hero.turn * (diving ? 1.8 : 1);
      // Una vuelta muy cerrada cuesta velocidad.
      if (!diving && !f.returning && angleBetween(heading, wish) > 1.1) target *= 0.6;
      const gain = diving ? FLIGHT.dive : speed < FLIGHT.fast ? FLIGHT.surge : FLIGHT.climbToMax;
      const next = approach(speed, target, (speed < target ? gain : FLIGHT.ease) * dt);
      f.vel = scale(turnToward(heading, wish, rate * dt), next);
    }
    f.mode = diving ? 'dive' : ahead || speed > 25 ? 'fly' : 'hover';
  }
  f.vel.y = Math.min(f.vel.y, Math.max(0, (FLIGHT.ceiling - f.pos.y) * 2.5));
}

/** Avanza en tramos más cortos que el radio, para que a ninguna velocidad se salte una pared. */
function move(f: Flight, input: Input, dt: number, boxes: readonly Box[], events: FlightEvent[]): boolean {
  let left = dt, touched = false;
  while (left > 1e-9) {
    const part = Math.min(left, 0.5 / Math.max(length(f.vel), 1e-6));
    left -= part;
    f.pos = add(f.pos, f.vel, part);
    let stop = false;
    for (let pass = 0; pass < 4; pass++) {
      let clear = true;
      for (const b of boxes) {
        const c = contact(f.pos, RADIUS, b);
        if (!c) continue;
        clear = false;
        f.pos = add(f.pos, c.n, c.depth + 1e-6);
        if (c.n.y > 0.7) touched = true;
        stop = touch(f, c.n, input, events) || stop;
      }
      if (clear) break;
    }
    if (f.pos.y < SEA + RADIUS) {
      f.pos.y = SEA + RADIUS;
      stop = splash(f, events) || stop;
    }
    if (stop) break;
  }
  return touched;
}

/** Resuelve un choque. Devuelve true si ahí termina el movimiento de este paso. */
function touch(f: Flight, n: Vec, input: Input, events: FlightEvent[]): boolean {
  const into = -dot(f.vel, n), speed = length(f.vel);
  if (into <= 1e-6) return false;
  const steep = into / speed;
  const hit = (type: EventType, strength: number) => events.push({ type, strength: clamp(strength), pos: add(f.pos, n, -RADIUS), n });
  const slide = () => { f.vel = add(f.vel, n, into); };

  if (f.ram > 0) {
    if (steep <= RAM.steep) { slide(); return false; }
    // No lo aturde: es él quien golpea.
    hit('ram', 1);
    const floor = n.y > 0.7;
    f.ram = f.diveHeld = 0;
    f.vel = floor ? vec() : scale(n, 9);
    f.mode = floor ? 'ground' : 'hover';
    f.kneel = floor ? 0.7 : 0;
    return true;
  }

  if (n.y > 0.7) {
    // La embestida terminó al ras del suelo: sigue corriendo en vez de frenar en seco.
    if (f.mode === 'fly' && f.ramWait > RAM.wait - 0.1 && steep <= RAM.steep) { slide(); f.mode = 'ground'; return false; }
    if (f.mode === 'ground' || f.lift > 0) { slide(); return false; }
    if (f.mode === 'jump' && into <= FLIGHT.impactSpeed) {
      // Cae de pie y, si venía corriendo, sigue corriendo.
      hit('land', into / 100);
      slide();
      f.mode = 'ground';
      return false;
    }
    const hard = into > FLIGHT.impactSpeed && (f.mode === 'jump' || steep > FLIGHT.steep);
    if (hard || !input.forward || steep > FLIGHT.steep) {
      // Cayendo solo cuenta la altura, no lo que avanzaba.
      const force = clamp((f.mode === 'jump' ? into : speed) / FLIGHT.max);
      hit(hard ? 'impact' : 'land', force);
      f.kneel = hard ? lerp(0.6, 1.1, force) : 0;
      f.vel = vec();
      f.mode = 'ground';
      f.stun = 0;
      f.diveHeld = 0;
      return true;
    }
  } else if (speed > FLIGHT.crashSpeed && steep > FLIGHT.steep) {
    hit('crash', speed / FLIGHT.max);
    f.vel = scale(add(f.vel, n, 2 * into), Math.min(0.25, 22 / speed));
    f.stun = FLIGHT.stun;
    f.mode = f.mode === 'ground' || f.mode === 'jump' ? 'jump' : 'hover';
    f.diveHeld = 0;
    return true;
  }
  slide();
  if (speed > FLIGHT.crashSpeed && f.scrapeWait <= 0) {
    f.scrapeWait = 0.06;
    hit('scrape', speed / FLIGHT.max);
  }
  return false;
}

function splash(f: Flight, events: FlightEvent[]): boolean {
  const into = -f.vel.y, speed = length(f.vel);
  if (into <= 0) return false;
  // Sobre el agua no hay dónde pararse: queda flotando.
  if (f.mode === 'ground' || f.mode === 'jump') f.mode = 'hover';
  if (into > 10 && into / speed > FLIGHT.steep) {
    events.push({ type: 'splash', strength: clamp(speed / FLIGHT.max), pos: { x: f.pos.x, y: SEA, z: f.pos.z }, n: UP });
    f.vel = vec();
    f.mode = 'hover';
    f.diveHeld = f.ram = 0;
    return true;
  }
  f.vel.y = 0;
  return false;
}

/** Quien se queda casi quieto a ras del piso, se pone de pie. */
function settle(f: Flight, input: Input, boxes: readonly Box[], events: FlightEvent[]): void {
  if (f.mode !== 'hover' || f.lift > 0 || f.stun > 0 || input.up || input.forward || length(f.vel) > 8) return;
  const floor = floorBelow(f.pos, boxes);
  if (floor <= SEA || f.pos.y - RADIUS - floor > 0.15) return;
  f.mode = 'ground';
  events.push({ type: 'land', strength: 0, pos: { x: f.pos.x, y: floor, z: f.pos.z }, n: UP });
}
