import * as THREE from 'three';
import { SIZE, xy } from '../game/rules';
import { Kit, ball, box, cone, cyl, slab } from './kit';

/** Same "random" numbers every time, so the island never changes shape. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

export const cellPosition = (i: number, out = new THREE.Vector3()) => {
  const { x, y } = xy(i);
  return out.set(x - (SIZE - 1) / 2, 0, y - (SIZE - 1) / 2);
};

const material = () => new THREE.MeshLambertMaterial({ vertexColors: true });

function rocks() {
  const r = seeded(11);
  const k = new Kit(0);
  // Soil under the grass, then hanging rock that narrows to a point
  k.add(slab(5.3, 0.34, 0.6, 0.05), '#b98a68', { at: [0, -0.62, 0] });
  k.add(slab(5, 0.3, 0.66, 0.06), '#a27558', { at: [0, -0.86, 0] });
  const stone = ['#a894a8', '#9c879f', '#b5a1b0', '#93809a'];
  const chunk = (x: number, z: number, w: number, h: number, i: number) => {
    const g = new THREE.CylinderGeometry(w, w * 0.16, h, 7, 3);
    const p = g.getAttribute('position');
    for (let v = 0; v < p.count; v++) {
      // Jitter by position so shared corners stay joined
      const n = Math.sin(p.getX(v) * 13.1 + p.getY(v) * 7.7 + p.getZ(v) * 17.3 + i) * 0.09 * w;
      p.setXYZ(v, p.getX(v) + n, p.getY(v), p.getZ(v) - n);
    }
    const flat = g.toNonIndexed();
    flat.computeVertexNormals();
    k.add(flat, stone[i % stone.length], { at: [x, -0.8 - h / 2, z], turn: [0, r() * 6, 0] });
  };
  chunk(0, 0, 2.55, 2.5, 0);
  [[1.5, 1.5, 1.2, 1.55], [-1.6, 1.5, 1.05, 1.1], [1.6, -1.5, 1.05, 1.25], [-1.4, -1.4, 1.1, 1], [2, 0.2, 0.8, 0.95], [0.2, 2, 0.85, 1.15], [0.8, 0.9, 1.2, 2.3]].forEach(
    ([x, z, w, h], i) => chunk(x, z, w, h, i + 1),
  );
  return k.build().body;
}

function lawn() {
  const r = seeded(5);
  const k = new Kit(0);
  k.add(slab(5.54, 0.3, 0.6, 0.07), '#7cc561', { at: [0, -0.35, 0] });
  // Grass hanging over the edge
  for (const side of [0, 1])
    for (let i = 0; i < 16; i++) {
      const a = -2.18 + i * 0.29 + (r() - 0.5) * 0.1;
      const h = 0.13 + r() * 0.2;
      k.add(box(0.29, h, 0.1, 0.05), r() > 0.5 ? '#7cc561' : '#70ba58', side ? { at: [2.725, -0.27 - h, a], turn: [0, Math.PI / 2, 0] } : { at: [a, -0.27 - h, 2.725] });
    }
  const y = -0.05;
  const pine = (x: number, z: number, s: number) => {
    k.add(cyl(0.035, 0.045, 0.14, 8), '#a9745a', { at: [x, y, z], scale: s });
    k.add(cone(0.2, 0.3, 14), '#4fa267', { at: [x, y + 0.1 * s, z], scale: s });
    k.add(cone(0.16, 0.27, 14), '#5bb172', { at: [x, y + 0.26 * s, z], scale: s });
    k.add(cone(0.11, 0.22, 14), '#6bc081', { at: [x, y + 0.42 * s, z], scale: s });
  };
  pine(-2.56, -2.56, 1.0);
  pine(-2.62, -2.2, 0.62);
  pine(-2.2, -2.62, 0.68);
  pine(-2.63, 1.5, 0.55);
  pine(1.5, -2.63, 0.58);
  for (const [x, z, s, c] of [[-2.62, -0.4, 0.11, '#64b75c'], [-0.5, -2.62, 0.11, '#64b75c'], [-2.6, 2.4, 0.1, '#74c566'], [2.42, -2.6, 0.1, '#74c566'], [2.62, 2.2, 0.08, '#64b75c'], [2.1, 2.63, 0.07, '#74c566']] as const) {
    k.add(ball(s, 2), c, { at: [x, y + s * 0.55, z] });
    k.add(ball(s * 0.7, 2), c, { at: [x + s * 0.8, y + s * 0.4, z + s * 0.2] });
  }
  for (const [x, z] of [[2.62, -1.2], [2.63, 0.6], [-1.5, 2.62], [0.7, 2.63], [2.62, 1.5]]) {
    k.add(ball(0.03, 1), '#fffaf0', { at: [x, y + 0.03, z] });
    k.add(ball(0.03, 1), '#ffd15c', { at: [x + 0.06, y + 0.025, z - 0.08] });
  }
  return k.build().body;
}

function tufts(i: number) {
  const r = seeded(100 + i * 37);
  const k = new Kit(0);
  const n = 1 + Math.floor(r() * 3);
  for (let j = 0; j < n; j++) {
    const x = (r() - 0.5) * 0.6;
    const z = (r() - 0.5) * 0.6;
    if (r() > 0.55) {
      k.add(ball(0.028, 1), ['#fffaf0', '#ffd15c', '#ff9fc0'][Math.floor(r() * 3)], { at: [x, 0.05, z], scale: [1, 0.7, 1] });
      k.add(cyl(0.007, 0.007, 0.05, 4), '#5aa55a', { at: [x, 0, z] });
    } else {
      for (const [dx, t] of [[-0.02, 0.3], [0, 0], [0.02, -0.3]]) k.add(cone(0.014, 0.085, 5), '#5fb254', { at: [x + dx, 0, z - dx], turn: [0, 0, t] });
    }
  }
  return k.build().body;
}

interface Tile {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  tuft: THREE.Mesh;
  base: THREE.Color;
  lift: number;
  mood: 'plain' | 'reach' | 'chosen' | 'good' | 'bad';
  covered: boolean;
}

export type Mood = Tile['mood'];
const MOODS: Record<Mood, { color?: string; mix: number; lift: number }> = {
  plain: { mix: 0, lift: 0 },
  reach: { color: '#f4f8b4', mix: 0.55, lift: 0.015 },
  chosen: { color: '#fff6c9', mix: 0.95, lift: 0.05 },
  good: { color: '#fff3a6', mix: 0.9, lift: 0.03 },
  bad: { color: '#ff9c8d', mix: 0.85, lift: 0.0 },
};

export class Island {
  readonly group = new THREE.Group();
  readonly tiles: Tile[] = [];

  constructor() {
    const under = new THREE.Mesh(rocks(), material());
    const top = new THREE.Mesh(lawn(), material());
    top.receiveShadow = top.castShadow = under.receiveShadow = true;
    this.group.add(under, top);

    const tile = slab(0.95, 0.09, 0.13, 0.018);
    const tuftMaterial = material();
    for (let i = 0; i < SIZE * SIZE; i++) {
      const base = new THREE.Color((xy(i).x + xy(i).y) % 2 ? '#9fdc7a' : '#afe48a');
      const mesh = new THREE.Mesh(tile, new THREE.MeshLambertMaterial({ color: base }));
      mesh.receiveShadow = true;
      cellPosition(i, mesh.position);
      const tuft = new THREE.Mesh(tufts(i), tuftMaterial);
      tuft.position.copy(mesh.position);
      tuft.castShadow = true;
      this.group.add(mesh, tuft);
      this.tiles.push({ mesh, tuft, base, lift: 0, mood: 'plain', covered: false });
    }
  }

  update(dt: number, time: number) {
    const ease = 1 - Math.exp(-dt * 18);
    for (const t of this.tiles) {
      const m = MOODS[t.mood];
      const pulse = t.mood === 'chosen' ? 0.8 + 0.2 * Math.sin(time * 6) : 1;
      tint.copy(t.base);
      if (m.color) tint.lerp(target.set(m.color), m.mix * pulse);
      t.mesh.material.color.lerp(tint, ease);
      t.lift += (m.lift - t.lift) * ease;
      t.mesh.position.y = -0.09 + t.lift;
      const s = THREE.MathUtils.lerp(t.tuft.scale.x, t.covered || t.mood === 'chosen' ? 0.001 : 1, ease);
      t.tuft.scale.setScalar(s);
      t.tuft.position.y = t.lift;
    }
  }
}
const tint = new THREE.Color();
const target = new THREE.Color();
