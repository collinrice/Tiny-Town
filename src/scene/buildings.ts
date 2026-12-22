import * as THREE from 'three';
import type { Kind } from '../game/rules';
import { Kit, ball, box, cone, cyl, dome, gable, ring, slab } from './kit';

/**
 * Every building is modelled here from simple shapes. One tile is 1 × 1 unit.
 * The camera looks from +x/+z, so doors and signs go on those two sides.
 */
export interface Model {
  body: THREE.BufferGeometry;
  windows: THREE.BufferGeometry | null;
  /** A part that keeps turning, such as windmill sails. */
  spin?: { geometry: THREE.BufferGeometry; at: [number, number, number]; yaw: number };
  height: number;
}

const LOT = 0.05;
const kit = (lot: string) => new Kit().add(slab(0.93, LOT, 0.14), lot);

const bush = (k: Kit, x: number, z: number, r: number, color: string) => k.add(ball(r, 2), color, { at: [x, LOT + r * 0.6, z] });

function flower(k: Kit, x: number, z: number, petal: string, h = 0.09) {
  k.add(cyl(0.008, 0.008, h, 5), '#5aa55a', { at: [x, LOT, z] });
  k.add(ball(0.034, 1), petal, { at: [x, LOT + h, z], scale: [1, 0.7, 1] });
  k.add(ball(0.015, 1), '#fff1b0', { at: [x, LOT + h + 0.022, z] });
}

function cottage(variant: number): Model {
  const [roof, ridge, wall, door] = [
    ['#f0705c', '#d9553f', '#fff3dc', '#4f9d94'],
    ['#f58a63', '#df6c45', '#fdeee0', '#6a86c9'],
    ['#e8607a', '#cf4763', '#fff0e4', '#5b9e6b'],
  ][variant % 3];
  const k = kit('#a5d47a');
  // Garden path from the door to the street
  k.add(box(0.13, 0.014, 0.2, 0.006), '#f4dfb8', { at: [0.02, LOT, 0.36] });
  k.add(box(0.58, 0.05, 0.5, 0.02), '#d9c2a3', { at: [0, LOT, -0.02] });
  k.add(box(0.54, 0.34, 0.46, 0.035), wall, { at: [0, LOT + 0.03, -0.02] });
  k.add(gable(0.68, 0.32, 0.64, 0.024), roof, { at: [0, LOT + 0.33, -0.02] });
  // Gable end wall, so the side facing the street is not a plain triangle
  k.add(gable(0.02, 0.23, 0.42, 0.004), wall, { at: [0.335, LOT + 0.355, -0.02] });
  k.add(box(0.7, 0.035, 0.07, 0.016), ridge, { at: [0, LOT + 0.625, -0.02] });
  // Chimney
  k.add(box(0.1, 0.26, 0.1, 0.018), '#e3c7a8', { at: [-0.17, LOT + 0.46, -0.12] });
  k.add(box(0.13, 0.04, 0.13, 0.014), '#c79f80', { at: [-0.17, LOT + 0.7, -0.12] });
  // Door with a round top and a little step
  k.add(box(0.13, 0.17, 0.03, 0.012), door, { at: [0.02, LOT + 0.03, 0.215] });
  k.add(cyl(0.065, 0.065, 0.03, 18), door, { at: [0.02, LOT + 0.2, 0.2], turn: [Math.PI / 2, 0, 0] });
  k.add(ball(0.012, 1), '#ffd76b', { at: [0.058, LOT + 0.12, 0.234] });
  // Windows
  for (const x of [-0.16, 0.185]) {
    k.add(box(0.13, 0.13, 0.02, 0.01), '#ffffff', { at: [x, LOT + 0.12, 0.212] });
    k.glow(box(0.095, 0.095, 0.02, 0.008), { at: [x, LOT + 0.1375, 0.219] });
    k.add(box(0.14, 0.03, 0.045, 0.01), '#c98d62', { at: [x, LOT + 0.09, 0.23] });
    k.add(ball(0.022, 1), '#ff9fb4', { at: [x - 0.035, LOT + 0.13, 0.235] });
    k.add(ball(0.022, 1), '#ffd76b', { at: [x + 0.035, LOT + 0.13, 0.235] });
  }
  k.add(box(0.02, 0.15, 0.16, 0.01), '#ffffff', { at: [0.273, LOT + 0.12, -0.02] });
  k.glow(box(0.02, 0.115, 0.125, 0.008), { at: [0.28, LOT + 0.1375, -0.02] });
  k.glow(cyl(0.045, 0.045, 0.02, 18), { at: [0.342, LOT + 0.43, -0.02], turn: [0, 0, -Math.PI / 2] });
  bush(k, 0.37, 0.3, 0.075, '#6fba5c');
  bush(k, 0.28, 0.37, 0.055, '#84c968');
  bush(k, -0.36, 0.3, 0.065, '#6fba5c');
  return { ...k.build(), height: 0.75 };
}

function garden(): Model {
  const k = kit('#8fcf6d');
  k.add(cyl(0.27, 0.27, 0.012, 28), '#f4dfb8', { at: [0.03, LOT, 0.03] });
  k.add(cyl(0.175, 0.175, 0.02, 28), '#8fcf6d', { at: [0.03, LOT, 0.03] });
  // Low hedge on the two far sides, so the flowers stay visible
  k.add(box(0.8, 0.13, 0.09, 0.04), '#5caa58', { at: [0, LOT, -0.37] });
  k.add(box(0.09, 0.13, 0.72, 0.04), '#5caa58', { at: [-0.37, LOT, 0.02] });
  // Blossom tree
  k.add(cyl(0.03, 0.05, 0.28, 8), '#a9745a', { at: [-0.13, LOT, -0.14] });
  for (const [x, y, z, r, c] of [
    [-0.13, 0.44, -0.14, 0.19, '#ff9fc0'], [0.02, 0.38, -0.12, 0.13, '#ffb3cd'], [-0.25, 0.37, -0.1, 0.12, '#f58bb0'],
    [-0.12, 0.37, 0.01, 0.12, '#ffb9d2'], [-0.08, 0.57, -0.16, 0.12, '#ffc4d9'],
  ] as const) k.add(ball(r, 2), c, { at: [x, y, z] });
  flower(k, 0.3, 0.28, '#ff7d74');
  flower(k, 0.2, 0.35, '#ffd15c', 0.07);
  flower(k, 0.34, 0.15, '#ffffff', 0.07);
  flower(k, 0.08, 0.36, '#b794ee');
  flower(k, 0.35, -0.02, '#ff9fc0', 0.08);
  flower(k, 0.27, -0.16, '#ffd15c');
  flower(k, -0.22, 0.32, '#ff7d74', 0.08);
  flower(k, -0.1, 0.36, '#ffffff', 0.07);
  flower(k, 0.38, 0.36, '#b794ee', 0.08);
  // Bench
  k.add(box(0.2, 0.02, 0.07, 0.008), '#c98d62', { at: [0.08, LOT + 0.07, 0.03] });
  k.add(box(0.2, 0.06, 0.018, 0.008), '#c98d62', { at: [0.08, LOT + 0.1, -0.005] });
  for (const x of [0, 0.16]) k.add(box(0.02, 0.07, 0.06, 0.006), '#8f6248', { at: [x, LOT, 0.03] });
  return { ...k.build(), height: 0.7 };
}

function windmill(): Model {
  const k = kit('#e9cf6e');
  // Rows of wheat
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 7; i++) {
      const x = -0.36 + i * 0.12;
      const z = 0.24 + row * 0.075;
      if (Math.abs(x) < 0.07 && row < 1) continue;
      k.add(cone(0.026, 0.1 + ((i * 7 + row * 3) % 4) * 0.012, 6), (i + row) % 2 ? '#f6dd83' : '#e8bd4c', { at: [x, LOT, z] });
    }
  k.add(cyl(0.235, 0.255, 0.05, 24), '#cdb79c', { at: [-0.04, LOT, -0.1] });
  k.add(cyl(0.155, 0.22, 0.5, 24), '#fff6e6', { at: [-0.04, LOT + 0.04, -0.1] });
  k.add(cyl(0.173, 0.18, 0.03, 24), '#7fb3e6', { at: [-0.04, LOT + 0.4, -0.1] });
  k.add(cyl(0.19, 0.19, 0.03, 24), '#3f7fc4', { at: [-0.04, LOT + 0.53, -0.1] });
  k.add(dome(0.18), '#5597dc', { at: [-0.04, LOT + 0.555, -0.1], scale: [1, 1.05, 1] });
  k.add(ball(0.028, 1), '#ffd76b', { at: [-0.04, LOT + 0.76, -0.1] });
  k.add(box(0.11, 0.16, 0.03, 0.012), '#5597dc', { at: [-0.04, LOT + 0.04, 0.115], turn: [-0.13, 0, 0] });
  k.glow(cyl(0.036, 0.036, 0.03, 16), { at: [-0.04, LOT + 0.31, 0.065], turn: [Math.PI / 2 - 0.13, 0, 0] });
  k.glow(cyl(0.036, 0.036, 0.03, 16), { at: [0.135, LOT + 0.24, -0.1], turn: [0, 0, -Math.PI / 2 + 0.13] });
  k.add(cyl(0.022, 0.022, 0.16, 10), '#a9745a', { at: [0.02, LOT + 0.56, -0.04], turn: [Math.PI / 2, 0, -Math.PI / 4] });

  const s = new Kit(0);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const arm = (g: THREE.BufferGeometry, x: number, y: number, c: string, z = 0) => s.add(g.translate(x, y, z).rotateZ(a), c);
    arm(box(0.022, 0.38, 0.02, 0.006), 0, 0, '#a9745a');
    arm(box(0.1, 0.26, 0.012, 0.005), 0.05, 0.11, '#fffaf0', -0.004);
    arm(box(0.1, 0.03, 0.016, 0.005), 0.05, 0.34, '#ff8d76', -0.004);
    arm(box(0.1, 0.012, 0.018, 0.004), 0.05, 0.2, '#e2cdb0', 0);
  }
  s.add(ball(0.038, 2), '#ffd76b', { at: [0, 0, 0.01] });
  return { ...k.build(), spin: { geometry: s.build().body, at: [0.105, LOT + 0.56, 0.045], yaw: Math.PI / 4 }, height: 0.9 };
}

function bakery(): Model {
  const k = kit('#f0b98d');
  k.add(box(0.7, 0.05, 0.56, 0.02), '#c98d62', { at: [0, LOT, -0.08] });
  k.add(box(0.66, 0.4, 0.52, 0.035), '#ffdf8e', { at: [0, LOT + 0.02, -0.08] });
  k.add(box(0.72, 0.065, 0.58, 0.026), '#fff6e2', { at: [0, LOT + 0.41, -0.08] });
  k.add(box(0.6, 0.02, 0.46, 0.008), '#e8a75c', { at: [0, LOT + 0.462, -0.08] });
  // Giant loaf on the roof
  const loaf = LOT + 0.47;
  k.add(box(0.46, 0.17, 0.24, 0.075), '#d98a45', { at: [0, loaf, -0.08], turn: [0, 0.25, 0] });
  for (const x of [-0.13, 0, 0.13])
    k.add(box(0.035, 0.03, 0.17, 0.014), '#ffe3ad', { at: [x * 0.97, loaf + 0.152, -0.08 - x * 0.25], turn: [0, 0.75, 0] });
  // Shop window, door, striped awnings
  k.add(box(0.34, 0.2, 0.02, 0.012), '#ffffff', { at: [-0.12, LOT + 0.07, 0.182] });
  k.glow(box(0.3, 0.16, 0.02, 0.01), { at: [-0.12, LOT + 0.09, 0.189] });
  k.add(box(0.36, 0.03, 0.06, 0.01), '#a9745a', { at: [-0.12, LOT + 0.055, 0.2] });
  for (const [x, c] of [[-0.22, '#e6a052'], [-0.12, '#f3c27a'], [-0.02, '#d98a45']] as const) k.add(ball(0.034, 2), c, { at: [x, LOT + 0.1, 0.21], scale: [1.2, 0.8, 0.8] });
  k.add(box(0.14, 0.24, 0.025, 0.012), '#b86a4b', { at: [0.2, LOT + 0.03, 0.182] });
  k.glow(box(0.08, 0.08, 0.02, 0.01), { at: [0.2, LOT + 0.16, 0.19] });
  const stripe = (i: number) => (i % 2 ? '#fffaf0' : '#f0705c');
  for (let i = 0; i < 8; i++) {
    const x = -0.301 + i * 0.086;
    k.add(box(0.086, 0.022, 0.17, 0.008), stripe(i), { at: [x, LOT + 0.31, 0.25], turn: [0.42, 0, 0] });
    k.add(cyl(0.043, 0.043, 0.02, 14), stripe(i), { at: [x, LOT + 0.283, 0.315], turn: [Math.PI / 2, 0, 0] });
  }
  k.add(box(0.02, 0.16, 0.24, 0.01), '#ffffff', { at: [0.333, LOT + 0.12, -0.1] });
  k.glow(box(0.02, 0.125, 0.205, 0.008), { at: [0.34, LOT + 0.1375, -0.1] });
  // Sacks of flour
  k.add(ball(0.06, 2), '#f7ead2', { at: [0.4, LOT + 0.05, 0.14], scale: [0.9, 1, 0.9] });
  k.add(ball(0.05, 2), '#efdcbb', { at: [0.4, LOT + 0.04, 0.24] });
  return { ...k.build(), height: 0.75 };
}

function fountain(): Model {
  const k = kit('#f1e6d4');
  k.add(cyl(0.4, 0.4, 0.012, 32), '#dccbb3', { at: [0, LOT, 0] });
  k.add(cyl(0.33, 0.35, 0.11, 32), '#fffaf0', { at: [0, LOT, 0] });
  k.add(ring(0.325, 0.032), '#e9dcc6', { at: [0, LOT + 0.11, 0], turn: [Math.PI / 2, 0, 0] });
  k.add(cyl(0.29, 0.29, 0.01, 32), '#55c8de', { at: [0, LOT + 0.108, 0] });
  k.add(ring(0.2, 0.008), '#c8f4f7', { at: [0, LOT + 0.12, 0], turn: [Math.PI / 2, 0, 0] });
  k.add(cyl(0.05, 0.08, 0.24, 16), '#fffaf0', { at: [0, LOT + 0.1, 0] });
  k.add(cyl(0.18, 0.07, 0.07, 28), '#fffaf0', { at: [0, LOT + 0.3, 0] });
  k.add(ring(0.17, 0.018), '#e9dcc6', { at: [0, LOT + 0.37, 0], turn: [Math.PI / 2, 0, 0] });
  k.add(cyl(0.155, 0.155, 0.01, 28), '#7fdcea', { at: [0, LOT + 0.365, 0] });
  k.add(cyl(0.024, 0.04, 0.12, 12), '#fffaf0', { at: [0, LOT + 0.36, 0] });
  k.add(ball(0.042, 2), '#ffd76b', { at: [0, LOT + 0.5, 0] });
  // Curtains of falling water
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.26;
    k.add(cyl(0.012, 0.02, 0.23, 8), '#b5eff5', { at: [Math.cos(a) * 0.185, LOT + 0.12, Math.sin(a) * 0.185] });
  }
  for (const [x, z] of [[0.37, 0.37], [-0.37, 0.37], [0.37, -0.37], [-0.37, -0.37]]) {
    k.add(cyl(0.05, 0.04, 0.06, 12), '#e58f6a', { at: [x, LOT, z] });
    k.add(ball(0.058, 2), '#6fba5c', { at: [x, LOT + 0.09, z] });
    k.add(ball(0.02, 1), '#ff9fc0', { at: [x + 0.03, LOT + 0.125, z + 0.02] });
  }
  return { ...k.build(), height: 0.6 };
}

function belltower(): Model {
  const k = kit('#cfc2e8');
  const [stone, trim, roof] = ['#f8f0fb', '#c9b6e6', '#8c6bc8'];
  k.add(box(0.46, 0.08, 0.46, 0.03), trim, { at: [0, LOT, -0.04] });
  k.add(box(0.37, 0.5, 0.37, 0.035), stone, { at: [0, LOT + 0.06, -0.04] });
  k.add(box(0.43, 0.05, 0.43, 0.02), trim, { at: [0, LOT + 0.54, -0.04] });
  for (const x of [-0.15, 0.15]) for (const z of [-0.15, 0.15]) k.add(box(0.07, 0.2, 0.07, 0.015), stone, { at: [x, LOT + 0.57, z - 0.04] });
  k.add(box(0.45, 0.05, 0.45, 0.02), trim, { at: [0, LOT + 0.76, -0.04] });
  k.add(cone(0.32, 0.34, 4), roof, { at: [0, LOT + 0.8, -0.04], turn: [0, Math.PI / 4, 0] });
  k.add(ball(0.035, 2), '#ffd76b', { at: [0, LOT + 1.15, -0.04] });
  // Bell
  k.add(cyl(0.035, 0.085, 0.11, 18), '#f7bd3f', { at: [0, LOT + 0.605, -0.04] });
  k.add(dome(0.036), '#f7bd3f', { at: [0, LOT + 0.71, -0.04] });
  k.add(ball(0.025, 1), '#d99a2b', { at: [0, LOT + 0.6, -0.04] });
  // Clock faces on both visible sides
  for (const side of [0, 1]) {
    const face = (g: THREE.BufferGeometry, c: string | null, out: number, y: number, dx = 0) => {
      const placed = side ? g.rotateY(Math.PI / 2) : g;
      const at: [number, number, number] = side ? [out, y, -0.04 - dx] : [dx, y, out - 0.04];
      if (c) k.add(placed, c, { at });
      else k.glow(placed, { at });
    };
    const disc = (r: number, h: number) => new THREE.CylinderGeometry(r, r, h, 24).rotateX(Math.PI / 2);
    face(disc(0.105, 0.03), roof, 0.19, LOT + 0.39);
    face(disc(0.083, 0.03), null, 0.196, LOT + 0.39);
    face(box(0.014, 0.06, 0.01, 0.003), '#4b2e4f', 0.214, LOT + 0.388);
    face(box(0.045, 0.014, 0.01, 0.003), '#4b2e4f', 0.214, LOT + 0.383, 0.02);
  }
  k.add(box(0.12, 0.17, 0.03, 0.012), roof, { at: [0, LOT + 0.06, 0.145] });
  k.add(cyl(0.06, 0.06, 0.03, 18), roof, { at: [0, LOT + 0.23, 0.13], turn: [Math.PI / 2, 0, 0] });
  bush(k, 0.33, 0.33, 0.075, '#7cc06a');
  bush(k, -0.34, 0.32, 0.07, '#7cc06a');
  bush(k, 0.35, -0.32, 0.06, '#8fd07a');
  return { ...k.build(), height: 1.2 };
}

function temple(): Model {
  const [marble, warm, gold, roof] = ['#fffdf6', '#f1e7d6', '#f7bd3f', '#58b8a6'];
  const k = kit('#f7e3a8');
  k.add(box(0.84, 0.05, 0.74, 0.016), warm, { at: [0, LOT, 0] });
  k.add(box(0.76, 0.05, 0.66, 0.016), marble, { at: [0, LOT + 0.05, 0] });
  k.add(box(0.68, 0.05, 0.58, 0.016), warm, { at: [0, LOT + 0.1, 0] });
  const floor = LOT + 0.15;
  k.add(box(0.4, 0.33, 0.3, 0.01), '#f6d9a0', { at: [-0.03, floor, -0.04] });
  k.glow(box(0.17, 0.24, 0.02, 0.01), { at: [0, floor, 0.11] });
  k.glow(box(0.02, 0.2, 0.14, 0.01), { at: [0.175, floor + 0.03, -0.04] });
  const column = (x: number, z: number) => {
    k.add(box(0.085, 0.03, 0.085, 0.01), warm, { at: [x, floor, z] });
    k.add(cyl(0.029, 0.035, 0.3, 14), marble, { at: [x, floor + 0.02, z] });
    k.add(box(0.085, 0.035, 0.085, 0.012), gold, { at: [x, floor + 0.31, z] });
  };
  for (const x of [-0.28, -0.093, 0.093, 0.28]) for (const z of [-0.23, 0.23]) column(x, z);
  column(0.28, 0);
  column(-0.28, 0);
  k.add(box(0.72, 0.06, 0.62, 0.016), marble, { at: [0, floor + 0.34, 0] });
  // The gable faces the street
  k.add(gable(0.7, 0.24, 0.8, 0.02), roof, { at: [0, floor + 0.39, 0], turn: [0, Math.PI / 2, 0] });
  k.add(gable(0.02, 0.165, 0.58, 0.004), marble, { at: [0, floor + 0.41, 0.352], turn: [0, Math.PI / 2, 0] });
  k.add(cyl(0.042, 0.042, 0.02, 20), gold, { at: [0, floor + 0.47, 0.36], turn: [Math.PI / 2, 0, 0] });
  k.add(ball(0.04, 2), gold, { at: [0, floor + 0.65, 0.31] });
  k.add(ball(0.04, 2), gold, { at: [0, floor + 0.65, -0.31] });
  return { ...k.build(), height: 0.9 };
}

const makers: Record<Kind, (variant: number) => Model> = { cottage, garden, windmill, bakery, fountain, belltower, temple };
const cache = new Map<string, Model>();

export function model(kind: Kind, variant = 0): Model {
  const key = kind === 'cottage' ? `${kind}${variant % 3}` : kind;
  let m = cache.get(key);
  if (!m) cache.set(key, (m = makers[kind](variant)));
  return m;
}
