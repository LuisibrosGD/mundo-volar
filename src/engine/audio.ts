import type { FlightEvent } from '../core/flight';
import type { Bump } from '../core/physics';
import type { WaveKind } from '../core/heroes';
import type { Mix } from '../core/sound';
import { clamp } from '../core/vec';
import { WAVE } from '../core/wave';

type Loop = { filter: BiquadFilterNode; gain: GainNode };

/** Viento, ambiente y golpes, hechos con ruido. No hay archivos de sonido. */
export class Audio {
  private ctx?: AudioContext;
  private master!: GainNode;
  private noise!: AudioBuffer;
  /** Dos salidas: `air`, lo que siempre está, y `hits`, los golpes. Solo los golpes hacen eco. */
  private air!: GainNode;
  private duck!: GainNode;
  private hits!: GainNode;
  private echo!: GainNode;
  private wind!: { body: Loop; hiss: Loop; low: Loop };
  private place!: { cape: Loop; flap: OscillatorNode; city: Loop; seaL: Loop; seaR: Loop; fountain: Loop; rush: Loop; side: StereoPannerNode };
  private ray!: { roar: Loop; tone: OscillatorNode; second: OscillatorNode; gain: GainNode };
  /** Con el tiempo lento todo se oye como bajo el agua. */
  private under!: BiquadFilterNode;
  private sleep = 0;
  private nextCar = 2;
  private gust = 0;
  private lastScrape = 0;
  private lastBump = 0;
  private hum!: { tone: OscillatorNode; second: OscillatorNode; gain: GainNode };
  constructor(private volume: number, private ambient: number) {}

  /** El navegador solo deja sonar después de un clic. */
  start(): void {
    clearTimeout(this.sleep);
    if (this.ctx) {
      void this.ctx.resume();
      this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
      return;
    }
    const ctx = (this.ctx = new AudioContext());
    const squeeze = ctx.createDynamicsCompressor();
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    // Último freno: lo que se pase de fuerte se redondea en vez de tronar.
    const round = ctx.createWaveShaper();
    round.curve = Float32Array.from({ length: 2049 }, (_, i) => { const x = i / 1024 - 1, a = Math.abs(x); return Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.36 * Math.tanh((a - 0.6) / 0.36)); });
    this.under = ctx.createBiquadFilter();
    this.under.type = 'lowpass'; this.under.frequency.value = 20000; this.under.Q.value = 0.4;
    this.master.connect(this.under).connect(squeeze).connect(round).connect(ctx.destination);
    this.air = ctx.createGain(); this.duck = ctx.createGain(); this.hits = ctx.createGain(); this.echo = ctx.createGain();
    this.air.gain.value = this.airGain();
    this.duck.connect(this.air).connect(this.master);
    this.hits.connect(this.master);
    this.echo.gain.value = 0;
    const room = ctx.createConvolver();
    room.buffer = this.street(ctx);
    this.hits.connect(this.echo).connect(room).connect(this.master);

    this.noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    let a = 0, b = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      a = 0.985 * a + 0.15 * w; b = 0.86 * b + 0.3 * w;
      d[i] = (a + b + w * 0.25) * 0.42;
    }
    // Une el final con el principio para que el ciclo no truene.
    const blend = 4000;
    for (let i = 0; i < blend; i++) { const k = i / blend; d[d.length - blend + i] = d[d.length - blend + i] * (1 - k) + d[i] * k; }

    const loop = (type: BiquadFilterType, freq: number, q: number, rate: number, out: AudioNode = this.duck): Loop => {
      const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
      src.buffer = this.noise; src.loop = true; src.playbackRate.value = rate;
      src.loopStart = blend / ctx.sampleRate;
      filter.type = type; filter.frequency.value = freq; filter.Q.value = q;
      gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(out);
      src.start(0, Math.random() * 2);
      return { filter, gain };
    };
    this.wind = { body: loop('bandpass', 250, 0.7, 1), hiss: loop('highpass', 2600, 0.4, 1.1), low: loop('lowpass', 95, 0.8, 0.7) };
    const rayGain = ctx.createGain(), rayTone = ctx.createOscillator(), raySecond = ctx.createOscillator(), dull = ctx.createBiquadFilter();
    rayGain.gain.value = 0; dull.type = 'lowpass'; dull.frequency.value = 900;
    rayTone.type = raySecond.type = 'sawtooth';
    rayTone.connect(dull); raySecond.connect(dull); dull.connect(rayGain).connect(this.hits);
    rayTone.start(); raySecond.start();
    this.ray = { roar: loop('bandpass', 700, 0.7, 1, this.hits), tone: rayTone, second: raySecond, gain: rayGain };
    /** Hace que un ruido suba y baje solo: olas, tela. */
    const sway = (freq: number, depth: number, shape: OscillatorType = 'sine', pan = 0) => {
      const o = ctx.createOscillator(), d = ctx.createGain(), g = ctx.createGain(), p = ctx.createStereoPanner();
      o.type = shape; o.frequency.value = freq; d.gain.value = depth; g.gain.value = 1 - depth; p.pan.value = pan;
      o.connect(d).connect(g.gain); g.connect(p).connect(this.duck); o.start();
      return { o, g };
    };
    const flap = sway(9, 0.48, 'triangle'), side = ctx.createStereoPanner();
    side.connect(this.duck);
    // Dos olas a destiempo, una por lado.
    this.place = {
      cape: loop('bandpass', 420, 1.1, 0.9, flap.g), flap: flap.o,
      city: loop('bandpass', 170, 0.6, 0.6),
      seaL: loop('lowpass', 620, 0.3, 0.8, sway(0.11, 0.42, 'sine', -0.6).g), seaR: loop('lowpass', 760, 0.3, 0.95, sway(0.083, 0.42, 'sine', 0.6).g),
      fountain: loop('bandpass', 1900, 0.5, 1.2), rush: loop('bandpass', 900, 0.6, 1.15, side), side,
    };
    const humGain = ctx.createGain(), soft = ctx.createBiquadFilter();
    humGain.gain.value = 0; soft.type = 'lowpass'; soft.frequency.value = 520;
    const tone = ctx.createOscillator(), second = ctx.createOscillator();
    tone.type = second.type = 'sawtooth';
    tone.connect(soft); second.connect(soft); soft.connect(humGain).connect(this.hits);
    tone.start(); second.start();
    this.hum = { tone, second, gain: humGain };
  }

  /** El eco de una calle: ruido que se apaga, más opaco al final. */
  private street(ctx: AudioContext): AudioBuffer {
    const n = Math.floor(ctx.sampleRate * 1.7), b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      let soft = 0;
      for (let i = Math.floor(ctx.sampleRate * 0.03); i < n; i++) {
        const k = i / n;
        soft += (Math.random() * 2 - 1 - soft) * (0.55 - k * 0.45);
        d[i] = soft * Math.exp(-k * 6) * (1 - k);
      }
    }
    return b;
  }

  /** Baja en un instante y luego se detiene: cortar de golpe tronaría. */
  pause(): void {
    clearTimeout(this.sleep);
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
    this.sleep = window.setTimeout(() => void this.ctx!.suspend(), 120);
  }

  // Con el ajuste normal, 0.8, el ambiente queda en 1.
  private airGain(): number { return this.ambient * 1.25; }
  setVolume(v: number): void { this.volume = v; }
  setAmbient(v: number): void { this.ambient = v; if (this.ctx) this.air.gain.setTargetAtTime(this.airGain(), this.ctx.currentTime, 0.05); }

  /** Una muestra al mover el volumen en el menú, donde todo está en silencio. */
  sample(what: 'volume' | 'ambient'): void {
    this.start();
    if (what === 'volume') { this.thump(110, 34, 0.5, 0.9); this.burst('lowpass', 1400, 90, 0.5, 0.6); }
    else this.swell(300, 900, 0.8, 0.6, this.duck);
    this.sleep = window.setTimeout(() => this.pause(), 900);
  }

  update(m: Mix, dt: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, k = clamp(m.speed);
    const to = (p: AudioParam, v: number, ease = 0.08) => p.setTargetAtTime(v, t, ease);
    this.gust += ((Math.random() * 2 - 1) - this.gust) * Math.min(1, dt * 5);
    const { body, hiss, low } = this.wind, p = this.place;
    to(body.filter.frequency, 210 + k * 1150 + this.gust * (70 + k * 260), 0.06);
    to(body.gain.gain, m.calm * 0.085 + Math.pow(k, 1.15) * 0.95 * (1 + this.gust * 0.3), 0.06);
    to(hiss.gain.gain, Math.pow(k, 2) * 0.32);
    to(low.gain.gain, Math.pow(k, 1.6) * 1.1, 0.1);
    to(p.cape.gain.gain, m.cape * 0.34);
    to(p.cape.filter.frequency, 380 + k * 700);
    to(p.flap.frequency, 5 + k * 19, 0.15);
    to(p.city.gain.gain, m.city * 0.15, 0.3);
    to(p.seaL.gain.gain, m.sea * 0.3, 0.3);
    to(p.seaR.gain.gain, m.sea * 0.3, 0.3);
    to(p.fountain.gain.gain, m.fountain * 0.22, 0.15);
    to(p.rush.gain.gain, m.rush * 1.9, 0.035);
    to(p.rush.filter.frequency, 650 + k * 1500, 0.05);
    to(p.side.pan, m.side * 0.8, 0.05);
    to(this.echo.gain, m.echo * 0.55, 0.2);
    this.nextCar -= dt;
    if (this.nextCar <= 0) { this.nextCar = 3 + Math.random() * 6; if (m.city > 0.2) this.car(m.city); }
  }

  /** Un auto que pasa a lo lejos, de lado a lado, y a veces un claxon. */
  private car(near: number): void {
    const ctx = this.ctx!, t = ctx.currentTime, life = 3 + Math.random() * 2, from = Math.random() < 0.5 ? -0.8 : 0.8;
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner();
    src.buffer = this.noise; src.loop = true; src.playbackRate.value = 0.8;
    f.type = 'bandpass'; f.Q.value = 0.8; f.frequency.setValueAtTime(520, t); f.frequency.linearRampToValueAtTime(300, t + life);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(near * 0.13, t + life * 0.45); g.gain.linearRampToValueAtTime(0, t + life);
    p.pan.setValueAtTime(from, t); p.pan.linearRampToValueAtTime(-from, t + life);
    src.connect(f).connect(g).connect(p).connect(this.duck);
    src.start(t, Math.random() * 3); src.stop(t + life);
    if (Math.random() < 0.25) for (const note of [349, 440]) this.ping(note, 0.45, near * 0.012, life * 0.4, 'triangle', p);
  }

  /** Un golpe grande tapa lo demás un momento: así se siente más fuerte. */
  private hush(amount: number, delay = 0): void {
    const t = this.ctx!.currentTime + delay, g = this.duck.gain;
    g.setTargetAtTime(1 - amount * 0.75, t, 0.02);
    g.setTargetAtTime(1, t + 0.25 + amount * 0.3, 0.45);
  }

  private burst(type: BiquadFilterType, from: number, to: number, life: number, gain: number, delay = 0, out: AudioNode = this.hits): void {
    const ctx = this.ctx!, t = ctx.currentTime + delay;
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.noise; src.loop = true;
    f.type = type; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + life);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + life);
    src.connect(f).connect(g).connect(out);
    src.start(t, Math.random() * 3); src.stop(t + life);
  }

  /** Ruido que crece y se corta de golpe. */
  private swell(from: number, to: number, life: number, gain: number, out: AudioNode = this.hits): void {
    const ctx = this.ctx!, t = ctx.currentTime, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.noise; src.loop = true;
    f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + life);
    g.gain.setValueAtTime(0.01, t); g.gain.exponentialRampToValueAtTime(gain, t + life * 0.95); g.gain.linearRampToValueAtTime(0, t + life);
    src.connect(f).connect(g).connect(out);
    src.start(t, Math.random() * 3); src.stop(t + life);
  }

  /** Cambio de héroe. */
  swap(): void {
    if (!this.ctx) return;
    this.burst('bandpass', 500, 2400, 0.28, 0.5);
    this.thump(120, 60, 0.18, 0.5);
  }

  private thump(from: number, to: number, life: number, gain: number, delay = 0): void {
    const ctx = this.ctx!, t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + life);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + life);
    o.connect(g).connect(this.hits);
    o.start(t); o.stop(t + life);
  }

  /** Zumbido que sube mientras se carga la onda. */
  charge(level: number, kind: WaveKind): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    // Grave para la roca, más agudo y tembloroso para el espectro.
    const base = kind === 'quake' ? 30 + level * 26 : kind === 'pull' ? 98 + level * 150 + Math.sin(t * 38) * 7 : 46 + level * 64;
    this.hum.tone.frequency.setTargetAtTime(base, t, 0.03);
    this.hum.second.frequency.setTargetAtTime(base * (kind === 'quake' ? 1.06 : kind === 'pull' ? 2.02 : 1.507), t, 0.03);
    this.hum.gain.gain.setTargetAtTime(level > 0 ? 0.05 + level * 0.2 : 0, t, level > 0 ? 0.05 : 0.015);
  }

  /** El arranque del rayo. */
  beamOn(kind: WaveKind): void {
    if (!this.ctx) return;
    this.hush(0.35);
    if (kind === 'pull') { this.burst('bandpass', 900, 5200, 0.22, 0.55); this.ping(988, 0.35, 0.07, 0); }
    else if (kind === 'quake') { this.thump(80, 26, 0.45, 0.9); this.burst('lowpass', 700, 120, 0.4, 0.9); }
    else { this.thump(130, 48, 0.28, 0.6); this.burst('bandpass', 380, 1900, 0.28, 0.7); }
  }

  /** El rayo mientras sale. Si toca algo, ruge más. */
  beam(level: number, kind: WaveKind, touching: boolean): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, r = this.ray, to = (p: AudioParam, v: number, ease = 0.03) => p.setTargetAtTime(v, t, ease);
    const [note, ratio, noise, roar, tone] = kind === 'pull' ? [196, 1.505, 2700, 0.3, 0.1] : kind === 'quake' ? [41, 1.04, 210, 0.8, 0.17] : [73, 1.5, 620, 0.75, 0.13];
    const shake = Math.sin(t * 31) * 0.02 + Math.random() * 0.03;
    to(r.tone.frequency, note * (1 + shake));
    to(r.second.frequency, note * ratio * (1 - shake));
    to(r.roar.filter.frequency, noise * (touching ? 1.25 : 1) * (1 + shake * 4));
    to(r.roar.gain.gain, level * roar * (touching ? 1 : 0.65));
    to(r.gain.gain, level * tone);
  }

  /** Telequinesis: toma algo, o avisa que no hay nada que tomar. */
  grab(count: number, kind: WaveKind): void {
    if (!this.ctx) return;
    if (!count) { this.thump(150, 90, 0.12, 0.25); return; }
    this.swell(180, kind === 'pull' ? 1700 : kind === 'quake' ? 420 : 900, 0.35, 0.6);
    this.thump(kind === 'quake' ? 60 : 95, 38, 0.35, 0.6);
    if (kind === 'pull') this.ping(659, 0.5, 0.06, 0.05);
  }
  hurl(kind: WaveKind): void {
    if (!this.ctx) return;
    this.hush(0.4);
    this.burst('bandpass', 2200, 260, 0.4, 0.9);
    this.thump(kind === 'quake' ? 90 : 130, 30, 0.4, 0.9);
    if (kind === 'pull') this.ping(988, 0.4, 0.07, 0);
  }

  ram(kind: WaveKind): void {
    if (!this.ctx) return;
    this.hush(0.6);
    this.thump(kind === 'quake' ? 95 : 150, 32, 0.45, 1);
    this.burst('bandpass', kind === 'pull' ? 700 : 320, kind === 'pull' ? 4200 : 1900, 0.4, 0.9);
    this.burst('lowpass', 1500, 90, 0.6, 0.6, 0.05);
  }

  /** Tiempo lento: al empezar todo se hunde; al terminar, sale a flote. */
  slowing(on: boolean): void {
    if (!this.ctx) return;
    if (on) { this.thump(210, 24, 1.1, 0.9); this.burst('bandpass', 2600, 160, 0.9, 0.6); }
    else { this.swell(200, 2400, 0.45, 0.5); this.thump(50, 120, 0.3, 0.4); }
  }
  slow(level: number): void {
    if (this.ctx) this.under.frequency.setTargetAtTime(20000 * Math.pow(0.055, level), this.ctx.currentTime, 0.04);
  }
  /** Latido, mientras dura. */
  beat(): void { if (this.ctx) { this.thump(62, 40, 0.16, 0.5); this.thump(56, 36, 0.18, 0.36, 0.2); } }

  /** Un poder elegido en el aro. */
  choose(): void { if (this.ctx) { this.ping(587, 0.12, 0.08, 0.04); this.ping(880, 0.22, 0.08, 0.1); } }

  wave(power: number, kind: WaveKind): void {
    if (!this.ctx) return;
    this.hush(0.4 + power * 0.6, kind === 'pull' ? WAVE.pull : 0);
    if (kind === 'pull') {
      // Aspira hacia adentro y luego suelta un golpe frío, como campana.
      const at = WAVE.pull;
      this.swell(240, 2600, at, 0.9 + power * 0.5);
      this.thump(190, 34, 0.6 + power * 0.5, 0.9 + power * 0.5, at);
      this.burst('highpass', 5200, 1300, 0.8 + power * 0.7, 0.45 + power * 0.3, at);
      for (const [k, f] of [523, 784, 1175, 1568].entries()) this.ping(f, 1.5 + power, 0.09 / (1 + k * 0.4), at + k * 0.012);
      return;
    }
    if (kind === 'quake') {
      this.thump(92, 15, 1.3 + power, 1.3 + power * 0.8);
      this.burst('lowpass', 900 + power * 900, 38, 1.6 + power * 1.4, 1.2 + power * 0.8);
      // Rocas que truenan y luego caen.
      for (let i = 0; i < 5; i++) this.burst('bandpass', 1500 - i * 170, 190, 0.12 + Math.random() * 0.12, 0.8, i * 0.05 + Math.random() * 0.03);
      for (let i = 0; i < 6 + power * 12; i++) this.burst('bandpass', 260 + Math.random() * 420, 120, 0.12 + Math.random() * 0.14, 0.2 + Math.random() * 0.35, 0.7 + Math.random() * 1.6);
      return;
    }
    this.thump(135, 20, 0.9 + power, 1 + power * 0.8);
    this.burst('lowpass', 1600 + power * 2200, 55, 1 + power * 1.3, 0.9 + power * 0.8);
    this.burst('bandpass', 260, 2100, 0.35 + power * 0.3, 0.7);
  }

  glass(amount: number): void {
    if (!this.ctx) return;
    this.burst('highpass', 3800, 5200, 0.4 + amount * 0.5, 0.45 * amount, 0.02);
    for (let i = 0; i < 6 + amount * 16; i++) this.ping(2300 + Math.random() * 5200, 0.05 + Math.random() * 0.16, 0.05 * amount, Math.random() * (0.5 + amount * 0.9));
  }

  private ping(freq: number, life: number, gain: number, delay: number, type: OscillatorType = 'sine', out: AudioNode = this.hits): void {
    const ctx = this.ctx!, t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + life);
    o.connect(g).connect(out);
    o.start(t); o.stop(t + life + 0.01);
  }

  bump(b: Bump, distance: number, side: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, loud = b.strength / (1 + distance / 30);
    if (loud < 0.05 || t - this.lastBump < 0.05) return;
    this.lastBump = t;
    const out = this.ctx.createStereoPanner();
    out.pan.value = side * 0.8;
    out.connect(this.hits);
    if (b.type === 'splash') this.burst('bandpass', 1300, 350, 0.6, loud, 0, out);
    else if (b.kind === 'crate' || b.kind === 'bench') this.burst('bandpass', 700, 260, 0.13, loud * 1.3, 0, out);
    else {
      this.burst('lowpass', 1900, 160, 0.3, loud * 1.4, 0, out);
      for (const f of [310, 523, 867]) this.ping(f * (0.85 + Math.random() * 0.3), 0.22, loud * 0.12, 0, 'triangle', out);
    }
  }

  /** Todo vuelve a su lugar: el golpe, al revés. */
  rewind(): void {
    if (!this.ctx) return;
    this.burst('bandpass', 300, 2600, 0.75, 0.6);
    for (let i = 0; i < 8; i++) this.ping(1500 + i * 420, 0.12, 0.03, 0.25 + i * 0.055);
  }

  on(e: FlightEvent): void {
    if (!this.ctx) return;
    const s = e.strength;
    if (e.type === 'boom') { this.hush(1); this.thump(110, 24, 1.4, 1.5); this.burst('lowpass', 2600, 60, 2.2, 1.6); this.burst('lowpass', 700, 50, 2.6, 0.7, 0.16); }
    else if (e.type === 'impact') { this.thump(95, 22, 0.7 + s, 0.8 + s); this.burst('lowpass', 900 + s * 1500, 60, 0.8 + s * 1.3, 0.7 + s); }
    else if (e.type === 'crash' || e.type === 'ram') { this.thump(140, 40, 0.4, 0.8 + s * 0.6); this.burst('lowpass', 3200, 180, 0.6 + s * 0.4, 0.8 + s * 0.6); }
    else if (e.type === 'splash') { this.burst('bandpass', 1500, 320, 0.9 + s, 0.8 + s); this.thump(80, 30, 0.4, 0.4 + s * 0.6); }
    else if (e.type === 'takeoff') { this.burst('bandpass', 260, 1300, 0.55, 0.7); this.thump(80, 35, 0.3, 0.5); }
    else if (e.type === 'jump') { this.burst('bandpass', 420, 900 + s * 900, 0.16 + s * 0.35, 0.3 + s * 0.5); this.thump(110, 60 - s * 28, 0.12 + s * 0.4, 0.3 + s * 0.8); }
    else if (e.type === 'land') this.thump(90, 40, 0.18 + s * 0.3, 0.35 + s * 0.8);
    else if (e.type === 'scrape' && this.ctx.currentTime - this.lastScrape > 0.09) {
      this.lastScrape = this.ctx.currentTime;
      this.burst('bandpass', 2400, 1500, 0.16, 0.22 + s * 0.2);
    }
  }
}
