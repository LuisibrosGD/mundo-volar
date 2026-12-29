import { clamp } from './vec';

/** Hasta dónde se puede mirar arriba o abajo, en radianes. */
export const PITCH_MAX = 1.5;
const BACK = 9;

/** Mirada libre: ver a otro lado sin cambiar el rumbo. Al soltar, la vista regresa sola. */
export class Glance {
  /** Cuánto se aparta la vista del rumbo. */
  yaw = 0;
  pitch = 0;
  held = false;

  /** `ahead` es la inclinación del rumbo: la vista completa respeta el mismo tope. */
  turn(dYaw: number, dPitch: number, ahead: number): void {
    this.yaw += dYaw;
    this.pitch = clamp(ahead + this.pitch + dPitch, -PITCH_MAX, PITCH_MAX) - ahead;
  }
  ease(dt: number): void {
    if (this.held || (this.yaw === 0 && this.pitch === 0)) return;
    // Regresa por el lado corto aunque se hayan dado varias vueltas.
    this.yaw = Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw)) * Math.exp(-BACK * dt);
    this.pitch *= Math.exp(-BACK * dt);
    if (Math.hypot(this.yaw, this.pitch) < 1e-3) this.yaw = this.pitch = 0;
  }
  clear(): void { this.yaw = this.pitch = 0; this.held = false; }
}
