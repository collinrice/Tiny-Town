import * as THREE from 'three';
import { Kit, ball, cyl } from './kit';
import { cellPosition } from './island';

function body() {
  const k = new Kit(0.12, 0.1);
  for (const [x, y, z, r] of [[0, 0.15, 0, 0.115], [0.02, 0.16, 0.08, 0.085], [-0.02, 0.16, -0.08, 0.09], [0.07, 0.15, 0.02, 0.08], [-0.07, 0.15, 0, 0.08], [0, 0.22, -0.02, 0.085], [0, 0.21, 0.06, 0.07]])
    k.add(ball(r, 2), '#fffdf7', { at: [x, y, z] });
  k.add(ball(0.068, 2), '#5d4a5e', { at: [0, 0.2, 0.16], scale: [0.9, 1, 0.95] });
  k.add(ball(0.05, 2), '#fffdf7', { at: [0, 0.262, 0.13] });
  for (const s of [-1, 1]) {
    k.add(ball(0.03, 1), '#5d4a5e', { at: [s * 0.072, 0.215, 0.135], scale: [1.2, 0.55, 0.7] });
    k.add(ball(0.0145, 1), '#ffffff', { at: [s * 0.027, 0.214, 0.215] });
    k.add(ball(0.0085, 1), '#2f2030', { at: [s * 0.027, 0.214, 0.227] });
    k.add(ball(0.014, 1), '#ff9fb4', { at: [s * 0.042, 0.186, 0.208], scale: [1, 0.7, 0.6] });
    for (const z of [-0.06, 0.06]) k.add(cyl(0.017, 0.017, 0.08, 8), '#5d4a5e', { at: [s * 0.05, 0, z] });
  }
  return k.build().body;
}

/** Sheep graze on empty tiles and hop out of the way of builders. */
export class Sheep {
  readonly mesh = new THREE.Mesh(Sheep.geometry ??= body(), new THREE.MeshLambertMaterial({ vertexColors: true }));
  private static geometry?: THREE.BufferGeometry;
  /** The tile it stands on, or null when it has moved to its cloud. */
  cell: number | null = null;
  private from = new THREE.Vector3();
  private to = new THREE.Vector3();
  private step = 1;
  private yaw = Math.random() * 2;
  private wait = 2 + Math.random() * 4;
  private squash = 0;

  constructor(private cloudSeat: THREE.Object3D, private readonly offset: THREE.Vector3) {
    this.mesh.castShadow = true;
  }

  private seat(cell: number | null, out: THREE.Vector3) {
    return cell === null ? this.cloudSeat.getWorldPosition(out) : cellPosition(cell, out).add(this.offset);
  }

  sendTo(cell: number | null, instantly = false) {
    if (cell === this.cell && !instantly) return;
    this.cell = cell;
    this.from.copy(this.mesh.position);
    this.step = instantly ? 1 : 0;
    this.seat(cell, this.to);
    if (instantly) this.mesh.position.copy(this.to);
    else this.yaw = Math.atan2(this.to.x - this.from.x, this.to.z - this.from.z);
  }

  update(dt: number, time: number, free: () => number[]) {
    const m = this.mesh;
    this.seat(this.cell, this.to);
    if (this.step < 1) {
      const before = this.step;
      this.step = Math.min(1, this.step + dt * 2.1);
      m.position.lerpVectors(this.from, this.to, this.step);
      m.position.y += Math.sin(this.step * Math.PI) * 0.75;
      this.squash = -0.18 * Math.sin(this.step * Math.PI);
      if (before < 1 && this.step >= 1) this.squash = 0.3;
    } else {
      m.position.copy(this.to);
      this.squash += (Math.sin(time * 2.4) * 0.025 - this.squash) * (1 - Math.exp(-dt * 9));
      this.wait -= dt;
      if (this.wait < 0) {
        this.wait = 3 + Math.random() * 5;
        const options = free();
        if (this.cell !== null && options.length && Math.random() < 0.6) this.sendTo(options[Math.floor(Math.random() * options.length)]);
        // Otherwise turn towards the camera, give or take
        else this.yaw = Math.PI / 4 + (Math.random() - 0.5) * 1.6;
      }
    }
    let turn = this.yaw - m.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    m.rotation.y += turn * (1 - Math.exp(-dt * 10));
    m.scale.set(1.25 * (1 + this.squash * 0.5), 1.25 * (1 - this.squash), 1.25 * (1 + this.squash * 0.5));
  }
}
