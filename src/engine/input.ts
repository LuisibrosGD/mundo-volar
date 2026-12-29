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
  active = false;
  /** En la pantalla de elegir héroe: ahí solo funcionan 1, 2 y 3. */
  picking = false;
  private pressed = false;
  private tapped = false;
  /** Teclas por leer. Un toque más corto que un paso del juego, o dos muy seguidos, también cuentan. */
  private queue: [Key, boolean][] = [];
  /** Qué hacer al presionar R. */
  onReset: () => void = () => {};
  /** Qué hacer al presionar 1, 2 o 3. Recibe 0, 1 o 2. */
  onPick: (n: number) => void = () => {};
  constructor(private readonly settings: Settings) {
    addEventListener('mousedown', (e) => { if (this.active && e.button === 0) this.pressed = this.tapped = true; });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.pressed = false; });
    addEventListener('keydown', (e) => {
      if (e.code === 'KeyR' && this.active && !e.repeat && !e.ctrlKey && !e.metaKey) { this.onReset(); return; }
      const pick = /^(?:Digit|Numpad)([123])$/.exec(e.code);
      if (pick && (this.active || this.picking) && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { this.onPick(Number(pick[1]) - 1); return; }
      const key = KEYS[e.code];
      if (!key || !this.active) return;
      e.preventDefault();
      if (!e.repeat) this.queue.push([key, true]);
    });
    addEventListener('keyup', (e) => {
      const key = KEYS[e.code];
      if (key && this.active) this.queue.push([key, false]);
    });
    // Al salir de la ventana el navegador no avisa que se soltó la tecla.
    addEventListener('blur', () => this.release());
    addEventListener('mousemove', (e) => {
      // Chrome a veces manda un salto enorme al capturar el mouse.
      if (!this.active || Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
      const k = 0.0021 * this.settings.sense;
      this.input.yaw -= e.movementX * k;
      this.input.pitch = clamp(this.input.pitch - e.movementY * k * (this.settings.invert ? -1 : 1), -1.5, 1.5);
    });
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
    this.pressed = this.tapped = false;
    this.queue = [];
    for (const key of Object.values(KEYS)) this.input[key] = false;
  }
}
