import * as THREE from 'three';

/** One game is one day. `t` runs from 0 (morning) to 1 (night). */
interface Look {
  t: number;
  top: string;
  mid: string;
  low: string;
  sun: string;
  sunPower: number;
  sky: string;
  ground: string;
  fill: number;
  night: number;
  elevation: number;
}

const LOOKS: Look[] = [
  { t: 0, top: '#5fb4e0', mid: '#a9def0', low: '#ffe9cf', sun: '#fff0d2', sunPower: 2.7, sky: '#dff1ff', ground: '#e8c9a8', fill: 1.55, night: 0, elevation: 46 },
  { t: 0.35, top: '#46a8e2', mid: '#8fd4f2', low: '#dcf6f1', sun: '#fff7e6', sunPower: 2.8, sky: '#e4f4ff', ground: '#e0cfae', fill: 1.6, night: 0, elevation: 58 },
  { t: 0.62, top: '#6a9fd8', mid: '#f6cfa4', low: '#ffb98a', sun: '#ffd9a0', sunPower: 2.8, sky: '#ffe9d6', ground: '#e8b39a', fill: 1.45, night: 0.1, elevation: 40 },
  { t: 0.82, top: '#4b4d9f', mid: '#c977a8', low: '#ffa882', sun: '#ffb08a', sunPower: 2.3, sky: '#f3cfe6', ground: '#cf9aa0', fill: 1.75, night: 0.6, elevation: 30 },
  { t: 1, top: '#1d2259', mid: '#3f3f8c', low: '#9a78bd', sun: '#cfd2ff', sunPower: 1.5, sky: '#cdc4f5', ground: '#e09a86', fill: 1.9, night: 1, elevation: 48 },
];

const SKY_FRAGMENT = /* glsl */ `
  uniform vec3 top, mid, low, sunColor;
  uniform float night, time, aspect, day;
  varying vec2 vUv;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main() {
    float y = vUv.y;
    vec3 c = y > 0.5 ? mix(mid, top, smoothstep(0.5, 1.0, y)) : mix(low, mid, smoothstep(0.02, 0.5, y));

    // Sun by day, moon by night, on one long arc
    vec2 p = vec2(vUv.x * aspect, y);
    float a = day * 1.35;
    vec2 sun = vec2(aspect * (0.12 + 0.95 * a), 0.77 - 1.3 * (a - 0.32) * (a - 0.32));
    float d = distance(p, sun);
    float sunUp = 1.0 - smoothstep(0.55, 0.8, night);
    c = mix(c, sunColor, sunUp * 0.45 * exp(-d * 6.0));
    c = mix(c, vec3(1.0, 0.97, 0.86), sunUp * (1.0 - smoothstep(0.044, 0.048, d)));

    vec2 m = vec2(aspect * 0.83, 0.74);
    float up = smoothstep(0.7, 1.0, night);
    float md = distance(p, m);
    float disc = 1.0 - smoothstep(0.043, 0.047, md);
    float bite = 1.0 - smoothstep(0.038, 0.042, distance(p, m + vec2(-0.02, 0.013)));
    c += up * vec3(0.32, 0.3, 0.42) * exp(-md * 9.0) * 0.6;
    c = mix(c, vec3(1.0, 0.96, 0.84), up * clamp(disc - bite, 0.0, 1.0));

    vec2 g = p * 26.0;
    vec2 cell = floor(g);
    float h = hash(cell);
    if (h > 0.8) {
      vec2 off = vec2(hash(cell + 3.1), hash(cell + 7.7)) * 0.7 + 0.15;
      float r = 0.035 + 0.075 * hash(cell + 1.3);
      float twinkle = 0.65 + 0.35 * sin(time * (0.8 + h * 2.0) + h * 90.0);
      c += (1.0 - smoothstep(r * 0.4, r, distance(fract(g), off))) * twinkle * smoothstep(0.5, 1.0, night) * smoothstep(0.25, 0.6, y);
    }
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`;

export class Daylight {
  readonly sun = new THREE.DirectionalLight('#fff', 2.7);
  readonly fill = new THREE.HemisphereLight('#fff', '#fff', 1.5);
  readonly backdrop: THREE.Mesh;
  /** Shared by every window in town. */
  readonly windowMaterial = new THREE.MeshBasicMaterial();
  readonly haloMaterial: THREE.MeshBasicMaterial;
  night = 0;

  private now = 0;
  private goal = 0;
  private uniforms = {
    top: { value: new THREE.Color() },
    mid: { value: new THREE.Color() },
    low: { value: new THREE.Color() },
    sunColor: { value: new THREE.Color() },
    night: { value: 0 },
    time: { value: 0 },
    aspect: { value: 0.5 },
    day: { value: 0 },
  };

  constructor() {
    this.backdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }',
        fragmentShader: SKY_FRAGMENT,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.backdrop.frustumCulled = false;
    this.backdrop.renderOrder = -10;

    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const glow = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    glow.addColorStop(0, 'rgba(255,255,255,1)');
    glow.addColorStop(0.35, 'rgba(255,255,255,.45)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, 128, 128);
    this.haloMaterial = new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(c), color: '#ffb45e', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0,
    });

    const s = this.sun.shadow;
    this.sun.castShadow = true;
    s.mapSize.set(2048, 2048);
    Object.assign(s.camera, { left: -4.6, right: 4.6, top: 4.6, bottom: -4.6, near: 1, far: 24 });
    s.bias = -0.0006;
    s.normalBias = 0.02;
    s.radius = 4;
    this.apply(0);
  }

  set(t: number, instantly = false) {
    this.goal = t;
    if (instantly) this.apply((this.now = t));
  }

  update(dt: number, time: number, aspect: number) {
    this.uniforms.time.value = time;
    this.uniforms.aspect.value = aspect;
    if (Math.abs(this.goal - this.now) < 0.0005) return;
    // A new morning arrives faster than the evening does
    this.now += (this.goal - this.now) * (1 - Math.exp(-dt * (this.goal < this.now ? 5 : 1.8)));
    this.apply(this.now);
  }

  private apply(t: number) {
    let i = 0;
    while (i < LOOKS.length - 2 && t > LOOKS[i + 1].t) i++;
    const a = LOOKS[i];
    const b = LOOKS[i + 1];
    const f = THREE.MathUtils.clamp((t - a.t) / (b.t - a.t), 0, 1);
    const color = (out: THREE.Color, k: 'top' | 'mid' | 'low' | 'sun' | 'sky' | 'ground') => out.set(a[k]).lerp(tmp.set(b[k]), f);
    const num = (k: 'sunPower' | 'fill' | 'night' | 'elevation') => a[k] + (b[k] - a[k]) * f;
    const u = this.uniforms;
    color(u.top.value, 'top');
    color(u.mid.value, 'mid');
    color(u.low.value, 'low');
    color(u.sunColor.value, 'sun');
    color(this.sun.color, 'sun');
    color(this.fill.color, 'sky');
    color(this.fill.groundColor, 'ground');
    this.sun.intensity = num('sunPower');
    this.fill.intensity = num('fill');
    this.night = u.night.value = num('night');
    u.day.value = t;
    // Always light the left-hand walls, so buildings keep their shape all day
    const az = THREE.MathUtils.degToRad(45 - 38 - 20 * t);
    const el = THREE.MathUtils.degToRad(num('elevation'));
    this.sun.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(12);
    this.windowMaterial.color.set('#8cc3da').lerp(tmp.set('#ffdc7d'), THREE.MathUtils.smoothstep(this.night, 0.05, 0.6));
    this.haloMaterial.opacity = this.night * 0.5;
  }
}
const tmp = new THREE.Color();
