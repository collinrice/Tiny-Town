import * as THREE from 'three';

export interface Puff {
  at: THREE.Vector3;
  velocity: THREE.Vector3;
  color: THREE.ColorRepresentation;
  size: number;
  life: number;
  gravity?: number;
  drag?: number;
  /** Flat pieces tumble like paper, the rest are round. */
  shape?: 'ball' | 'paper';
  /** Grow while fading, like smoke. */
  swell?: number;
  sway?: number;
}

interface Live extends Required<Omit<Puff, 'color' | 'shape'>> {
  age: number;
  seed: number;
}

/** A fixed pool of little moving bits. The oldest piece is reused when it runs out. */
class Pool {
  readonly mesh: THREE.InstancedMesh;
  private live: (Live | null)[];
  private next = 0;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private s = new THREE.Vector3();
  private c = new THREE.Color();

  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, private size: number, private tumble: boolean) {
    this.mesh = new THREE.InstancedMesh(geometry, material, size);
    this.mesh.frustumCulled = false;
    this.live = Array(size).fill(null);
    this.m.makeScale(0, 0, 0);
    for (let i = 0; i < size; i++) {
      this.mesh.setMatrixAt(i, this.m);
      this.mesh.setColorAt(i, this.c.set('#fff'));
    }
  }

  emit(p: Puff) {
    const i = this.next;
    this.next = (i + 1) % this.size;
    this.live[i] = {
      at: p.at.clone(), velocity: p.velocity.clone(), size: p.size, life: p.life,
      gravity: p.gravity ?? 0, drag: p.drag ?? 0, swell: p.swell ?? 0, sway: p.sway ?? 0, age: 0, seed: Math.random() * 100,
    };
    this.mesh.setColorAt(i, this.c.set(p.color));
    this.mesh.instanceColor!.needsUpdate = true;
  }

  update(dt: number) {
    let dirty = false;
    this.live.forEach((p, i) => {
      if (!p) return;
      dirty = true;
      p.age += dt;
      if (p.age >= p.life) {
        this.live[i] = null;
        this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0));
        return;
      }
      p.velocity.y -= p.gravity * dt;
      p.velocity.multiplyScalar(Math.exp(-p.drag * dt));
      p.at.addScaledVector(p.velocity, dt);
      const swing = Math.sin(p.age * 3 + p.seed) * p.sway * dt;
      p.at.x += swing;
      p.at.z -= swing;
      const k = p.age / p.life;
      const size = p.size * (1 + p.swell * k) * Math.min(1, k * 12) * (k > 0.6 ? 1 - ((k - 0.6) / 0.4) ** 2 : 1);
      if (this.tumble) this.q.setFromEuler(this.e.set(p.seed + p.age * 5, p.seed * 2 + p.age * 3, p.age * 4));
      this.mesh.setMatrixAt(i, this.m.compose(p.at, this.q, this.s.setScalar(size)));
    });
    if (dirty) this.mesh.instanceMatrix.needsUpdate = true;
  }

  clear() {
    this.live.forEach((p) => p && (p.age = p.life));
  }
}

/** A paper lantern: wide at the top, brightest near the flame. */
function lanternShape() {
  const g = new THREE.CylinderGeometry(0.95, 0.62, 1.7, 10, 3).toNonIndexed();
  const p = g.getAttribute('position');
  const colors = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const heat = 0.5 - p.getY(i) / 1.7;
    colors.set([1, 0.62 + heat * 0.38, 0.42 + heat * 0.5], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const CONFETTI = ['#ff7d74', '#ffd15c', '#7fcf8e', '#6cc5ea', '#b794ee', '#ff9fc0', '#fffaf0'];

export class Particles {
  readonly group = new THREE.Group();
  private balls = new Pool(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial(), 260, false);
  private papers = new Pool(new THREE.PlaneGeometry(1.6, 1), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), 220, true);
  private lights = new Pool(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial(), 220, false);

  private lanterns = new Pool(lanternShape(), new THREE.MeshBasicMaterial({ vertexColors: true }), 70, false);

  constructor() {
    this.group.add(this.balls.mesh, this.papers.mesh, this.lights.mesh, this.lanterns.mesh);
  }

  update(dt: number) {
    this.balls.update(dt);
    this.papers.update(dt);
    this.lights.update(dt);
    this.lanterns.update(dt);
  }

  clear() {
    this.balls.clear();
    this.papers.clear();
    this.lights.clear();
    this.lanterns.clear();
  }

  dust(at: THREE.Vector3) {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + rand(-0.2, 0.2);
      const v = rand(1.1, 1.9);
      this.balls.emit({
        at: at.clone().add(new THREE.Vector3(Math.cos(a) * 0.4, 0.05, Math.sin(a) * 0.4)),
        velocity: new THREE.Vector3(Math.cos(a) * v, rand(0.3, 0.8), Math.sin(a) * v),
        color: i % 3 ? '#fff6e4' : '#cdeaa9', size: rand(0.04, 0.085), life: rand(0.35, 0.6), drag: 4, swell: 0.5,
      });
    }
  }

  petals(at: THREE.Vector3, count: number) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      this.papers.emit({
        at: at.clone().add(new THREE.Vector3(0, 0.5, 0)),
        velocity: new THREE.Vector3(Math.cos(a) * rand(0.4, 1.5), rand(2, 3.6), Math.sin(a) * rand(0.4, 1.5)),
        color: CONFETTI[i % CONFETTI.length], size: rand(0.045, 0.075), life: rand(0.9, 1.5), gravity: 6, drag: 1.4, sway: 0.8,
      });
    }
  }

  confetti(center: THREE.Vector3, spread: number, count: number, up = 5) {
    for (let i = 0; i < count; i++) {
      this.papers.emit({
        at: center.clone().add(new THREE.Vector3(rand(-spread, spread) * 0.3, 0, rand(-spread, spread) * 0.3)),
        velocity: new THREE.Vector3(rand(-spread, spread), rand(up * 0.6, up * 1.5), rand(-spread, spread)),
        color: CONFETTI[i % CONFETTI.length], size: rand(0.06, 0.1), life: rand(1.8, 3.2), gravity: 5, drag: 1.3, sway: 1.4,
      });
    }
  }

  smoke(at: THREE.Vector3) {
    this.balls.emit({
      at, velocity: new THREE.Vector3(0.09 + rand(-0.02, 0.02), rand(0.24, 0.28), -0.09 + rand(-0.02, 0.02)),
      color: '#fffaf2', size: 0.036, life: 1.5, swell: 1.1,
    });
  }

  drop(at: THREE.Vector3) {
    const a = Math.random() * Math.PI * 2;
    this.balls.emit({
      at, velocity: new THREE.Vector3(Math.cos(a) * 0.36, rand(1, 1.25), Math.sin(a) * 0.36),
      color: '#b9f1f7', size: rand(0.016, 0.024), life: 0.62, gravity: 5,
    });
  }

  firefly(at: THREE.Vector3) {
    this.lights.emit({ at, velocity: new THREE.Vector3(rand(-0.1, 0.1), rand(0.02, 0.1), rand(-0.1, 0.1)), color: '#ffe98f', size: 0.022, life: rand(2, 4), sway: 0.35 });
  }

  lantern(at: THREE.Vector3) {
    this.lanterns.emit({
      at, velocity: new THREE.Vector3(rand(-0.06, 0.06), rand(0.5, 0.85), rand(-0.06, 0.06)),
      color: ['#ffc96b', '#ffb05c', '#ffdc93', '#ff9d7a'][Math.floor(Math.random() * 4)], size: rand(0.07, 0.12), life: rand(6, 10), sway: 0.25,
    });
  }

  firework(at: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3) {
    const color = CONFETTI[Math.floor(Math.random() * 6)];
    for (const [n, speed] of [[18, 2.6], [11, 1.5]]) {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        this.lights.emit({
          at, velocity: right.clone().multiplyScalar(Math.cos(a) * speed).addScaledVector(up, Math.sin(a) * speed),
          color: n > 11 ? color : '#fff3c4', size: 0.05, life: rand(0.9, 1.3), gravity: 0.7, drag: 1.9,
        });
      }
    }
  }
}
