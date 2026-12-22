import * as THREE from 'three';
import { CELLS, INFO, REACH, type Board, type Effect, type Kind } from '../game/rules';
import { Bouncer } from './bouncer';
import { model } from './buildings';
import { Daylight } from './daylight';
import { Island, cellPosition } from './island';
import { Kit, ball, box, ring } from './kit';
import { Particles } from './particles';
import { Sheep } from './sheep';

const YAW = Math.PI / 4;
const PITCH = THREE.MathUtils.degToRad(42);
const VIEW = new THREE.Vector3(Math.sin(YAW) * Math.cos(PITCH), Math.sin(PITCH), Math.cos(YAW) * Math.cos(PITCH));
const RIGHT = new THREE.Vector3(Math.cos(YAW), 0, -Math.sin(YAW));
const UP = new THREE.Vector3().crossVectors(VIEW, RIGHT).normalize();
/** World units that must fit across the screen, and above and below the middle of the board. */
const FIT_WIDTH = 7.42;
const FIT_ABOVE = 3.2;
/** Down to the bottom of the hanging sign. */
const FIT_BELOW = 3.55;

/** A point given in screen directions, in world units, `near` towards the camera. */
const onScreen = (x: number, y: number, near: number) =>
  new THREE.Vector3().addScaledVector(RIGHT, x).addScaledVector(UP, y).addScaledVector(VIEW, near);

interface Building extends Bouncer {
  kind: Kind;
  cell: number;
  spinner?: THREE.Mesh;
  windUp: number;
  puff: number;
}

export interface Pick {
  cell: number | null;
  onGhost: boolean;
}

export class Stage {
  readonly particles = new Particles();
  /** Called every frame, so the interface can keep labels pinned to the world. */
  onFrame?: () => void;

  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 60);
  private daylight = new Daylight();
  /** Everything that dips when a building lands. */
  private world = new THREE.Group();
  private island = new Island();
  private sheep: Sheep[] = [];
  private clouds: { group: THREE.Group; x: number; y: number; near: number; speed: number; phase: number }[] = [];
  private solid = new THREE.MeshLambertMaterial({ vertexColors: true });
  private buildings: (Building | null)[] = Array(CELLS).fill(null);
  private leaving: Bouncer[] = [];
  private ghost: Building | null = null;
  private gift: { box: Bouncer; lid: THREE.Object3D; opening: number; wiggle: number } | null = null;
  private sign = new THREE.Group();
  private signSwing = 0;
  private signSpeed = 0;
  private dip = 0;
  private dipSpeed = 0;
  private time = 0;
  private last = 0;
  private timers: { at: number; run: () => void }[] = [];
  private insets = { top: 120, bottom: 220 };
  private shown = { top: 120, bottom: 220 };
  private width = 1;
  private height = 1;
  private unit = 50;
  private celebrating = 0;
  private fireworks = 0;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setClearColor(0x000000, 0);

    this.camera.position.copy(VIEW).multiplyScalar(26);
    this.camera.lookAt(0, 0, 0);
    this.world.add(this.island.group, this.particles.group);
    this.scene.add(this.daylight.backdrop, this.daylight.sun, this.daylight.fill, this.world);
    this.makeClouds();
    this.makeSign();
  }

  start() {
    const frame = (now: number) => {
      requestAnimationFrame(frame);
      const dt = Math.min(0.034, (now - this.last) / 1000 || 0.016);
      this.last = now;
      this.update(dt);
      this.renderer.render(this.scene, this.camera);
    };
    requestAnimationFrame(frame);
  }

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2.5));
    this.renderer.setSize(width, height, false);
    this.shown = { ...this.insets };
    this.frameCamera();
  }

  /** The parts of the screen covered by the interface. */
  setInsets(top: number, bottom: number) {
    this.insets = { top, bottom };
  }

  private frameCamera() {
    const { top, bottom } = this.shown;
    const free = this.height - top - bottom;
    this.unit = Math.min(this.width / FIT_WIDTH, free / (FIT_ABOVE + FIT_BELOW), 92);
    const cx = this.width / 2;
    const cy = top + (free - (FIT_ABOVE + FIT_BELOW) * this.unit) / 2 + FIT_ABOVE * this.unit;
    const c = this.camera;
    c.left = -cx / this.unit;
    c.right = (this.width - cx) / this.unit;
    c.top = cy / this.unit;
    c.bottom = -(this.height - cy) / this.unit;
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
  }

  get lost() {
    return this.renderer.getContext().isContextLost();
  }

  after(seconds: number, run: () => void) {
    this.timers.push({ at: this.time + seconds, run });
  }

  // --- Reading the screen -------------------------------------------------

  /** Screen position, in CSS pixels, of a point above a tile. */
  project(cell: number, height: number) {
    const p = cellPosition(cell);
    p.y = height + this.world.position.y;
    p.project(this.camera);
    return { x: ((p.x + 1) / 2) * this.width, y: ((1 - p.y) / 2) * this.height };
  }

  pick(x: number, y: number): Pick {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((x / this.width) * 2 - 1, 1 - (y / this.height) * 2), this.camera);
    const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    let cell: number | null = null;
    if (hit) {
      const cx = Math.floor(hit.x + 2.5);
      const cy = Math.floor(hit.z + 2.5);
      if (cx >= 0 && cx < 5 && cy >= 0 && cy < 5) cell = cy * 5 + cx;
    }
    let onGhost = false;
    if (this.ghost) {
      // The floating building covers part of the tile behind it. People tap what
      // they see, so its middle counts as its own tile.
      const p = this.project(this.ghost.cell, 0.4);
      onGhost = cell === this.ghost.cell || ((x - p.x) / (this.unit * 0.36)) ** 2 + ((y - p.y) / (this.unit * 0.33)) ** 2 < 1;
    }
    return { cell, onGhost };
  }

  // --- Buildings ----------------------------------------------------------

  private make(kind: Kind, cell: number): Building {
    const m = model(kind, cell * 7 + Math.floor(cell / 5));
    const b = Object.assign(new Bouncer(), { kind, cell, windUp: 0, puff: Math.random() }) as Building;
    const body = new THREE.Mesh(m.body, this.solid);
    body.castShadow = body.receiveShadow = true;
    b.group.add(body);
    if (m.windows) b.group.add(new THREE.Mesh(m.windows, this.daylight.windowMaterial));
    if (m.spin) {
      const holder = new THREE.Group();
      holder.position.set(...m.spin.at);
      holder.rotation.y = m.spin.yaw;
      b.spinner = new THREE.Mesh(m.spin.geometry, this.solid);
      b.spinner.castShadow = true;
      b.spinner.rotation.z = Math.random() * 6;
      holder.add(b.spinner);
      b.group.add(holder);
    }
    if (kind !== 'garden') {
      const halo = new THREE.Mesh(HALO, this.daylight.haloMaterial);
      halo.position.set(0.12, 0.07, 0.12);
      halo.renderOrder = 5;
      b.group.add(halo);
    }
    cellPosition(cell, b.home);
    this.world.add(b.group);
    return b;
  }

  private free = () => {
    const taken = new Set(this.sheep.map((s) => s.cell));
    return this.buildings.flatMap((b, i) => (b || i === this.ghost?.cell || taken.has(i) ? [] : [i]));
  };

  private shoo(cell: number) {
    for (const s of this.sheep) {
      if (s.cell !== cell) continue;
      const options = this.free();
      s.sendTo(options.length ? options[Math.floor(Math.random() * options.length)] : null);
    }
  }

  /** Shows a town without playing it, one gentle pop at a time. */
  setBoard(board: Board) {
    board.forEach((kind, i) => {
      if (!kind) return;
      const b = (this.buildings[i] = this.make(kind, i));
      this.island.tiles[i].covered = true;
      b.scale = 0;
      b.size = 0;
      this.after(0.25 + (i % 5 + Math.floor(i / 5)) * 0.05, () => (b.size = 1));
    });
    this.setTime(board, true);
    const options = this.free().sort(() => Math.random() - 0.5);
    this.sheep.forEach((s, i) => s.sendTo(options[i] ?? null, true));
  }

  setTime(board: Board, instantly = false) {
    this.daylight.set(board.filter(Boolean).length / CELLS, instantly);
  }

  showGhost(cell: number, kind: Kind, effects: Effect[]) {
    if (this.ghost?.cell === cell) return;
    if (this.ghost) this.dismiss(this.ghost);
    const g = (this.ghost = this.make(kind, cell));
    g.hovering = true;
    g.y = 0.5;
    g.scale = 0.55;
    g.poke(-3);
    this.shoo(cell);
    this.paint();
    this.island.tiles[cell].mood = 'chosen';
    for (const j of REACH[INFO[kind].reach][cell]) this.island.tiles[j].mood = 'reach';
    for (const e of effects) {
      const points = e.gives + e.gets;
      this.island.tiles[e.cell].mood = points > 0 ? 'good' : 'bad';
      const b = this.buildings[e.cell];
      if (!b) continue;
      if (points > 0) b.hop(1.1);
      else b.shiver = 1.2;
    }
  }

  hideGhost() {
    if (this.ghost) this.dismiss(this.ghost);
    this.ghost = null;
    this.paint();
  }

  /** Marks what a finished building is looking at. */
  inspect(cell: number) {
    const b = this.buildings[cell];
    if (!b) return;
    this.paint();
    for (const j of REACH[INFO[b.kind].reach][cell]) this.island.tiles[j].mood = 'reach';
    this.island.tiles[cell].mood = 'good';
  }

  paint() {
    for (const t of this.island.tiles) t.mood = 'plain';
  }

  private dismiss(b: Bouncer) {
    b.size = 0;
    this.leaving.push(b);
  }

  /** Drops the floating building onto its tile. */
  build(onLand: () => void) {
    const g = this.ghost;
    if (!g) return;
    this.ghost = null;
    this.buildings[g.cell] = g;
    this.paint();
    this.island.tiles[g.cell].covered = true;
    g.hovering = false;
    g.size = 1;
    g.vy = 3.1;
    g.poke(-5);
    g.onLand = () => {
      this.particles.dust(g.home);
      if (!this.calm.matches) {
        this.dipSpeed -= 1.5;
        this.signSpeed += 1.6;
      }
      for (const b of this.buildings) {
        if (!b || b === g) continue;
        const d = b.home.distanceTo(g.home);
        this.after(d * 0.045, () => b.poke(5.5 / (0.7 + d)));
      }
      onLand();
    };
  }

  hop(cell: number, points = 1) {
    const b = this.buildings[cell];
    if (!b) return;
    if (points < 0) b.shiver = 1.3;
    else b.hop(1.9 + Math.min(points, 6) * 0.12);
  }

  petals(cell: number, count: number) {
    if (!this.calm.matches) this.particles.petals(cellPosition(cell), count);
  }

  clearTown() {
    this.celebrating = this.fireworks = 0;
    this.hideGhost();
    this.particles.clear();
    this.buildings.forEach((b, i) => {
      if (!b) return;
      this.buildings[i] = null;
      this.after(((i % 5) + Math.floor(i / 5)) * 0.022, () => {
        b.hop(3.4);
        b.size = 0;
        this.leaving.push(b);
        this.island.tiles[i].covered = false;
      });
    });
    this.daylight.set(0);
    this.after(0.4, () => {
      const options = this.free().sort(() => Math.random() - 0.5);
      this.sheep.forEach((s, i) => s.sendTo(options[i] ?? null));
    });
  }

  celebrate(best: boolean) {
    for (let i = 0; i < CELLS; i++) {
      const wave = (i % 5) + Math.floor(i / 5);
      this.after(0.15 + wave * 0.075, () => this.hop(i, 5));
    }
    this.celebrating = 9;
    if (best) {
      this.fireworks = 5.5;
      if (!this.calm.matches) this.after(0.2, () => this.particles.confetti(new THREE.Vector3(0, 0.6, 0), 2.6, 120));
    }
  }

  // --- The gift -----------------------------------------------------------

  showGift() {
    const b = new Bouncer();
    const base = new Kit(0.18, 0.2)
      .add(box(0.95, 0.72, 0.95, 0.05), '#ef6a5b')
      .add(box(0.2, 0.725, 0.965, 0.012), '#fff3d6')
      .add(box(0.965, 0.725, 0.2, 0.012), '#fff3d6');
    for (const [x, y] of [[-0.3, 0.18], [0.3, 0.32], [-0.28, 0.5], [0.28, 0.1], [0.32, 0.56]]) {
      base.add(ball(0.045, 2), '#ffd9a8', { at: [x, y, 0.47], scale: [1, 1, 0.3] });
      base.add(ball(0.045, 2), '#ffd9a8', { at: [0.47, y, x], scale: [0.3, 1, 1] });
    }
    const top = new Kit(0)
      .add(box(1.06, 0.2, 1.06, 0.05), '#f98272')
      .add(box(0.22, 0.207, 1.075, 0.012), '#fff3d6')
      .add(box(1.075, 0.207, 0.22, 0.012), '#fff3d6')
      .add(ring(0.15, 0.05), '#ffe2a0', { at: [-0.13, 0.32, 0.13], turn: [0, Math.PI / 4, 0.5], scale: [1.15, 0.85, 1] })
      .add(ring(0.15, 0.05), '#ffe2a0', { at: [0.13, 0.32, -0.13], turn: [0, Math.PI / 4, -0.5], scale: [1.15, 0.85, 1] })
      .add(ball(0.09, 2), '#ffd15c', { at: [0, 0.25, 0] });
    const mesh = (k: Kit) => {
      const m = new THREE.Mesh(k.build().body, this.solid);
      m.castShadow = m.receiveShadow = true;
      return m;
    };
    const lid = mesh(top);
    lid.position.y = 0.68;
    b.group.add(mesh(base), lid);
    b.y = 7;
    b.size = b.scale = 1.75;
    b.onLand = () => {
      this.particles.dust(new THREE.Vector3());
      this.dipSpeed -= 2.4;
      this.signSpeed += 2.4;
    };
    this.world.add(b.group);
    this.sheep.forEach((s, i) => s.sendTo([23, 9][i], true));
    this.gift = { box: b, lid, opening: 0, wiggle: 2.4 };
  }

  openGift() {
    const g = this.gift;
    if (!g || g.opening) return;
    g.opening = 0.001;
    g.box.poke(9);
    this.after(0.12, () => this.particles.confetti(new THREE.Vector3(0, 1.4, 0), 2.1, 130, 6));
    this.after(1.5, () => {
      g.box.size = 0;
      this.leaving.push(g.box);
      this.gift = null;
    });
  }

  // --- Scenery ------------------------------------------------------------

  private makeClouds() {
    const material = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.16 });
    const cloud = (puffs: number[][], scale: number) => {
      const group = new THREE.Group();
      const k = new Kit(0);
      for (const [x, y, r] of puffs) k.add(ball(r, 4), '#fff', { at: [x, y, 0], scale: [1, 0.86, 0.8] });
      const m = new THREE.Mesh(k.build().body, material);
      m.quaternion.copy(this.camera.quaternion);
      group.add(m);
      group.scale.setScalar(scale);
      this.scene.add(group);
      return group;
    };
    const a = [[-0.75, 0, 0.36], [-0.3, 0.2, 0.5], [0.25, 0.12, 0.44], [0.72, -0.02, 0.32], [0.05, -0.1, 0.4]];
    const b = [[-0.5, 0, 0.32], [0, 0.16, 0.44], [0.48, 0, 0.34]];
    const wide = [[-1.2, -0.02, 0.36], [-0.7, 0.16, 0.5], [-0.05, 0.28, 0.58], [0.6, 0.12, 0.48], [1.15, -0.02, 0.34], [0.2, -0.12, 0.45], [-0.5, -0.12, 0.4]];
    for (const [shape, scale, x, y, near, speed] of [
      [a, 0.8, -2.7, 4.6, -16, 0.07], [b, 0.6, 2.4, 3.7, -16, 0.05], [b, 0.8, 3.1, 5.9, -16, 0.06],
      [wide, 1.1, 2.7, -4.6, 7, -0.05], [a, 1, -2.9, -4.7, 7, 0.045], [wide, 1.3, 0.3, -5.9, 8, 0.04], [wide, 1.1, -2.4, -1.6, -14, 0.03],
    ] as const)
      this.clouds.push({ group: cloud(shape as number[][], scale), x, y, near, speed, phase: x * 3 });

    // This one stays put, and is where the sheep go when the town is full
    const home = cloud([[-0.62, 0, 0.3], [-0.2, 0.06, 0.4], [0.28, 0.05, 0.38], [0.66, -0.02, 0.28]], 0.82);
    this.clouds.push({ group: home, x: -2.75, y: -2.45, near: 6.5, speed: 0, phase: 1 });
    for (const [i, x] of [-0.32, 0.36].entries()) {
      const seat = new THREE.Object3D();
      seat.position.copy(onScreen(x, 0.26, 0.4));
      home.add(seat);
      const s = new Sheep(seat, new THREE.Vector3(i ? 0.12 : -0.12, 0, i ? -0.1 : 0.14));
      this.sheep.push(s);
      this.scene.add(s.mesh);
    }
  }

  private makeSign() {
    const wood = new Kit(0)
      .add(box(1.72, 0.5, 0.07, 0.03), '#c98d62', { at: [0, -0.25, 0] })
      .add(box(1.6, 0.38, 0.03, 0.02), '#ffefcb', { at: [0, -0.19, 0.03] });
    for (const x of [-0.6, 0.6]) {
      wood.add(box(0.025, 0.36, 0.025, 0.01), '#f4dfb8', { at: [x, 0.22, 0] });
      wood.add(ball(0.035, 1), '#ffd76b', { at: [x, 0.17, 0.04] });
    }
    const board = new THREE.Mesh(wood.build().body, this.solid);
    board.castShadow = true;

    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 256;
    const g = c.getContext('2d')!;
    g.font = '190px "Bagel Fat One"';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#6d4038';
    g.fillText('Elysium', 512, 140);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    const text = new THREE.Mesh(new THREE.PlaneGeometry(1.52, 0.38), new THREE.MeshLambertMaterial({ map, transparent: true }));
    text.position.set(0, 0, 0.066);
    this.sign.add(board, text);
    this.sign.position.set(2.72, -0.74, 2.72);
    this.sign.rotation.y = YAW;
    this.world.add(this.sign);
  }

  // --- Every frame --------------------------------------------------------

  private update(dt: number) {
    this.time += dt;
    const { time } = this;
    const due = this.timers.filter((t) => t.at <= time);
    if (due.length) {
      this.timers = this.timers.filter((t) => t.at > time);
      due.forEach((t) => t.run());
    }

    if (Math.abs(this.shown.top - this.insets.top) + Math.abs(this.shown.bottom - this.insets.bottom) > 0.2) {
      const k = 1 - Math.exp(-dt * 7);
      this.shown.top += (this.insets.top - this.shown.top) * k;
      this.shown.bottom += (this.insets.bottom - this.shown.bottom) * k;
      this.frameCamera();
    }

    this.daylight.update(dt, time, this.width / this.height);
    this.island.update(dt, time);

    this.dipSpeed += (-130 * this.dip - 9 * this.dipSpeed) * dt;
    this.dip += this.dipSpeed * dt;
    this.world.position.y = this.dip + (this.calm.matches ? 0 : Math.sin(time * 0.9) * 0.035);
    this.signSpeed += (-38 * this.signSwing - 1.6 * this.signSpeed + Math.sin(time * 1.3) * 0.18) * dt;
    this.signSwing += this.signSpeed * dt;
    this.sign.rotation.z = this.signSwing * 0.35;

    for (const b of this.buildings) if (b) this.live(b, dt);
    if (this.ghost) this.live(this.ghost, dt);
    this.leaving = this.leaving.filter((b) => {
      b.update(dt, time);
      if (!b.gone) return true;
      b.group.removeFromParent();
      return false;
    });

    const g = this.gift;
    if (g) {
      if (g.opening) {
        g.opening += dt;
        const t = g.opening;
        g.lid.position.set(-0.9 * t, 0.68 + 6.2 * t - 7.5 * t * t, 0.9 * t);
        g.lid.rotation.set(t * 3, 0, t * 2.4);
        g.lid.scale.setScalar(Math.max(0.001, 1 - Math.max(0, t - 0.7) * 1.6));
      } else if ((g.wiggle -= dt) < 0) {
        g.wiggle = 1.7;
        g.box.hop(2.3);
      }
      g.box.update(dt, time);
    }

    for (const c of this.clouds) {
      c.x += c.speed * dt;
      const edge = this.width / this.unit / 2 + 2.2;
      if (c.speed && Math.abs(c.x) > edge) c.x = -Math.sign(c.speed) * edge;
      c.group.position.copy(onScreen(c.x, c.y + Math.sin(time * 0.6 + c.phase) * 0.07, c.near));
      c.group.updateMatrixWorld();
    }
    for (const s of this.sheep) s.update(dt, time, this.free);
    this.party(dt);
    this.particles.update(dt);
    this.onFrame?.();
  }

  private live(b: Building, dt: number) {
    b.update(dt, this.time);
    if (b.spinner) {
      b.windUp = Math.max(0, b.windUp + (Math.abs(b.squash) * 26 - b.windUp) * dt * 3);
      b.spinner.rotation.z -= dt * (0.9 + b.windUp);
    }
    if (b.y > 0.02 || b.scale < 0.9) return;
    b.puff -= dt;
    if (b.puff > 0) return;
    const p = b.home.clone();
    if (b.kind === 'fountain') {
      b.puff = 0.07;
      this.particles.drop(p.add(new THREE.Vector3(0, 0.56, 0)));
    } else if (b.kind === 'cottage') {
      b.puff = 0.42;
      // One chimney in three is lit, or it looks like snow
      if (b.cell % 3 === 0) this.particles.smoke(p.add(new THREE.Vector3(-0.17, 0.82, -0.12)));
    } else if (b.kind === 'garden') {
      b.puff = 0.8 + Math.random();
      if (this.daylight.night > 0.4) this.particles.firefly(p.add(new THREE.Vector3(Math.random() - 0.5, 0.2 + Math.random() * 0.4, Math.random() - 0.5)));
    } else b.puff = 5;
  }

  private lanternTimer = 0;
  private fireworkTimer = 0;

  private party(dt: number) {
    if (this.celebrating > 0) {
      this.celebrating -= dt;
      if ((this.lanternTimer -= dt) < 0) {
        this.lanternTimer = 0.16;
        const a = Math.random() * 5 - 2.5;
        const b = Math.random() * 5 - 2.5;
        this.particles.lantern(new THREE.Vector3(a, 0.7, b));
      }
    }
    if (this.fireworks > 0) {
      this.fireworks -= dt;
      if ((this.fireworkTimer -= dt) < 0) {
        this.fireworkTimer = 0.5;
        const top = this.camera.top;
        this.particles.firework(onScreen((Math.random() - 0.5) * 5, top * (0.5 + Math.random() * 0.35), -12), RIGHT, UP);
      }
    }
  }

  // --- Pictures for the interface ------------------------------------------

  /** Draws one building on a transparent background. */
  portrait(kind: Kind, size: number): HTMLCanvasElement {
    const scene = new THREE.Scene();
    const light = new THREE.DirectionalLight('#fff7e6', 2.8);
    light.position.set(0.4, 5, 4);
    scene.add(light, new THREE.HemisphereLight('#e4f4ff', '#e0cfae', 1.65));
    const m = model(kind);
    const windows = new THREE.MeshBasicMaterial({ color: '#8cc3da' });
    scene.add(new THREE.Mesh(m.body, this.solid));
    if (m.windows) scene.add(new THREE.Mesh(m.windows, windows));
    if (m.spin) {
      const s = new THREE.Mesh(m.spin.geometry, this.solid);
      s.position.set(...m.spin.at);
      s.rotation.set(0, m.spin.yaw, 0.5, 'YXZ');
      scene.add(s);
    }
    const half = 0.71;
    const middle = kind === 'belltower' ? 0.34 : 0.24;
    const zoom = kind === 'belltower' ? 1.13 : 1;
    const cam = new THREE.OrthographicCamera(-half * zoom, half * zoom, half * zoom + middle, -half * zoom + middle, 1, 20);
    cam.position.copy(VIEW).multiplyScalar(8);
    cam.lookAt(0, 0, 0);
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(size, size, false);
    this.renderer.render(scene, cam);
    const out = document.createElement('canvas');
    out.width = out.height = size;
    out.getContext('2d')!.drawImage(this.canvas, 0, 0);
    windows.dispose();
    return out;
  }
}

const HALO = new THREE.PlaneGeometry(1.7, 1.7).rotateX(-Math.PI / 2);
