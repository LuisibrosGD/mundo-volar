import { Glance, PITCH_MAX } from '../core/glance';
import { clamp } from '../core/vec';
import { NO_INPUT, type Input } from '../core/flight';
import type { Settings } from '../core/settings';

type Key = 'forward' | 'back' | 'left' | 'right' | 'up' | 'down' | 'boost' | 'drop';
const KEYS: Record<string, Key> = {
  KeyW: 'forward', ArrowUp: 'forward', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right', Space: 'up', KeyQ: 'down', KeyC: 'drop', ShiftLeft: 'boost', ShiftRight: 'boost',
};

export class Controls {
  readonly input: Input = { ...NO_INPUT };
  /** Con el clic derecho se mira a otro lado sin cambiar el rumbo. */
  readonly glance = new Glance();
  active = false;
  /** En la pantalla de elegir héroe: ahí solo funcionan 1, 2 y 3. */
  picking = false;
  private pressed = false;
  private tapped = false;
  /** Con el aro abierto, el mouse elige y las demás teclas esperan. */
  private choosing = false;
  /** Teclas por leer. Un toque más corto que un paso del juego, o dos muy seguidos, también cuentan. */
  private queue: [Key, boolean][] = [];
  /** Qué hacer al presionar R. */
  onReset: () => void = () => {};
  /** Qué hacer al presionar 1, 2 o 3. Recibe 0, 1 o 2. */
  onPick: (n: number) => void = () => {};
  /** Abrir y cerrar el aro con E, y mover el mouse mientras tanto. */
  onWheel: (open: boolean) => void = () => {};
  onChoose: (dx: number, dy: number) => void = () => {};
  constructor(private readonly settings: Settings) {
    addEventListener('mousedown', (e) => {
      if (!this.active) return;
      if (e.button === 0) this.pressed = this.tapped = true;
      if (e.button === 2) this.glance.held = true;
    });
    addEventListener('mouseup', (e) => {
      if (e.button === 0) this.pressed = false;
      if (e.button === 2) this.glance.held = false;
    });
    addEventListener('contextmenu', (e) => { if (this.active) e.preventDefault(); });
    addEventListener('keydown', (e) => {
      if (e.code === 'KeyE' && this.active) { if (!e.repeat && !this.choosing) { this.choosing = true; this.onWheel(true); } return; }
      if (e.code === 'KeyR' && this.active && !this.choosing && !e.repeat && !e.ctrlKey && !e.metaKey) { this.onReset(); return; }
      const pick = /^(?:Digit|Numpad)([123])$/.exec(e.code);
      if (pick && (this.active || this.picking) && !this.choosing && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { this.onPick(Number(pick[1]) - 1); return; }
      const key = KEYS[e.code];
      if (!key || !this.active) return;
      e.preventDefault();
      if (!e.repeat) this.queue.push([key, true]);
    });
    addEventListener('keyup', (e) => {
      if (e.code === 'KeyE' && this.choosing) { this.settle(); this.onWheel(false); return; }
      const key = KEYS[e.code];
      if (key && this.active) this.queue.push([key, false]);
    });
    // Al salir de la ventana el navegador no avisa que se soltó la tecla.
    addEventListener('blur', () => this.release());
    addEventListener('mousemove', (e) => {
      // Chrome a veces manda un salto enorme al capturar el mouse.
      if (!this.active || Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
      if (this.choosing) { this.onChoose(e.movementX, e.movementY); return; }
      const k = 0.0021 * this.settings.sense;
      const yaw = -e.movementX * k, pitch = -e.movementY * k * (this.settings.invert ? -1 : 1);
      if (this.glance.held) { this.glance.turn(yaw, pitch, this.input.pitch); return; }
      this.input.yaw += yaw;
      this.input.pitch = clamp(this.input.pitch + pitch, -PITCH_MAX, PITCH_MAX);
    });
  }
  /** Hacia dónde ve la cámara: el rumbo más la mirada libre. */
  get view(): { yaw: number; pitch: number } {
    return { yaw: this.input.yaw + this.glance.yaw, pitch: clamp(this.input.pitch + this.glance.pitch, -PITCH_MAX, PITCH_MAX) };
  }
  /** Al cerrar el aro solo cuenta cómo quedó cada tecla: lo que se tocó mientras tanto no se repite. */
  private settle(): void {
    this.choosing = this.tapped = false;
    const end = new Map(this.queue);
    this.queue = [...end].filter(([key, on]) => this.input[key] !== on);
  }
  /** Pasa a `input` lo que se presionó o soltó: un cambio por tecla en cada paso. */
  read(): void {
    const seen = new Set<Key>();
    this.queue = this.queue.filter(([key, on]) => {
      if (seen.has(key)) return true;
      seen.add(key);
      this.input[key] = on;
      return false;
    });
  }
  /** Si se está cargando la onda. Un clic más corto que un paso del juego también cuenta. */
  takeHold(): boolean {
    const on = this.pressed || this.tapped;
    this.tapped = false;
    return on;
  }
  release(): void {
    this.pressed = this.tapped = this.choosing = this.glance.held = false;
    this.queue = [];
    for (const key of Object.values(KEYS)) this.input[key] = false;
  }
}
