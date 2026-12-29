import * as THREE from 'three';
import { clipDistance, distanceFor, fovFor } from '../core/camera';
import { FLIGHT } from '../core/flight';
import type { Settings } from '../core/settings';
import { clamp, length, lookDir, scale, type Vec } from '../core/vec';
import type { Box } from '../core/world';

/** Sigue al héroe por detrás. El mouse manda de inmediato; lo que se retrasa es el cuerpo. */
export class ChaseCamera {
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.3, 12000);
  /** Qué tan cerca quedó: muy pegada a una pared conviene ocultar al héroe. */
  distance = 4.6;
  /** 1 cuando se ve al héroe de frente en el menú: se acerca y baja. */
  front = 0;
  /** Verdadero al lanzar el rayo: se asoma sobre el hombro, o el cuerpo lo taparía. */
  aiming = false;
  private shoulder = 0;
  private readonly slow = new THREE.Vector3();
  private trauma = 0;
  private kick = 0;
  private speed = 0;
  private roll = 0;

  shake(amount: number): void { this.trauma = clamp(this.trauma + amount); }
  /** Vibración pareja mientras algo la sostenga. */
  hum(amount: number): void { this.trauma = Math.max(this.trauma, amount); }
  /** Tirón de apertura al romper la barrera. */
  punch(): void { this.kick = 1; }

  update(pos: Vec, vel: Vec, yaw: number, pitch: number, bank: number, dt: number, time: number, boxes: readonly Box[], s: Settings): void {
    const ease = (rate: number) => 1 - Math.exp(-rate * dt);
    this.speed += (length(vel) - this.speed) * ease(5);
    this.slow.lerp(new THREE.Vector3(vel.x, vel.y, vel.z), ease(4.5));
    const lag = new THREE.Vector3(vel.x, vel.y, vel.z).sub(this.slow).multiplyScalar(-0.022).clampLength(0, 1.8);

    const back = scale(lookDir(yaw, pitch), -1);
    const fast = clamp(this.speed / FLIGHT.max);
    const pivot = { x: pos.x, y: pos.y + 0.85 + fast * 0.55 - this.front * 0.8, z: pos.z };
    this.shoulder += (+this.aiming - this.shoulder) * ease(this.aiming ? 9 : 4);
    if (this.shoulder > 0.005) {
      const right = { x: Math.cos(yaw), y: 0, z: -Math.sin(yaw) }, side = clipDistance(pivot, right, 1.75 * this.shoulder, boxes);
      pivot.x += right.x * side;
      pivot.z += right.z * side;
      pivot.y += 0.25 * this.shoulder;
    }
    const want = (distanceFor(this.speed) + this.kick * 2) * (1 - this.front * 0.22);
    const free = clipDistance(pivot, back, want, boxes);
    // Entra de golpe para no cruzar la pared y sale despacio para no saltar.
    this.distance = free < this.distance ? free : this.distance + (free - this.distance) * ease(5);

    const cam = this.camera;
    const room = clamp(this.distance / want);
    cam.position.set(
      pivot.x + back.x * this.distance + lag.x * room,
      Math.max(0.7, pivot.y + back.y * this.distance + lag.y * room),
      pivot.z + back.z * this.distance + lag.z * room,
    );

    this.trauma = Math.max(0, this.trauma - dt * 1.5);
    this.kick *= Math.exp(-3.2 * dt);
    const rumble = clamp((this.speed - 150) / 100) * 0.0028;
    const amp = (this.trauma * this.trauma * 0.075 + rumble) * s.shake;
    const wave = (k: number) => Math.sin(time * 37 * k + k * 9) * 0.6 + Math.sin(time * 71 * k + k * 4) * 0.4;
    this.roll += (bank * 0.14 * s.wide - this.roll) * ease(5);
    cam.rotation.set(pitch + wave(1) * amp, yaw + wave(1.13) * amp, this.roll + wave(0.91) * amp, 'YXZ');

    const fov = fovFor(this.speed, s.wide) + this.kick * 9 * s.wide;
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }

  /** Olvida la inercia, por ejemplo al volver al inicio. */
  reset(): void { this.slow.set(0, 0, 0); this.speed = 0; this.trauma = 0; this.kick = 0; }
}
