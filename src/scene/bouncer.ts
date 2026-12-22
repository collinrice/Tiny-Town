import * as THREE from 'three';

/**
 * A toy that falls, lands, squashes and wobbles. Everything that bounces in the
 * game is one of these, so overlapping animations blend instead of fighting.
 */
export class Bouncer {
  readonly group = new THREE.Group();
  /** Height above the ground. */
  y = 0;
  vy = 0;
  /** 0 is at rest, positive is squashed flat, negative is stretched tall. */
  squash = 0;
  private vSquash = 0;
  /** Overall size, which springs towards `size`. */
  scale = 1;
  size = 1;
  private vScale = 0;
  /** Shivering, for unhappy neighbours. */
  shiver = 0;
  hovering = false;
  onLand?: () => void;
  readonly home = new THREE.Vector3();

  poke(amount: number) {
    this.vSquash += amount;
  }

  hop(speed: number) {
    this.vy = Math.max(this.vy, speed);
    this.poke(-speed * 1.2);
  }

  update(dt: number, time: number) {
    if (this.hovering) {
      const target = 0.2 + Math.sin(time * 3.6) * 0.035;
      this.y += (target - this.y) * (1 - Math.exp(-dt * 16));
      this.vy = 0;
    } else if (this.y > 0 || this.vy > 0) {
      this.vy -= 21 * dt;
      this.y += this.vy * dt;
      if (this.y <= 0) {
        const speed = -this.vy;
        this.y = 0;
        this.vy = 0;
        this.poke(speed * 2.1);
        const landed = this.onLand;
        this.onLand = undefined;
        landed?.();
      }
    }
    this.vSquash += (-340 * this.squash - 13 * this.vSquash) * dt;
    this.squash = THREE.MathUtils.clamp(this.squash + this.vSquash * dt, -0.35, 0.42);
    this.vScale += (420 * (this.size - this.scale) - 24 * this.vScale) * dt;
    this.scale = Math.max(0.0001, this.scale + this.vScale * dt);
    this.shiver = Math.max(0, this.shiver - dt * 2);

    const g = this.group;
    const wide = 1 + this.squash * 0.55;
    g.scale.set(this.scale * wide, this.scale * (1 - this.squash), this.scale * wide);
    const shake = Math.sin(time * 46) * 0.035 * Math.min(1, this.shiver);
    g.position.set(this.home.x + shake, this.home.y + this.y, this.home.z - shake);
    g.visible = this.scale > 0.01;
  }

  get gone() {
    return this.size === 0 && this.scale < 0.02;
  }
}
