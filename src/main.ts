import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { makeBlocks, START } from './core/blocks';
import { FLIGHT, newFlight, NO_INPUT, springOf, step } from './core/flight';
import { Glass } from './core/glass';
import { HEROES, heroOf, type HeroId } from './core/heroes';
import { makeDetails } from './core/details';
import { Physics, startPhysics } from './core/physics';
import { makeProps, makeTrees } from './core/props';
import { DEFAULTS, QUALITIES, readSettings, type Settings } from './core/settings';
import { mixOf, sideOf } from './core/sound';
import { Pace } from './core/pace';
import { length, lerp, type Vec } from './core/vec';
import { Charger } from './core/wave';
import { floorBelow } from './core/world';
import { Audio } from './engine/audio';
import { ChaseCamera } from './engine/camera';
import { Cracks } from './engine/cracks';
import { Effects } from './engine/effects';
import { HeroFigure } from './engine/hero';
import { Controls } from './engine/input';
import { Rocks } from './engine/rocks';
import { Shards } from './engine/shards';
import { Shock } from './engine/shock';
import { LOOKS } from './heroes/looks';
import { drawControls } from './keyboard';
import { makeCity } from './world/city';
import { makeDetailsView } from './world/details';
import { Landmarks } from './world/landmarks';
import { PropsView } from './world/props';
import { Sea } from './world/sea';
import { HAZE, makeClouds, makeMist, makeMountains, makeSky, makeSkyline, MOON } from './world/sky';
import { Trees } from './world/trees';
import './style.css';

const STEP = 1 / 60, SAVED = 'mundo-volar';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

function recall(): string | null { try { return localStorage.getItem(SAVED); } catch { return null; } }
const settings: Settings = readSettings(recall());

const renderer = new THREE.WebGLRenderer({ canvas: $<HTMLCanvasElement>('view'), powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(HAZE.clone().multiplyScalar(0.62), 0.00026);
await startPhysics();
const blocks = makeBlocks(7), glass = new Glass(blocks.filter((b) => b.kind === 'building'));
const physics = new Physics(blocks, makeProps(7));
const city = makeCity(blocks, glass), props = new PropsView(physics.items), trees = new Trees(makeTrees(7, blocks)), shards = new Shards(blocks);
const sky = makeSky(), sea = new Sea(), clouds = makeClouds(), mist = makeMist(), landmarks = new Landmarks();
const { details, signs } = makeDetails(7, blocks);
scene.add(sky, makeMountains(), makeSkyline(), sea.mesh, city.group, makeDetailsView(blocks, details, signs), landmarks.group, clouds.mesh, mist.mesh, props.group, trees.group, shards.mesh);

scene.add(new THREE.HemisphereLight('#8f86d6', '#3a2536', 1.5));
const moonlight = new THREE.DirectionalLight('#c9c4ff', 2.6);
// Más alta que la luna que se ve: con la real, las sombras cruzarían toda la ciudad.
const lightFrom = MOON.clone().setY(0.95).add(new THREE.Vector3(0.5, 0, 0)).normalize();
moonlight.castShadow = true;
moonlight.shadow.mapSize.set(2048, 2048);
moonlight.shadow.bias = -0.0006;
moonlight.shadow.normalBias = 0.12;
Object.assign(moonlight.shadow.camera, { left: -130, right: 130, top: 130, bottom: -130, near: 1, far: 700 });
const dusk = new THREE.DirectionalLight('#ff9a7a', 1.5);
dusk.position.set(-0.5, 0.35, 1);
scene.add(moonlight, moonlight.target, dusk);

const effects = new Effects(), chase = new ChaseCamera(), rocks = new Rocks(), cracks = new Cracks();
const figures = Object.fromEntries(await Promise.all(HEROES.map(async (h) => [h.id, await HeroFigure.load(LOOKS[h.id])]))) as Record<HeroId, HeroFigure>;
let who = heroOf(settings.hero), hero = figures[who.id];
scene.add(effects.group, rocks.mesh, cracks.group, ...Object.values(figures).map((f) => f.group));
effects.wear(LOOKS[who.id], who.wave);

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.42, 0.55, 0.95);
composer.addPass(new RenderPass(scene, chase.camera));
composer.addPass(bloom);
composer.addPass(new OutputPass());

/** `samples` suaviza las orillas; `shadow` es el tamaño del mapa de sombras, 0 sin ellas. */
const LEVELS = {
  alta: { scale: Math.min(devicePixelRatio, 1.5), samples: 4, shadow: 2048, clouds: 620, extras: true },
  media: { scale: Math.min(devicePixelRatio, 1), samples: 2, shadow: 1024, clouds: 420, extras: true },
  baja: { scale: 0.7, samples: 2, shadow: 0, clouds: 260, extras: false },
};
let pace = new Pace();
const level = () => (settings.quality === 'auto' ? pace.quality : settings.quality);
function resize(): void {
  const q = LEVELS[level()];
  renderer.setPixelRatio(q.scale);
  renderer.setSize(innerWidth, innerHeight, false);
  for (const t of [composer.renderTarget1, composer.renderTarget2]) if (t.samples !== q.samples) { t.samples = q.samples; t.dispose(); }
  composer.setPixelRatio(q.scale);
  composer.setSize(innerWidth, innerHeight);
  bloom.enabled = mist.mesh.visible = q.extras;
  moonlight.castShadow = renderer.shadowMap.enabled = q.shadow > 0;
  // Sin sombras la luna alumbraría hasta el fondo de las calles.
  moonlight.intensity = q.shadow ? 2.6 : 1.3;
  if (q.shadow && moonlight.shadow.mapSize.x !== q.shadow) {
    moonlight.shadow.mapSize.set(q.shadow, q.shadow);
    moonlight.shadow.map?.dispose();
    moonlight.shadow.map = null;
  }
  clouds.mesh.count = q.clouds;
  chase.camera.aspect = innerWidth / innerHeight;
  chase.camera.updateProjectionMatrix();
}
resize();

const controls = new Controls(settings), audio = new Audio(settings.volume, settings.ambient);
const charger = new Charger();
const shock = new Shock({ physics, glass, city, trees, sea, clouds, mist, effects, shards, rocks, cracks, audio, blocks });
scene.add(shock.group);
/** Donde espera al abrir el juego: en lo alto, con la luna al frente. De ahí mismo arranca. */
const OPENING: Vec = { x: -30, y: 170, z: 400 }, OPENING_PITCH = -0.1;
const HELP_TURN = 10;
let flight = newFlight(OPENING), before: Vec = { ...OPENING };
let playing = false, started = false, owed = 0, time = 0, helpTime = 0, groundTime = 0;
/** 1 en el inicio: corre la imagen para que el héroe no quede detrás del título. */
let aside = 1;
/** En la vista de héroes la cámara le da la vuelta, para verlo de frente. */
let posing = false, around = 0;
/** Segundos que se sigue dibujando en pausa, mientras la cámara vuelve a su lugar. */
let stir = 0;
/** En pausa no se dibuja: tras un cambio de tamaño, el lienzo quedaría en blanco. */
const redraw = () => { stir = Math.max(stir, 0.2); };
addEventListener('resize', () => { resize(); redraw(); });

// ---------- Menú ----------
const menu = $('menu'), note = $('note'), hint = $('hint'), groundHelp = $('ground-help'), helps = [...document.querySelectorAll('.help')].filter((h) => h !== groundHelp);
$('keyboard').innerHTML = drawControls();
const views = ['front', 'heroes', 'controls', 'settings'];
function show(view: string): void {
  for (const v of views) $(v).hidden = v !== view;
  menu.classList.toggle('reading', view !== 'front' && view !== 'heroes');
  posing = controls.picking = view === 'heroes';
  if (posing) stir = Infinity;
  else if (stir > 0) stir = 1.5;
}
for (const b of document.querySelectorAll<HTMLElement>('[data-view]')) b.addEventListener('click', () => {
  const from = views.find((v) => !$(v).hidden), to = b.dataset.view!;
  show(to);
  $(to).querySelector<HTMLElement>(to === 'front' ? `[data-view='${from}']` : to === 'heroes' ? '[aria-pressed=true]' : '[data-view="front"]')?.focus({ preventScroll: true });
});
addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && !playing) document.querySelector<HTMLElement>('#menu section:not([hidden]) [data-view="front"]')?.click();
});
function setPlaying(on: boolean): void {
  playing = controls.active = on;
  controls.release();
  charger.cancel();
  // La pausa suelta las teclas: sin esto, al volver saltaría solo.
  flight.spring = 0;
  menu.hidden = on;
  stir = 0;
  show('front');
  // Unos cuadros más: al salir de pantalla completa, el lienzo cambia de tamaño y quedaría en blanco.
  if (!on) stir = 0.2;
  if (on) { started = true; note.textContent = ''; audio.start(); }
  else {
    audio.pause();
    for (const h of [...helps, groundHelp]) h.classList.remove('on');
    $('title').textContent = 'Pausa';
    $('play').textContent = 'Seguir volando';
    $('home').hidden = false;
    $('play').focus();
  }
}
/** Pantalla completa. Si el navegador no la permite, el juego sigue en su ventana. */
async function fill(on: boolean): Promise<void> {
  try {
    if (on && !document.fullscreenElement) await document.documentElement.requestFullscreen();
    else if (!on && document.fullscreenElement) await document.exitFullscreen();
  } catch { /* no la permitió */ }
}
async function play(): Promise<void> {
  if (!started) { controls.input.yaw = menuYaw(); controls.input.pitch = OPENING_PITCH; }
  try {
    await renderer.domElement.requestPointerLock();
    if (settings.full) void fill(true);
  }
  catch {
    // Tras Esc, Chrome rechaza capturarlo otra vez durante un segundo. Si falla de entrada, no lo permite.
    note.textContent = started
      ? 'El navegador aún no suelta el mouse. Espera un segundo y haz clic otra vez.'
      : 'Aquí no se puede usar el mouse para volar. Abre el juego en Chrome o Edge.';
  }
}
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === renderer.domElement;
  if (locked !== playing) setPlaying(locked);
});
$('play').addEventListener('click', () => void play());
$('home').addEventListener('click', () => {
  flight = newFlight(START);
  before = { ...START };
  Object.assign(controls.input, { yaw: 0, pitch: 0.04 });
  hero.reset(); effects.reset(); chase.reset();
  around = 0;
  void play();
});

function save(): void { try { localStorage.setItem(SAVED, JSON.stringify(settings)); } catch { /* sin permiso para guardar */ } }
const quality = $<HTMLSelectElement>('quality');
/** Con calidad automática, dice en cuál va. */
function showLevel(): void { quality.options[0].textContent = settings.quality === 'auto' ? `Automática (${pace.quality})` : 'Automática'; }
function showSettings(): void {
  for (const key of ['sense', 'shake', 'wide', 'volume', 'ambient'] as const) $<HTMLInputElement>(key).value = String(settings[key]);
  for (const key of ['invert', 'full'] as const) $<HTMLInputElement>(key).checked = settings[key];
  quality.value = settings.quality;
  showLevel();
}
for (const key of ['sense', 'shake', 'wide', 'volume', 'ambient'] as const) {
  const el = $<HTMLInputElement>(key);
  el.addEventListener('input', () => {
    settings[key] = Number(el.value);
    if (key === 'volume') audio.setVolume(settings.volume);
    if (key === 'ambient') audio.setAmbient(settings.ambient);
    save();
  });
  if (key === 'volume' || key === 'ambient') el.addEventListener('change', () => audio.sample(key));
}
for (const key of ['invert', 'full'] as const) {
  const el = $<HTMLInputElement>(key);
  el.addEventListener('change', () => { settings[key] = el.checked; if (key === 'full') void fill(el.checked); save(); });
}
function setQuality(q: Settings['quality']): void {
  settings.quality = q;
  pace = new Pace();
  resize();
  showLevel();
  redraw();
}
quality.addEventListener('change', () => { setQuality(QUALITIES.find((q) => q === quality.value) ?? DEFAULTS.quality); save(); });
$('normal').addEventListener('click', () => {
  Object.assign(settings, DEFAULTS, { hero: settings.hero });
  audio.setVolume(settings.volume);
  audio.setAmbient(settings.ambient);
  void fill(settings.full);
  setQuality(settings.quality);
  showSettings();
  save();
});
showSettings();

// ---------- Héroes ----------
const picks = $('picks'), about = $('about'), toast = $('toast');
let toastLeft = 0;
function showHero(): void {
  $('hero-name').textContent = who.name;
  about.textContent = LOOKS[who.id].about;
  for (const b of picks.children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.hero === who.id));
}
function pick(id: HeroId): void {
  if (id === who.id) return;
  const old = hero;
  who = heroOf(id);
  hero = figures[id];
  hero.follow(old);
  old.group.visible = false;
  charger.cancel();
  effects.wear(LOOKS[id], who.wave);
  effects.swap(flight.pos, playing ? flight.vel : { x: 0, y: 0, z: 0 }, chase.camera);
  if (playing) { audio.swap(); toast.textContent = who.name; toastLeft = 1.4; }
  settings.hero = id;
  save();
  showHero();
}
for (const [i, h] of HEROES.entries()) {
  const b = document.createElement('button'), key = document.createElement('kbd');
  key.textContent = String(i + 1);
  b.dataset.hero = h.id;
  b.append(h.name, key);
  b.addEventListener('click', () => pick(h.id));
  picks.append(b);
}
controls.onPick = (n) => {
  pick(HEROES[n].id);
  // En el menú, el recuadro de selección sigue al elegido.
  if (posing) (picks.children[n] as HTMLElement).focus({ preventScroll: true });
};
showHero();

// ---------- Juego ----------
function release(charge: number, speed: number): void {
  const wave = shock.release(flight.pos, charge, speed, who);
  hero.burst = 0.42;
  chase.shake((0.3 + wave.power * 0.7) * Math.sqrt(who.force));
  if (wave.power > 0.6) chase.punch();
}
controls.onReset = () => {
  props.rewind();
  shock.clear();
  physics.reset();
  glass.repair();
  city.glassChanged();
  shards.clear();
  rocks.clear();
  cracks.clear();
  audio.rewind();
};

/** El primer cuadro dibuja a los tres, diminutos los que no están en uso: así cambiar no da un tirón. */
let warm = 2;
function warmFigures(): void {
  if (warm <= 0) return;
  warm--;
  for (const f of Object.values(figures)) {
    if (f === hero) continue;
    f.group.position.copy(hero.group.position);
    f.group.scale.setScalar(warm > 0 ? 0.0001 : 1);
    f.group.visible = warm > 0;
  }
}

const menuYaw = () => Math.sin(time * 0.2) * 0.1;

function advance(dt: number): void {
  owed += dt;
  while (owed >= STEP) {
    owed -= STEP;
    before = { ...flight.pos };
    controls.read();
    for (const e of step(flight, playing ? controls.input : NO_INPUT, STEP, blocks, who)) {
      effects.on(e, flight.vel);
      audio.on(e);
      if (e.type === 'boom') { chase.punch(); chase.shake(0.65); }
      else if (e.type === 'impact' || e.type === 'crash') {
        chase.shake(0.45 + e.strength * 0.55);
        if (e.type === 'crash') shock.crash(e.pos, e.strength);
        else { release(Math.max(charger.level, e.strength), e.strength * FLIGHT.max); charger.cancel(); }
      }
      else if (e.type === 'splash') chase.shake(0.3 + e.strength * 0.4);
      else if (e.type === 'takeoff') chase.shake(0.25);
      else if (e.type === 'jump') { chase.shake(e.strength * 0.4); if (e.strength > 0.6) chase.punch(); }
      else if (e.type === 'land') chase.shake(e.strength * 0.7);
      else if (e.type === 'scrape') chase.shake(0.05);
    }
    const spring = springOf(flight);
    if (spring > 0) effects.brace(flight.pos, flight.vel, spring);
    if (flight.stun > 0) charger.cancel();
    const charge = charger.step(playing && controls.takeHold() && flight.stun <= 0, STEP);
    if (charge !== null) release(charge, length(flight.vel));
    if (physics.plough(before, flight.pos, flight.vel).length) chase.shake(0.12);
    shock.step(STEP);
    physics.step();
    for (const b of physics.bumps) {
      effects.bump(b);
      audio.bump(b, Math.hypot(b.pos.x - flight.pos.x, b.pos.y - flight.pos.y, b.pos.z - flight.pos.z), sideOf(flight.pos, controls.input.yaw, b.pos));
    }
  }
}

function draw(dt: number): void {
  const k = owed / STEP;
  const pos = { x: lerp(before.x, flight.pos.x, k), y: lerp(before.y, flight.pos.y, k), z: lerp(before.z, flight.pos.z, k) };
  const floor = floorBelow(flight.pos, blocks);
  const idle = !started;
  const yaw = idle ? menuYaw() : controls.input.yaw, pitch = idle ? OPENING_PITCH : controls.input.pitch;
  around += (+posing - around) * (1 - Math.exp(-6 * dt));
  if (around < 0.001 && !posing) around = 0;
  hero.update(flight, pos, idle ? NO_INPUT : controls.input, charger.level, dt, time);
  chase.front = around;
  chase.update(pos, flight.vel, yaw + around * 2.85, pitch + (0.02 - pitch) * around, hero.bank, dt, time, blocks, settings);
  aside = idle ? 1 : aside + (+posing - aside) * (1 - Math.exp(-3.5 * dt));
  // En ventanas angostas no hay lugar al lado.
  const shift = aside < 0.002 ? 0 : -aside * 0.17 * Math.max(0, innerWidth - 700);
  if (shift) chase.camera.setViewOffset(innerWidth, innerHeight, shift, 0, innerWidth, innerHeight);
  else if (chase.camera.view?.enabled) chase.camera.clearViewOffset();
  for (const f of Object.values(figures)) f.group.visible = f === hero && chase.distance > 1.3;
  warmFigures();
  chase.camera.updateMatrixWorld();
  effects.update(flight, pos, hero, chase.camera, floor, renderer.domElement.height * 0.8, dt);
  effects.charge(pos, charger.level, charger.level > 0 ? floorBelow(pos, blocks) : 0, chase.camera);
  props.update(k, dt);
  trees.update(time);
  shards.update(time);
  rocks.update(time);
  cracks.update(dt);
  clouds.update(time);
  mist.update(time);
  landmarks.update(time);
  shock.draw();
  audio.charge(Math.max(charger.level, springOf(flight) * 0.6), who.wave);
  sky.position.copy(chase.camera.position);
  sea.update(pos.x, pos.z, time);
  moonlight.target.position.set(Math.round(pos.x), Math.round(pos.y), Math.round(pos.z));
  moonlight.position.copy(moonlight.target.position).addScaledVector(lightFrom, 350);
  audio.update(mixOf(flight, floor, yaw, blocks), dt);

  if (playing) helpTime += dt;
  // La ayuda de a pie sale la primera vez que se pisa el suelo, y quita la otra.
  const afoot = playing && flight.mode === 'ground' && groundTime < HELP_TURN;
  if (afoot) groundTime += dt;
  groundHelp.classList.toggle('on', afoot);
  helps.forEach((h, i) => h.classList.toggle('on', playing && !afoot && Math.floor(helpTime / HELP_TURN) === i));
  toastLeft = Math.max(0, toastLeft - dt);
  toast.classList.toggle('on', playing && toastLeft > 0);
  hint.classList.toggle('on', playing && flight.returning);
  composer.render();
}

let last = performance.now();
renderer.setAnimationLoop((now) => {
  const took = Math.max(0, (now - last) / 1000), dt = Math.min(0.1, took);
  last = now;
  if (playing && settings.quality === 'auto' && pace.frame(took)) { resize(); showLevel(); }
  // En pausa se detiene todo; antes de empezar, el héroe flota ante la luna.
  if (started && !playing) {
    if (stir <= 0) return;
    // Al elegir héroe en pausa solo se mueve la cámara.
    stir -= dt;
    draw(dt);
    return;
  }
  time += dt;
  advance(dt);
  draw(dt);
});

const start = $<HTMLButtonElement>('play');
start.textContent = 'Volar';
start.disabled = false;
start.focus({ preventScroll: true });

if (import.meta.env.DEV) {
  Object.assign(window, {
    dev: {
      get flight() { return flight; }, controls, chase, renderer, settings, blocks, clouds, mist, sea, sky, bloom, effects, moonlight, figures, physics, pick, get hero() { return hero; }, get who() { return who.id; }, scene, glass, charger, release, shock, city, trees, shards, rocks, props, audio, composer,
      /** Juega sin capturar el mouse, para poder probar desde fuera. */
      play: () => setPlaying(true),
      pause: () => setPlaying(false),
      place: (x: number, y: number, z: number) => { flight = newFlight({ x, y, z }); before = { x, y, z }; hero.reset(); effects.reset(); chase.reset(); },
      run: (seconds: number) => { for (let t = 0; t < seconds; t += STEP) { time += STEP; advance(STEP); draw(STEP); } return { ...flight.pos, speed: length(flight.vel), mode: flight.mode }; },
    },
  });
}
