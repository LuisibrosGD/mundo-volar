import { describe, expect, test } from 'vitest';
import { canRam, FLIGHT, newFlight, NO_INPUT, RADIUS, RAM, springOf, startRam, step, type Flight, type FlightEvent, type Input } from '../src/core/flight';
import { HEROES } from '../src/core/heroes';
import { contact, type Box } from '../src/core/world';
import { length } from '../src/core/vec';

const DT = 1 / 60;
const [ECLIPSE, ESPECTRO, OBSIDIANA] = HEROES;
const land: Box = { min: { x: -3000, y: -20, z: -3000 }, max: { x: 3000, y: 2, z: 3000 } };
const FLOOR = 2 + RADIUS;

function run(f: Flight, input: Partial<Input>, seconds: number, boxes: Box[] = [land], hero = ECLIPSE): FlightEvent[] {
  const out: FlightEvent[] = [];
  for (let i = 0; i < Math.round(seconds / DT); i++) out.push(...step(f, { ...NO_INPUT, ...input }, DT, boxes, hero));
  return out;
}
const air = (y = 500): Flight => newFlight({ x: 0, y, z: 0 });
const types = (events: FlightEvent[]) => events.map((e) => e.type);

describe('velocidad', () => {
  test('W llega a crucero y se queda ahí', () => {
    const f = air();
    run(f, { forward: true }, 3);
    expect(length(f.vel)).toBeCloseTo(FLIGHT.cruise, 0);
    expect(f.vel.z).toBeLessThan(-39);
  });
  test('Shift llega a la máxima en menos de 5 segundos y no la pasa', () => {
    const f = air();
    run(f, { forward: true, boost: true }, 5);
    expect(length(f.vel)).toBeCloseTo(FLIGHT.max, 0);
  });
  test('sin tocar nada se detiene y flota sin caer', () => {
    const f = air();
    run(f, { forward: true }, 2);
    run(f, {}, 4);
    expect(length(f.vel)).toBeLessThan(0.1);
    const y = f.pos.y;
    run(f, {}, 3);
    expect(f.pos.y).toBeCloseTo(y, 3);
    expect(f.mode).toBe('hover');
  });
  test('S frena de la máxima a cero en cerca de un segundo', () => {
    const f = air();
    run(f, { forward: true, boost: true }, 5);
    run(f, { back: true }, 0.6);
    expect(length(f.vel)).toBeGreaterThan(60);
    run(f, { back: true }, 0.6);
    expect(length(f.vel)).toBeLessThan(FLIGHT.backward + 1);
  });
  test('S quieto retrocede despacio', () => {
    const f = air();
    run(f, { back: true }, 2);
    expect(f.vel.z).toBeCloseTo(FLIGHT.backward, 0);
  });
});

test('la curva se abre con la velocidad', () => {
  const turned = (boost: boolean) => {
    const f = air();
    run(f, { forward: true, boost }, 5);
    run(f, { forward: true, boost, yaw: Math.PI / 2 }, 0.3);
    return Math.atan2(-f.vel.x, -f.vel.z);
  };
  expect(turned(false)).toBeGreaterThan(turned(true) * 1.8);
  expect(turned(true)).toBeGreaterThan(0.2);
});

test('la barrera se rompe una vez por aceleración', () => {
  const f = air();
  expect(types(run(f, { forward: true, boost: true }, 6)).filter((t) => t === 'boom')).toHaveLength(1);
  run(f, { back: true }, 1.5);
  expect(types(run(f, { forward: true, boost: true }, 6)).filter((t) => t === 'boom')).toHaveLength(1);
});

describe('suelo', () => {
  const grounded = () => {
    const f = air(5);
    run(f, { down: true }, 2);
    return f;
  };
  test('bajando despacio aterriza de pie', () => {
    const f = air(20);
    const events = run(f, { down: true }, 3);
    expect(f.mode).toBe('ground');
    expect(types(events)).toContain('land');
    expect(types(events)).not.toContain('impact');
    expect(f.pos.y).toBeCloseTo(FLOOR, 1);
  });
  test('en picada cae con impacto, más fuerte desde más alto', () => {
    const hit = (y: number) => {
      const f = air(y);
      const e = run(f, { down: true }, 8).find((x) => x.type === 'impact');
      expect(f.mode).toBe('ground');
      return e!.strength;
    };
    expect(hit(600)).toBeGreaterThan(hit(80) + 0.2);
  });
  test('camina, y corriendo acelera poco a poco hasta menos que volando', () => {
    const f = grounded();
    run(f, { forward: true }, 1);
    expect(length(f.vel)).toBeCloseTo(FLIGHT.walk, -1);
    const pace = (s: number) => { run(f, { forward: true, boost: true }, s); return Math.hypot(f.vel.x, f.vel.z); };
    const one = pace(1), two = pace(1), top = pace(5);
    expect(one).toBeLessThan(30);
    expect(two).toBeGreaterThan(one + 8);
    expect(top).toBeCloseTo(FLIGHT.run, 0);
    expect(FLIGHT.run).toBeLessThan(FLIGHT.max * 0.5);
    expect(f.mode).toBe('ground');
    run(f, {}, 1.5);
    expect(Math.hypot(f.vel.x, f.vel.z)).toBeLessThan(0.1);
  });
  /** Mantiene Espacio, lo suelta y devuelve lo que pasó. */
  const press = (f: Flight, seconds: number, keys = {}) => [...run(f, { ...keys, up: true }, seconds), ...run(f, keys, DT)];
  const highest = (f: Flight, seconds = 3.5) => {
    let top = 0;
    for (let t = 0; t < seconds; t += DT) { run(f, {}, DT); top = Math.max(top, f.pos.y - FLOOR); }
    return top;
  };
  const sprint = { forward: true, boost: true }, flat = (f: Flight) => Math.hypot(f.vel.x, f.vel.z);
  test('un toque de Espacio salta y cae de pie', () => {
    const f = grounded();
    expect(types(press(f, 0.1))).toEqual(['jump']);
    const top = highest(f, 1.5);
    expect(top).toBeGreaterThan(3);
    expect(top).toBeLessThan(7);
    expect(f.mode).toBe('ground');
  });
  test('mantener Espacio carga el salto y sale al soltar, más alto cuanto más se carga', () => {
    const tops = [0.1, 0.5, 1, 3].map((seconds) => {
      const f = grounded();
      expect(types(run(f, { up: true }, seconds))).toEqual([]);
      expect(f.mode).toBe('ground');
      expect(types(run(f, {}, DT))).toEqual(['jump']);
      return highest(f);
    });
    expect(tops[1]).toBeGreaterThan(tops[0] + 4);
    expect(tops[2]).toBeGreaterThan(24);
    expect(tops[3]).toBeCloseTo(tops[2], 0);
  });
  test('cargar no frena: caminando y corriendo sigue ganando velocidad', () => {
    const w = grounded();
    run(w, { forward: true }, 0.5);
    run(w, { forward: true, up: true }, 1);
    expect(flat(w)).toBeCloseTo(FLIGHT.walk, -1);
    expect(springOf(w)).toBe(1);
    const f = grounded(), g = grounded();
    run(f, sprint, 1);
    run(g, sprint, 1);
    run(f, { ...sprint, up: true }, 1);
    run(g, sprint, 1);
    expect(f.mode).toBe('ground');
    expect(flat(f)).toBeCloseTo(flat(g), 5);
  });
  test('el salto cargado a toda carrera cae corriendo, sin golpe', () => {
    const f = grounded();
    run(f, sprint, 5);
    const speed = flat(f), from = { ...f.pos };
    expect(types(press(f, 1, sprint))).toEqual(['jump']);
    expect(types(run(f, sprint, 3))).toEqual(['land']);
    expect(f.mode).toBe('ground');
    expect(flat(f)).toBeGreaterThan(speed - 2);
    expect(from.z - f.pos.z).toBeGreaterThan(200);
  });
  test('doble Espacio vuela, también desde un salto cargado', () => {
    for (const seconds of [0.08, 1]) {
      const f = grounded();
      press(f, seconds);
      run(f, {}, 0.08);
      expect(types(run(f, { up: true }, 0.08))).toEqual(['takeoff']);
      run(f, {}, 1.5);
      expect(f.mode).toBe('hover');
      expect(f.pos.y).toBeGreaterThan(FLOOR + 5);
    }
  });
  test('dos toques muy rápidos en el suelo vuelan, aunque siga hincado tras un golpe', () => {
    const f = air(300);
    run(f, { drop: true }, 0.1);
    while (f.mode !== 'ground') run(f, {}, DT);
    expect(f.kneel).toBeGreaterThan(0.5);
    run(f, { up: true }, DT);
    run(f, {}, DT);
    expect(types(run(f, { up: true }, DT))).toEqual(['takeoff']);
    run(f, {}, 0.25);
    expect(f.pos.y - FLOOR).toBeGreaterThan(7);
  });
  test('despegar avanzando sale lanzado al instante', () => {
    const f = grounded();
    press(f, 0.05, { forward: true });
    run(f, { forward: true, up: true }, DT);
    expect(f.mode).toBe('fly');
    expect(length(f.vel)).toBeGreaterThanOrEqual(FLIGHT.dash - 1);
  });
  test('seguir presionando Espacio al caer no carga otro salto', () => {
    const f = grounded();
    press(f, 0.1);
    f.upHeld = true;
    expect(types(run(f, { up: true }, 3))).toEqual(['land']);
    expect(f.spring).toBe(0);
  });
  test('si se acaba la azotea mientras carga, salta desde la orilla', () => {
    const roof: Box = { min: { x: -10, y: 2, z: -10 }, max: { x: 10, y: 60, z: 10 } };
    const f = air(62);
    run(f, { down: true }, 1, [land, roof]);
    expect(types(run(f, { forward: true, up: true }, 2, [land, roof]))).toContain('jump');
    expect(f.pos.y).toBeGreaterThan(65);
  });
  test('un golpe contra la pared pierde la carga', () => {
    const wall: Box = { min: { x: -50, y: 2, z: -260 }, max: { x: 50, y: 90, z: -200 } };
    const f = grounded();
    const events: FlightEvent[] = [];
    while (!types(events).includes('crash')) events.push(...run(f, { ...sprint, up: true }, DT, [land, wall]));
    expect(f.spring).toBe(0);
    expect(types(run(f, {}, 2, [land, wall]))).not.toContain('jump');
  });
  test('volando rasante se desliza y no aterriza', () => {
    const f = air(6);
    run(f, { forward: true, pitch: -0.3 }, 4);
    expect(f.mode).toBe('fly');
    expect(length(f.vel)).toBeGreaterThan(30);
  });
  test('al salir de una azotea cae, y desde muy alto golpea el suelo', () => {
    const roof: Box = { min: { x: -10, y: 2, z: -10 }, max: { x: 10, y: 60, z: 10 } };
    const f = air(62);
    run(f, { down: true }, 1, [land, roof]);
    expect(f.mode).toBe('ground');
    const events = run(f, { forward: true }, 5, [land, roof]);
    expect(types(events)).toContain('impact');
    expect(f.mode).toBe('ground');
    expect(f.pos.y).toBeCloseTo(FLOOR, 1);
  });
  test('correr contra una pared lo aturde sin ponerlo a volar', () => {
    const wall: Box = { min: { x: -50, y: 2, z: -260 }, max: { x: 50, y: 90, z: -200 } };
    const f = grounded();
    expect(types(run(f, { forward: true, boost: true }, 6, [land, wall]))).toContain('crash');
    run(f, {}, 2, [land, wall]);
    expect(f.mode).toBe('ground');
  });
  test('correr hacia el mar lo deja flotando sobre el agua', () => {
    const pier: Box = { min: { x: -40, y: -20, z: -40 }, max: { x: 40, y: 2, z: 40 } };
    const f = newFlight({ x: 0, y: 5, z: 0 });
    run(f, { down: true }, 2, [pier]);
    expect(f.mode).toBe('ground');
    run(f, { forward: true, boost: true }, 4, [pier]);
    run(f, {}, 6, [pier]);
    expect(f.mode).toBe('hover');
  });
});

describe('dejarse caer', () => {
  const fall = (y: number) => {
    const f = air(y);
    run(f, { drop: true }, 0.1);
    expect(f.mode).toBe('jump');
    for (let i = 0; i < 1200; i++) {
      const e = run(f, {}, DT).find((x) => x.type === 'impact' || x.type === 'land');
      if (e) return { ...e, f };
    }
    throw new Error('no llegó al suelo');
  };
  test('de más alto pega más fuerte', () => {
    const hits = [60, 150, 400, 900].map(fall);
    for (const h of hits) { expect(h.type).toBe('impact'); expect(h.f.mode).toBe('ground'); }
    for (let i = 1; i < hits.length; i++) expect(hits[i].strength).toBeGreaterThan(hits[i - 1].strength + 0.1);
    expect(hits[3].strength).toBeGreaterThan(0.9);
  });
  test('de poca altura solo aterriza', () => expect(fall(15).type).toBe('land'));
  test('volando rápido y bajo cae sin golpe enorme y termina frenando', () => {
    const f = air(60);
    run(f, { forward: true, boost: true }, 4);
    const events = [...run(f, { drop: true }, 0.1), ...run(f, {}, 4)], e = events.find((x) => x.type === 'impact')!;
    expect(e.strength).toBeLessThan(0.3);
    expect(f.mode).toBe('ground');
    expect(length({ ...f.vel, y: 0 })).toBeLessThan(1);
  });
  test('Espacio a media caída retoma el vuelo', () => {
    const f = air(900);
    run(f, { drop: true }, 0.1);
    run(f, {}, 4);
    expect(f.vel.y).toBeLessThan(-100);
    expect(types(run(f, { up: true }, DT))).toContain('takeoff');
    run(f, {}, 1);
    expect(f.mode).toBe('hover');
    expect(f.vel.y).toBeGreaterThan(-1);
  });
  test('en el suelo no hace nada, y sobre el mar salpica y flota', () => {
    const g = air(5);
    run(g, { down: true }, 2);
    expect(run(g, { drop: true }, 1)).toEqual([]);
    expect(g.mode).toBe('ground');
    const f = air(200);
    run(f, { drop: true }, 0.1, []);
    expect(types(run(f, {}, 6, []))).toContain('splash');
    expect(f.mode).toBe('hover');
  });
});

describe('paredes', () => {
  const wall: Box = { min: { x: -400, y: 2, z: -620 }, max: { x: 400, y: 1500, z: -600 } };
  test('de frente rebota y se aturde medio segundo', () => {
    const f = air();
    const events: FlightEvent[] = [];
    while (!events.some((e) => e.type === 'crash')) events.push(...step(f, { ...NO_INPUT, forward: true, boost: true }, DT, [land, wall], ECLIPSE));
    expect(f.vel.z).toBeGreaterThan(0);
    expect(f.stun).toBeCloseTo(0.5, 1);
    run(f, {}, 0.6, [land, wall]);
    expect(f.stun).toBe(0);
  });
  test('de refilón resbala sin aturdirse', () => {
    const f = air();
    const events = run(f, { forward: true, boost: true, yaw: 1.25 }, 10, [land, { ...wall, min: { ...wall.min, x: -3000 }, max: { ...wall.max, x: 3000 } }]);
    expect(types(events)).toContain('scrape');
    expect(types(events)).not.toContain('crash');
    expect(length(f.vel)).toBeGreaterThan(150);
  });
  test('ninguna velocidad ni ángulo atraviesa una esquina', () => {
    const corner: Box[] = [
      land,
      { min: { x: -200, y: 2, z: -202 }, max: { x: 200, y: 900, z: -200 } },
      { min: { x: 100, y: 2, z: -200 }, max: { x: 102, y: 900, z: 200 } },
    ];
    for (let speed = 20; speed <= 300; speed += 35) {
      for (let yaw = -1.5; yaw <= 0.3; yaw += 0.15) {
        const f = air(300);
        f.vel = { x: -Math.sin(yaw) * speed, y: 0, z: -Math.cos(yaw) * speed };
        for (let i = 0; i < 240; i++) {
          step(f, { ...NO_INPUT, forward: true, boost: true, yaw }, DT, corner, ECLIPSE);
          for (const b of corner) expect(contact(f.pos, RADIUS - 0.05, b)).toBeNull();
          expect(f.pos.x < 100 || f.pos.z < -202 || f.pos.z > 200).toBe(true);
        }
      }
    }
  });
});

describe('límites', () => {
  test('no pasa de 5 km y pico aunque insista', () => {
    const f = newFlight({ x: 0, y: 300, z: -4500 });
    run(f, { forward: true, boost: true }, 30, []);
    expect(Math.hypot(f.pos.x, f.pos.z)).toBeLessThan(5700);
  });
  test('no pasa del techo', () => {
    const f = air(1800);
    run(f, { forward: true, boost: true, pitch: 1.4 }, 15, []);
    expect(f.pos.y).toBeLessThan(2100);
  });
  test('en el mar salpica, no se hunde y no se queda de pie', () => {
    const f = air(300);
    expect(types(run(f, { down: true }, 6, []))).toContain('splash');
    expect(f.pos.y).toBeGreaterThanOrEqual(RADIUS - 0.01);
    expect(f.mode).not.toBe('ground');
  });
});

describe('héroes', () => {
  const fast = { forward: true, boost: true };
  test('cada quien llega a su propia máxima, y todos rompen la barrera', () => {
    for (const [hero, top] of [[ECLIPSE, 250], [ESPECTRO, 287.5], [OBSIDIANA, 212.5]] as const) {
      const f = air();
      const events = run(f, fast, 7, [land], hero);
      expect(length(f.vel)).toBeCloseTo(top, 0);
      expect(types(events)).toContain('boom');
    }
  });
  test('Espectro gira más cerrado que Eclipse, y Eclipse más que Obsidiana', () => {
    const turned = [ESPECTRO, ECLIPSE, OBSIDIANA].map((hero) => {
      const f = air();
      run(f, { forward: true }, 3, [land], hero);
      run(f, { forward: true, yaw: 1.5 }, 0.2, [land], hero);
      return Math.atan2(-f.vel.x, -f.vel.z);
    });
    expect(turned[0]).toBeGreaterThan(turned[1] * 1.2);
    expect(turned[1]).toBeGreaterThan(turned[2] * 1.2);
  });
  test('al cambiar a uno más lento baja poco a poco', () => {
    const f = air();
    run(f, fast, 7, [land], ESPECTRO);
    run(f, fast, DT, [land], OBSIDIANA);
    expect(length(f.vel)).toBeGreaterThan(284);
    run(f, fast, 2, [land], OBSIDIANA);
    expect(length(f.vel)).toBeCloseTo(212.5, 0);
  });
});

describe('embestida', () => {
  const wall: Box = { min: { x: -50, y: 2, z: -90 }, max: { x: 50, y: 900, z: -60 } };
  const ahead = { x: 0, y: 0, z: -1 };
  test('recorre cerca de 100 m en línea recta y sigue volando, sin aturdirse', () => {
    const f = air();
    startRam(f, ahead);
    expect(types(run(f, {}, RAM.time + 1 / 60))).not.toContain('boom');
    expect(-f.pos.z).toBeGreaterThan(80);
    expect(-f.pos.z).toBeLessThan(120);
    expect(length(f.vel)).toBeLessThanOrEqual(RAM.after);
    expect(f.stun).toBe(0);
  });
  test('contra una pared pega una vez, no la atraviesa y no lo aturde', () => {
    for (const hero of HEROES) {
      const f = air();
      startRam(f, ahead);
      expect(types(run(f, {}, 0.6, [land, wall], hero))).toEqual(['ram']);
      expect(f.pos.z).toBeGreaterThan(-60);
      expect(f.stun).toBe(0);
    }
  });
  test('de refilón resbala y sigue', () => {
    const f = air();
    startRam(f, { x: -1, y: 0, z: -0.15 });
    f.pos.z = -58;
    expect(types(run(f, {}, 0.3, [land, wall]))).not.toContain('ram');
    expect(f.pos.x).toBeLessThan(-40);
  });
  test('desde el suelo arranca, y hacia abajo golpea el piso y queda en pie', () => {
    const f = air(FLOOR);
    run(f, {}, 0.5);
    expect(f.mode).toBe('ground');
    startRam(f, { x: 0, y: 0.1, z: -1 });
    run(f, {}, 0.2);
    expect(f.mode).toBe('fly');
    const g = air(60);
    startRam(g, { x: 0, y: -1, z: -0.2 });
    expect(types(run(g, {}, 0.4))).toEqual(['ram']);
    expect(g.mode).toBe('ground');
  });
  test('a pie sale al ras aunque mire hacia abajo, y al terminar frena de a poco', () => {
    const f = air(FLOOR);
    run(f, {}, 0.5);
    startRam(f, { x: 0, y: -0.6, z: -0.8 });
    expect(types(run(f, {}, RAM.time + 0.1))).not.toContain('ram');
    expect(-f.pos.z).toBeGreaterThan(80);
    expect(f.mode).toBe('ground');
    expect(length(f.vel)).toBeGreaterThan(30);
    run(f, {}, 2);
    expect(Math.hypot(f.vel.x, f.vel.z)).toBeLessThan(0.1);
  });
  test('hay que esperar un momento entre una y otra', () => {
    const f = air();
    startRam(f, ahead);
    run(f, {}, RAM.time + RAM.wait - 0.1);
    expect(canRam(f)).toBe(false);
    run(f, {}, 0.2);
    expect(canRam(f)).toBe(true);
  });
});
