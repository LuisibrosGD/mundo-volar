import { FLIGHT, type FlightEvent } from '../core/flight';
import type { Bump } from '../core/physics';
import type { WaveKind } from '../core/heroes';
import { clamp } from '../core/vec';
import { WAVE } from '../core/wave';

/** Viento y golpes, hechos con ruido. No hay archivos de sonido. */
export class Audio {
  private ctx?: AudioContext;
  private master!: GainNode;
  private noise!: AudioBuffer;
  private wind!: { body: BiquadFilterNode; bodyGain: GainNode; hiss: GainNode; low: GainNode };
  private gust = 0;
  private lastScrape = 0;
  private lastBump = 0;
  private hum!: { tone: OscillatorNode; second: OscillatorNode; gain: GainNode };
  constructor(private volume: number) {}

  /** El navegador solo deja sonar después de un clic. */
  start(): void {
    if (this.ctx) { void this.ctx.resume(); return; }
    const ctx = (this.ctx = new AudioContext());
    const squeeze = ctx.createDynamicsCompressor();
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(squeeze).connect(ctx.destination);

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

    const loop = (type: BiquadFilterType, freq: number, q: number, rate: number) => {
      const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
      src.buffer = this.noise; src.loop = true; src.playbackRate.value = rate;
      src.loopStart = blend / ctx.sampleRate;
      filter.type = type; filter.frequency.value = freq; filter.Q.value = q;
      gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(this.master);
      src.start(0, Math.random() * 2);
      return { filter, gain };
    };
    const body = loop('bandpass', 250, 0.7, 1), hiss = loop('highpass', 2600, 0.4, 1.1), low = loop('lowpass', 95, 0.8, 0.7);
    const humGain = ctx.createGain(), soft = ctx.createBiquadFilter();
    humGain.gain.value = 0; soft.type = 'lowpass'; soft.frequency.value = 520;
    const tone = ctx.createOscillator(), second = ctx.createOscillator();
    tone.type = second.type = 'sawtooth';
    tone.connect(soft); second.connect(soft); soft.connect(humGain).connect(this.master);
    tone.start(); second.start();
    this.hum = { tone, second, gain: humGain };
    this.wind = { body: body.filter, bodyGain: body.gain, hiss: hiss.gain, low: low.gain };
  }

  pause(): void { void this.ctx?.suspend(); }

  setVolume(v: number): void { this.volume = v; if (this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }

  update(speed: number, high: number, dt: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, k = clamp(speed / FLIGHT.max);
    this.gust += ((Math.random() * 2 - 1) - this.gust) * Math.min(1, dt * 5);
    const calm = 0.035 + clamp(high / 400) * 0.05;
    this.wind.body.frequency.setTargetAtTime(210 + k * 1150 + this.gust * (70 + k * 260), t, 0.06);
    this.wind.bodyGain.gain.setTargetAtTime(calm + Math.pow(k, 1.15) * 0.95 * (1 + this.gust * 0.3), t, 0.06);
    this.wind.hiss.gain.setTargetAtTime(Math.pow(k, 2) * 0.32, t, 0.08);
    this.wind.low.gain.setTargetAtTime(Math.pow(k, 1.6) * 1.1, t, 0.1);
  }

  private burst(type: BiquadFilterType, from: number, to: number, life: number, gain: number, delay = 0): void {
    const ctx = this.ctx!, t = ctx.currentTime + delay;
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.noise; src.loop = true;
    f.type = type; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + life);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + life);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random() * 3); src.stop(t + life);
  }

  /** Ruido que crece y se corta de golpe. */
  private swell(from: number, to: number, life: number, gain: number): void {
    const ctx = this.ctx!, t = ctx.currentTime, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.noise; src.loop = true;
    f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + life);
    g.gain.setValueAtTime(0.01, t); g.gain.exponentialRampToValueAtTime(gain, t + life * 0.95); g.gain.linearRampToValueAtTime(0, t + life);
    src.connect(f).connect(g).connect(this.master);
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
    o.connect(g).connect(this.master);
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

  wave(power: number, kind: WaveKind): void {
    if (!this.ctx) return;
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

  private ping(freq: number, life: number, gain: number, delay: number, type: OscillatorType = 'sine'): void {
    const ctx = this.ctx!, t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + life);
    o.connect(g).connect(this.master);
    o.start(t); o.stop(t + life + 0.01);
  }

  bump(b: Bump, distance: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, loud = b.strength / (1 + distance / 30);
    if (loud < 0.05 || t - this.lastBump < 0.05) return;
    this.lastBump = t;
    if (b.type === 'splash') this.burst('bandpass', 1300, 350, 0.6, loud);
    else if (b.kind === 'crate' || b.kind === 'bench') this.burst('bandpass', 700, 260, 0.13, loud * 1.3);
    else {
      this.burst('lowpass', 1900, 160, 0.3, loud * 1.4);
      for (const f of [310, 523, 867]) this.ping(f * (0.85 + Math.random() * 0.3), 0.22, loud * 0.12, 0, 'triangle');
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
    if (e.type === 'boom') { this.thump(110, 24, 1.4, 1.5); this.burst('lowpass', 2600, 60, 2.2, 1.6); this.burst('lowpass', 700, 50, 2.6, 0.7, 0.16); }
    else if (e.type === 'impact') { this.thump(95, 22, 0.7 + s, 0.8 + s); this.burst('lowpass', 900 + s * 1500, 60, 0.8 + s * 1.3, 0.7 + s); }
    else if (e.type === 'crash') { this.thump(140, 40, 0.4, 0.8 + s * 0.6); this.burst('lowpass', 3200, 180, 0.6 + s * 0.4, 0.8 + s * 0.6); }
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
