import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { itemColor, type Item } from '../data/items';
import { FOES } from '../data/foes';

type G = THREE.BufferGeometry;
type M = THREE.Material;
const geos = new Map<string, G>();
const mats = new Map<string, M>();
const geo = (k: string, f: () => G) => { let g = geos.get(k); if (!g) { g = f(); g.userData.shared = true; geos.set(k, g); } return g; };

export const box = (w: number, h: number, d: number, r = Math.min(w, h, d) * 0.22) =>
  geo(`b${w},${h},${d},${r}`, () => new RoundedBoxGeometry(w, h, d, 2, r));
export const ball = (r: number, s = 18) => geo(`s${r},${s}`, () => new THREE.SphereGeometry(r, s, Math.ceil(s * 0.7)));
export const cyl = (a: number, b: number, h: number, s = 14) => geo(`c${a},${b},${h},${s}`, () => new THREE.CylinderGeometry(a, b, h, s));
export const cone = (r: number, h: number, s = 10) => geo(`k${r},${h},${s}`, () => new THREE.ConeGeometry(r, h, s));
export const torus = (r: number, t: number) => geo(`t${r},${t}`, () => new THREE.TorusGeometry(r, t, 8, 28));

const ramp = (() => {
  const t = new THREE.DataTexture(new Uint8Array([95, 170, 255]), 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
  return t;
})();
/** Cel-shaded material, optionally glowing. */
export function toon(color: number, glow = 0): THREE.MeshToonMaterial {
  const k = `t${color},${glow}`;
  let m = mats.get(k);
  if (!m) { m = new THREE.MeshToonMaterial({ color, gradientMap: ramp, emissive: color, emissiveIntensity: glow * 0.5 }); mats.set(k, m); }
  return m as THREE.MeshToonMaterial;
}
/** Unlit colour. Values above 1 push it into the bloom. */
export function glowMat(color: number, power = 1.6, opacity = 1, add = false): THREE.MeshBasicMaterial {
  const k = `g${color},${power},${opacity},${add}`;
  let m = mats.get(k);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ transparent: opacity < 1 || add, opacity, depthWrite: opacity >= 1 && !add, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, side: add ? THREE.DoubleSide : THREE.FrontSide });
    (m as THREE.MeshBasicMaterial).color.set(color).multiplyScalar(1 + (power - 1) * 0.55);
    mats.set(k, m);
  }
  return m as THREE.MeshBasicMaterial;
}
const FLASH = new THREE.MeshBasicMaterial({ color: 0xffffff });
const ICE = new THREE.MeshToonMaterial({ color: 0xa8f0ff, gradientMap: ramp, emissive: 0x3fc8ff, emissiveIntensity: 0.5 });
const INK = new THREE.MeshBasicMaterial({ color: 0x0b0620, side: THREE.BackSide });
INK.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normalize(normal) * 0.028;');
};
export const quality = { outlines: true };

export function part(p: THREE.Object3D, g: G, m: M, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, ink = true): THREE.Mesh {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z); o.rotation.set(rx, ry, rz);
  o.castShadow = true;
  if (ink && quality.outlines && !(m instanceof THREE.MeshBasicMaterial)) {
    const k = new THREE.Mesh(g, INK); k.userData.ink = true; o.add(k);
  }
  p.add(o);
  return o;
}
const pivot = (p: THREE.Object3D, x: number, y: number, z: number) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };

/** A posed model. Faces +Z with its feet at y = 0. */
export class Rig {
  root = new THREE.Group(); body = pivot(this.root, 0, 0, 0);
  head: THREE.Object3D | null = null;
  armL: THREE.Object3D | null = null; armR: THREE.Object3D | null = null;
  legs: THREE.Object3D[] = []; spin: THREE.Object3D[] = []; wobble: THREE.Object3D[] = [];
  hand: THREE.Object3D | null = null; shield: THREE.Object3D | null = null; muzzle: THREE.Object3D | null = null;
  phase = Math.random() * 6; squash = 0; swing = 0; aim = 0; style: 'biped' | 'quad' | 'blob' | 'float' = 'biped';
  private meshes: [THREE.Mesh, M | M[]][] = [];
  private look: 'normal' | 'flash' | 'ice' = 'normal';

  setLook(l: 'normal' | 'flash' | 'ice') {
    if (l === this.look) return;
    if (!this.meshes.length) this.root.traverse((o) => { if (o instanceof THREE.Mesh && !o.userData.ink) this.meshes.push([o, o.material]); });
    this.look = l;
    for (const [m, b] of this.meshes) m.material = l === 'flash' ? FLASH : l === 'ice' ? ICE : b;
  }
  /** Call after swapping parts so the flash effect picks up the new meshes. */
  refresh() { this.setLook('normal'); this.meshes = []; }

  animate(dt: number, speed: number, pitch = 0, air = false) {
    const mv = Math.min(1, speed / 4);
    this.phase += dt * (this.style === 'blob' ? 4 : 3 + speed * 1.7);
    const s = Math.sin(this.phase), c = Math.cos(this.phase);
    this.squash *= Math.exp(-dt * 9); this.swing *= Math.exp(-dt * 11);
    if (this.style === 'biped') {
      this.body.position.y = Math.abs(c) * 0.07 * mv;
      this.body.rotation.x = 0.1 * mv + this.swing * 0.3;
      if (this.legs[0]) this.legs[0].rotation.x = air ? 0.7 : s * 0.95 * mv;
      if (this.legs[1]) this.legs[1].rotation.x = air ? -0.4 : -s * 0.95 * mv;
      if (this.armR) { this.armR.rotation.x = -1.45 * this.aim - pitch * this.aim + (1 - this.aim) * -s * 0.8 * mv - this.swing * 1.9; this.armR.rotation.z = this.swing * 0.7; }
      if (this.armL) { this.armL.rotation.x = -1.25 * this.aim - pitch * this.aim + (1 - this.aim) * s * 0.8 * mv; this.armL.rotation.z = -0.35 * this.aim; }
    } else if (this.style === 'quad') {
      this.body.position.y = Math.abs(s) * 0.09 * mv;
      this.body.rotation.x = -this.squash * 0.3;
      this.legs.forEach((l, i) => (l.rotation.x = air ? (i < 2 ? -1 : 1) : (i % 3 === 0 ? s : -s) * 0.9 * mv));
    } else if (this.style === 'blob') {
      const q = 1 + Math.sin(this.phase * 1.3) * 0.05 - this.squash * 0.45 + (air ? 0.18 : 0);
      this.body.scale.set(1 / Math.sqrt(q), q, 1 / Math.sqrt(q));
    } else {
      this.body.position.y = Math.sin(this.phase * 0.7) * 0.12;
    }
    if (this.head) this.head.rotation.x = -pitch * 0.6;
    for (const o of this.spin) o.rotation.y += dt * 3;
    this.wobble.forEach((o, i) => (o.rotation.z = Math.sin(this.phase * 0.8 + i * 1.7) * 0.3));
  }
}

interface ManOpts { skin: number; suit: number; trim: number; dark: number; bulk?: number; scale?: number; headSize?: number }
function man(o: ManOpts): Rig {
  const r = new Rig(), b = o.bulk ?? 1, H = o.headSize ?? 1;
  const suit = toon(o.suit), dark = toon(o.dark), glow = toon(o.trim, 0.9);
  for (const s of [-1, 1]) {
    const l = pivot(r.root, 0.17 * s * b, 0.62, 0);
    part(l, box(0.24 * b, 0.5, 0.26 * b), dark, 0, -0.25, 0);
    part(l, box(0.27 * b, 0.17, 0.42), glow, 0, -0.53, 0.06);
    r.legs.push(l);
  }
  part(r.body, box(0.64 * b, 0.66, 0.42 * b, 0.12), suit, 0, 0.95, 0);
  part(r.body, box(0.67 * b, 0.1, 0.45 * b, 0.04), glow, 0, 0.72, 0);
  r.head = pivot(r.body, 0, 1.3, 0);
  part(r.head, box(0.56 * H, 0.52 * H, 0.52 * H, 0.17 * H), toon(o.skin), 0, 0.26 * H, 0);
  for (const s of [-1, 1]) {
    const a = pivot(r.body, 0.42 * b * s, 1.18, 0);
    part(a, box(0.22 * b, 0.52, 0.22 * b), suit, 0, -0.2, 0);
    part(a, ball(0.15 * b), dark, 0, -0.5, 0);
    if (s < 0) { r.armR = a; r.hand = pivot(a, 0, -0.52, 0.02); r.hand.rotation.x = Math.PI / 2; } else r.armL = a;
  }
  r.root.scale.setScalar(o.scale ?? 1);
  return r;
}
function eyes(p: THREE.Object3D, y: number, z: number, gap: number, s: number, color = 0xffffff, angry = true) {
  for (const k of [-1, 1]) {
    part(p, ball(s), glowMat(color, 1.1), k * gap, y, z, 0, 0, 0, false);
    part(p, ball(s * 0.5), toon(0x120a26), k * gap * 0.92, y, z + s * 0.72, 0, 0, 0, false);
    if (angry) part(p, box(s * 2.1, s * 0.55, s * 0.6), toon(0x1a1030), k * gap, y + s * 1.05, z + s * 0.35, 0, 0, k * 0.4, false);
  }
}

/** Gun model with its barrel along +Z and grip at the origin. Stripes carry the rarity colour. */
export function gunModel(id: string, color: number): THREE.Group {
  const g = new THREE.Group(), dark = toon(0x2c2850), mid = toon(0x6a68a8), lit = toon(color, 0.9);
  const grip = () => part(g, box(0.09, 0.22, 0.11), dark, 0, -0.1, 0, 0.3);
  let tip = 0.5;
  if (id === 'zip') { grip(); part(g, box(0.12, 0.15, 0.42), mid, 0, 0.06, 0.12); part(g, box(0.13, 0.05, 0.3), lit, 0, 0.13, 0.12); tip = 0.38; }
  else if (id === 'buzz') { grip(); part(g, box(0.14, 0.18, 0.5), mid, 0, 0.06, 0.14); part(g, box(0.08, 0.32, 0.1), lit, 0, -0.12, 0.2, -0.15); part(g, cyl(0.045, 0.045, 0.22), dark, 0, 0.07, 0.48, Math.PI / 2); tip = 0.6; }
  else if (id === 'honk') { grip(); part(g, box(0.17, 0.18, 0.4), mid, 0, 0.05, 0.05); part(g, cyl(0.15, 0.08, 0.46), lit, 0, 0.07, 0.46, Math.PI / 2); part(g, box(0.15, 0.1, 0.22), dark, 0, -0.04, 0.32); tip = 0.72; }
  else if (id === 'volt') { grip(); part(g, box(0.14, 0.2, 0.62), mid, 0, 0.06, 0.12); part(g, box(0.15, 0.05, 0.5), lit, 0, 0.09, 0.16); part(g, box(0.09, 0.26, 0.13), dark, 0, -0.13, 0.22, 0.2); part(g, cyl(0.035, 0.045, 0.34), dark, 0, 0.07, 0.58, Math.PI / 2); part(g, box(0.1, 0.15, 0.24), mid, 0, 0.02, -0.26); tip = 0.76; }
  else if (id === 'bounce') { grip(); part(g, box(0.14, 0.14, 0.36), mid, 0, 0.05, 0.08); part(g, ball(0.16), lit, 0, 0.09, 0.32); part(g, torus(0.15, 0.03), dark, 0, 0.09, 0.44); tip = 0.5; }
  else if (id === 'long') { grip(); part(g, box(0.12, 0.17, 0.6), mid, 0, 0.04, 0.05); for (const s of [-1, 1]) part(g, box(0.035, 0.09, 0.9), lit, s * 0.06, 0.07, 0.66); part(g, cyl(0.055, 0.055, 0.28), dark, 0, 0.2, 0.08, Math.PI / 2); part(g, box(0.1, 0.17, 0.24), dark, 0, 0, -0.3); tip = 1.12; }
  else if (id === 'party') { grip(); part(g, cyl(0.15, 0.15, 0.9), mid, 0, 0.12, 0.14, Math.PI / 2); part(g, cyl(0.2, 0.15, 0.16), lit, 0, 0.12, 0.62, Math.PI / 2); part(g, cyl(0.19, 0.12, 0.14), lit, 0, 0.12, -0.34, -Math.PI / 2); part(g, ball(0.12), toon(0xff4fa0, 0.6), 0, 0.12, 0.6); tip = 0.75; }
  else { grip(); part(g, box(0.24, 0.24, 0.42), mid, 0, 0.02, 0.05); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; part(g, cyl(0.03, 0.03, 0.6, 8), dark, Math.cos(a) * 0.08, 0.03 + Math.sin(a) * 0.08, 0.5, Math.PI / 2, 0, 0, false); } part(g, torus(0.12, 0.035), lit, 0, 0.03, 0.72); part(g, cyl(0.15, 0.15, 0.2), lit, 0.14, -0.08, 0.05, 0, 0, Math.PI / 2); tip = 0.85; }
  const m = pivot(g, 0, 0.07, tip); m.name = 'muzzle';
  return g;
}
/** Melee model held at the origin with the business end along +Y. */
export function meleeModel(id: string, color: number): THREE.Group {
  const g = new THREE.Group(), dark = toon(0x2c2850), lit = toon(color, 1.0);
  if (id === 'katana') { part(g, cyl(0.035, 0.035, 0.3), dark, 0, 0, 0); part(g, box(0.18, 0.04, 0.12), toon(0xffd23c), 0, 0.17, 0); part(g, box(0.035, 1.05, 0.09, 0.015), lit, 0, 0.72, 0); }
  else if (id === 'hammer') { part(g, cyl(0.04, 0.04, 0.95), dark, 0, 0.3, 0); part(g, box(0.34, 0.34, 0.62, 0.07), toon(0x7d7bb8), 0, 0.85, 0); for (const s of [-1, 1]) part(g, box(0.38, 0.38, 0.1), lit, 0, 0.85, s * 0.3); }
  else if (id === 'baton') { part(g, cyl(0.045, 0.045, 0.34), dark, 0, 0, 0); part(g, cyl(0.05, 0.05, 0.62), toon(0x7d7bb8), 0, 0.46, 0); for (let i = 0; i < 3; i++) part(g, torus(0.075, 0.025), lit, 0, 0.32 + i * 0.18, 0, Math.PI / 2); }
  else { part(g, box(0.24, 0.16, 0.16), dark, 0, 0.05, 0); for (let i = -1; i <= 1; i++) part(g, cone(0.04, 0.55, 6), lit, i * 0.09, 0.4, 0); }
  return g;
}
export function kunaiModel(): THREE.Group {
  const g = new THREE.Group();
  part(g, cone(0.07, 0.34, 4), toon(0x9dffea, 0.8), 0, 0, 0.24, Math.PI / 2);
  part(g, cyl(0.022, 0.022, 0.2, 8), toon(0x2c2850), 0, 0, -0.02, Math.PI / 2);
  part(g, torus(0.05, 0.016), toon(0xff4fa0, 0.6), 0, 0, -0.16, 0, Math.PI / 2);
  return g;
}
export function itemModel(i: Item): THREE.Group {
  const c = itemColor(i);
  if (i.kind === 'gun') { const g = gunModel(i.id, c); g.scale.setScalar(1.35); return g; }
  if (i.kind === 'melee') { const g = new THREE.Group(), m = meleeModel(i.id, c); m.position.y = -0.4; g.add(m); g.rotation.z = 0.6; return g; }
  const g = new THREE.Group();
  if (i.kind === 'armor') {
    part(g, box(0.56, 0.6, 0.32, 0.12), toon(0x4a4880)); part(g, box(0.36, 0.32, 0.36, 0.08), toon(c, 0.8), 0, 0.04, 0.02);
    for (const s of [-1, 1]) part(g, ball(0.17), toon(c, 0.5), s * 0.34, 0.26, 0);
  } else if (i.id === 'health') { const m = toon(c, 0.8); part(g, box(0.38, 0.14, 0.14), m); part(g, box(0.14, 0.38, 0.14), m); }
  else if (i.id === 'medkit') { part(g, box(0.52, 0.4, 0.26, 0.07), toon(0xffffff, 0.25)); const m = toon(c, 0.8); part(g, box(0.28, 0.09, 0.3, 0.02), m, 0, 0, 0, 0, 0, 0, false); part(g, box(0.09, 0.28, 0.3, 0.02), m, 0, 0, 0, 0, 0, 0, false); }
  else if (i.id === 'shard') part(g, geo('oct', () => new THREE.OctahedronGeometry(0.22)), toon(c, 0.8));
  else if (i.id === 'coin') part(g, cyl(0.17, 0.17, 0.08, 6), toon(c, 0.7), 0, 0, 0, Math.PI / 2);
  else if (i.id === 'kunai') { for (let k = 0; k < Math.min(3, i.n); k++) { const m = kunaiModel(); m.rotation.set(-Math.PI / 2, 0, (k - (Math.min(3, i.n) - 1) / 2) * 0.4); g.add(m); } }
  else { part(g, ball(0.2), toon(c, 0.5)); part(g, cyl(0.07, 0.09, 0.12), toon(0x2c2850), 0, 0.21, 0); part(g, torus(0.2, 0.03), toon(0x2c2850), 0, 0, 0, Math.PI / 2); }
  return g;
}

export function heroModel(): Rig {
  const r = man({ skin: 0x3d36a8, suit: 0x5548e0, trim: 0x2ef2ff, dark: 0x2b2570 });
  const h = r.head!;
  part(h, box(0.46, 0.17, 0.12, 0.05), toon(0xffd2a8), 0, 0.29, 0.23);
  for (const s of [-1, 1]) part(h, box(0.09, 0.12, 0.05), glowMat(0x2ef2ff, 1.8), s * 0.11, 0.29, 0.285, 0, 0, 0, false);
  part(h, box(0.6, 0.09, 0.56, 0.04), toon(0xff4fa0, 0.7), 0, 0.42, 0);
  const tail = pivot(h, 0, 0.42, -0.28); r.wobble.push(tail);
  part(tail, box(0.1, 0.07, 0.46), toon(0xff4fa0, 0.7), 0.05, -0.06, -0.2, -0.35); part(tail, box(0.1, 0.07, 0.36), toon(0xff4fa0, 0.7), -0.07, -0.12, -0.16, -0.6);
  part(r.body, box(0.36, 0.42, 0.18), toon(0x1c1846), 0, 1.0, -0.28); part(r.body, box(0.2, 0.05, 0.2), glowMat(0x2ef2ff, 1.8), 0, 1.06, -0.3, 0, 0, 0, false);
  return r;
}
export function shopkeeperModel(): Rig {
  const r = blob(0x7de8ff, 0.8);
  const hat = toon(0xff4fa0); part(r.body, cyl(0.52, 0.52, 0.07, 20), hat, 0, 1.22, 0); part(r.body, cyl(0.3, 0.34, 0.36, 20), hat, 0, 1.42, 0); part(r.body, cyl(0.35, 0.35, 0.08, 20), toon(0xffd23c, 0.5), 0, 1.3, 0);
  return r;
}
function blob(color: number, s: number, crown = false): Rig {
  const r = new Rig(); r.style = 'blob';
  const m = new THREE.MeshToonMaterial({ color, gradientMap: ramp, emissive: color, emissiveIntensity: 0.32, transparent: true, opacity: 0.88 });
  const b = part(r.body, ball(0.78 * s, 24), m, 0, 0.62 * s, 0); b.scale.y = 0.86;
  part(r.body, cyl(0.62 * s, 0.84 * s, 0.3 * s, 24), m, 0, 0.15 * s, 0, 0, 0, 0, false);
  eyes(r.body, 0.78 * s, 0.62 * s, 0.25 * s, 0.17 * s, 0xffffff, crown);
  part(r.body, box(0.34 * s, 0.09 * s, 0.08 * s), toon(0x120a26), 0, 0.45 * s, 0.74 * s, 0, 0, 0, false);
  for (const [x, y, z, q] of [[0.3, 0.3, -0.2, 0.12], [-0.35, 0.5, 0.1, 0.09], [0.1, 0.9, -0.3, 0.1]]) part(r.body, ball(q * s), glowMat(color, 1.3), x * s, y * s, z * s, 0, 0, 0, false);
  if (crown) {
    const g = toon(0xffd23c, 0.6); part(r.body, cyl(0.4 * s, 0.36 * s, 0.14 * s, 18), g, 0, 1.3 * s, 0);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; part(r.body, cone(0.09 * s, 0.26 * s, 5), g, Math.cos(a) * 0.36 * s, 1.47 * s, Math.sin(a) * 0.36 * s); }
  }
  return r;
}
function eyeball(color: number, s: number): Rig {
  const r = new Rig(); r.style = 'float';
  const c = pivot(r.body, 0, 0.55 * s, 0); r.head = c;
  part(c, ball(0.52 * s, 22), toon(0xf4f0ff)); part(c, ball(0.3 * s), glowMat(color, 1.5), 0, 0, 0.3 * s, 0, 0, 0, false); part(c, ball(0.16 * s), toon(0x120a26), 0, 0, 0.5 * s, 0, 0, 0, false);
  const lid = part(c, geo('lid', () => new THREE.SphereGeometry(1, 22, 10, 0, Math.PI * 2, 0, 1.15)), toon(color), 0, 0, 0, 0.35); lid.scale.setScalar(0.57 * s);
  for (const k of [-1, 1]) { const w = pivot(c, 0.45 * s * k, 0.12 * s, -0.1 * s); r.wobble.push(w); part(w, box(0.6 * s, 0.05 * s, 0.34 * s), toon(color), 0.3 * s * k, 0.06 * s, 0, 0, 0, k * 0.25); }
  for (let i = 0; i < 4; i++) { const w = pivot(c, (i - 1.5) * 0.18 * s, -0.42 * s, -0.05 * s); r.wobble.push(w); part(w, cone(0.055 * s, 0.4 * s, 6), toon(color), 0, -0.2 * s, 0, Math.PI); }
  return r;
}
function hound(color: number, s: number, big = false): Rig {
  const r = new Rig(); r.style = 'quad';
  const fur = toon(0x2f3f78), lit = toon(color, 1.0);
  part(r.body, box(0.52, 0.5, 1.05, 0.16), fur, 0, 0.72, 0);
  for (let i = 0; i < 4; i++) part(r.body, cone(0.09, 0.34, 5), lit, 0, 1.04, 0.36 - i * 0.24, -0.4);
  const h = pivot(r.body, 0, 0.94, 0.55); r.head = h;
  part(h, box(0.46, 0.4, 0.42, 0.12), fur, 0, 0.06, 0.08); part(h, box(0.28, 0.2, 0.34, 0.07), toon(0x4a5ca0), 0, -0.03, 0.36);
  eyes(h, 0.13, 0.27, 0.13, 0.075, color);
  for (const k of [-1, 1]) { part(h, cone(0.1, 0.32, 4), lit, k * 0.16, 0.34, -0.02, 0, 0, -k * 0.25); part(h, cone(0.035, 0.12, 5), toon(0xffffff, 0.4), k * 0.09, -0.15, 0.48, Math.PI, 0, 0, false); }
  for (const [x, z] of [[-0.2, 0.36], [0.2, 0.36], [-0.2, -0.36], [0.2, -0.36]]) { const l = pivot(r.root, x, 0.56, z); part(l, box(0.16, 0.54, 0.18), fur, 0, -0.27, 0); part(l, box(0.19, 0.12, 0.26), lit, 0, -0.5, 0.04); r.legs.push(l); }
  const t = pivot(r.body, 0, 0.9, -0.52); r.wobble.push(t); part(t, box(0.09, 0.09, 0.5), lit, 0, 0.12, -0.2, 0.5);
  if (big) { const g = toon(0xffd23c, 0.4); part(r.body, torus(0.3, 0.07), g, 0, 0.9, 0.42, 0.5); part(h, box(0.5, 0.14, 0.2), g, 0, 0.3, 0.16); }
  r.root.scale.setScalar(s);
  return r;
}
function rocky(color: number, rock: number, s: number, crystal = false): Rig {
  const r = new Rig(); const m = toon(rock), lit = toon(color, 1.1);
  for (const k of [-1, 1]) { const l = pivot(r.root, 0.34 * k, 0.75, 0); part(l, box(0.44, 0.75, 0.5, 0.1), m, 0, -0.38, 0); r.legs.push(l); }
  part(r.body, box(1.25, 1.05, 0.9, 0.2), m, 0, 1.35, 0); part(r.body, box(0.5, 0.42, 0.1), lit, 0, 1.4, 0.44, 0, 0, 0.785);
  for (const [x, y, z, a] of [[-0.35, 1.95, -0.25, 0.4], [0.3, 2, -0.3, -0.3], [0, 1.8, -0.5, 0]]) part(r.body, crystal ? cone(0.2, 0.9, 5) : box(0.42, 0.42, 0.4), crystal ? lit : toon(0x8d86b8), x, y, z, -0.4, 0, a);
  r.head = pivot(r.body, 0, 1.9, 0.22); part(r.head, box(0.62, 0.5, 0.52, 0.13), m, 0, 0.16, 0.1); eyes(r.head, 0.2, 0.34, 0.15, 0.085, color);
  if (crystal) for (let i = -2; i <= 2; i++) part(r.head, cone(0.09, 0.42 - Math.abs(i) * 0.08, 5), lit, i * 0.13, 0.56, 0.05, 0, 0, -i * 0.18);
  for (const k of [-1, 1]) { const a = pivot(r.body, 0.82 * k, 1.7, 0); part(a, box(0.42, 0.8, 0.44, 0.1), m, 0, -0.3, 0); part(a, box(0.62, 0.56, 0.62, 0.14), m, 0, -0.92, 0.05); part(a, box(0.66, 0.1, 0.66, 0.03), lit, 0, -0.72, 0.05); if (k < 0) r.armR = a; else r.armL = a; }
  r.root.scale.setScalar(s);
  return r;
}

export function foeModel(id: string): Rig {
  const c = FOES[id].color;
  const gun = (r: Rig, g: string) => { const m = gunModel(g, c); m.scale.setScalar(1.25); r.hand!.add(m); r.muzzle = m.getObjectByName('muzzle')!; r.aim = 1; };
  if (id === 'goon') {
    const r = man({ skin: 0xffc79a, suit: 0x4a4f8c, trim: c, dark: 0x26264e });
    part(r.head!, box(0.62, 0.22, 0.6, 0.1), toon(c), 0, 0.47, 0); part(r.head!, box(0.5, 0.13, 0.1), glowMat(0xffe94d, 1.4), 0, 0.3, 0.26, 0, 0, 0, false);
    gun(r, 'buzz'); return r;
  }
  if (id === 'bouncer') {
    const r = man({ skin: 0xc98d62, suit: 0x2f3a78, trim: c, dark: 0x1b2148, bulk: 1.35, scale: 1.12 });
    part(r.head!, box(0.6, 0.3, 0.58, 0.12), toon(0x1b2148), 0, 0.4, 0); eyes(r.head!, 0.24, 0.24, 0.13, 0.07);
    const s = pivot(r.root, 0.1, 0, 0.62); r.shield = s;
    part(s, box(1.15, 1.5, 0.1, 0.05), new THREE.MeshToonMaterial({ color: c, gradientMap: ramp, emissive: c, emissiveIntensity: 0.5, transparent: true, opacity: 0.62 }), 0, 0.95, 0);
    part(s, box(1.2, 0.09, 0.14), toon(0xffffff, 0.6), 0, 1.68, 0); part(s, box(1.2, 0.09, 0.14), toon(0xffffff, 0.6), 0, 0.22, 0);
    const m = meleeModel('baton', c); m.rotation.x = Math.PI / 2; m.scale.setScalar(1.2); r.hand!.add(m); r.aim = 0.5; return r;
  }
  if (id === 'sniper') {
    const r = man({ skin: 0xf0d0b8, suit: 0xe8e4ff, trim: c, dark: 0x5a4a78 });
    part(r.head!, box(0.6, 0.18, 0.16), toon(0x2a1a40), 0, 0.3, 0.22); part(r.head!, ball(0.12), glowMat(c, 2), 0.12, 0.3, 0.3, 0, 0, 0, false); part(r.head!, box(0.58, 0.2, 0.56), toon(0x6a2a4a), 0, 0.5, -0.02);
    gun(r, 'long'); return r;
  }
  if (id === 'ninja' || id === 'shade') {
    const boss = id === 'shade';
    const r = man({ skin: 0x2b1a4a, suit: boss ? 0x4a2080 : 0x33235c, trim: c, dark: 0x1a1030, scale: boss ? 1.42 : 1 });
    part(r.head!, box(0.48, 0.13, 0.1), glowMat(c, 1.8), 0, 0.29, 0.24, 0, 0, 0, false);
    const t = pivot(r.head!, 0, 0.4, -0.26); r.wobble.push(t); part(t, box(0.12, 0.08, 0.6), toon(c, 0.6), 0, -0.1, -0.26, -0.4);
    if (boss) { for (const s of [-1, 1]) part(r.head!, cone(0.09, 0.42, 6), toon(0xffd23c, 0.6), s * 0.24, 0.62, 0.05, 0, 0, -s * 0.4); part(r.body, box(0.9, 1.1, 0.07), toon(c), 0, 0.72, -0.3, 0.15); }
    const m = meleeModel('katana', c); m.rotation.x = Math.PI / 2 - 0.4; r.hand!.add(m); r.aim = 0.45; return r;
  }
  if (id === 'brain') {
    const r = man({ skin: 0xffd9c0, suit: 0xf6f4ff, trim: c, dark: 0x4a4a78, headSize: 1.15 });
    for (const [x, y, z, s] of [[-0.3, 0.45, -0.05, 0.2], [0.3, 0.45, -0.05, 0.2], [0, 0.6, -0.12, 0.22], [-0.2, 0.58, 0.02, 0.15], [0.2, 0.58, 0.02, 0.15]]) part(r.head!, ball(s), toon(0xb8a8e8), x, y, z);
    for (const s of [-1, 1]) part(r.head!, cyl(0.12, 0.12, 0.08), glowMat(c, 1.4), s * 0.14, 0.32, 0.32, Math.PI / 2, 0, 0, false);
    part(r.hand!, ball(0.17), glowMat(c, 1.5), 0, 0, 0.12, 0, 0, 0, false); r.aim = 0.3; return r;
  }
  if (id === 'glorp') return blob(c, 0.92);
  if (id === 'glorpling') return blob(c, 0.54);
  if (id === 'queen') return blob(c, 2.4, true);
  if (id === 'hound') return hound(c, 1.05);
  if (id === 'bigfang') return hound(c, 2.1, true);
  if (id === 'peeper') return eyeball(c, 1);
  if (id === 'megaeye') return eyeball(c, 2.9);
  if (id === 'golem') return rocky(c, 0x5a5488, 1.12);
  if (id === 'crystal') return rocky(c, 0x3f4a90, 1.75, true);
  if (id === 'boomling') {
    const r = new Rig(); part(r.body, ball(0.42), toon(0x3a2a58), 0, 0.56, 0); eyes(r.body, 0.62, 0.34, 0.15, 0.1, c);
    part(r.body, cyl(0.1, 0.13, 0.13), toon(0x8d86b8), 0, 1.0, 0); part(r.body, ball(0.08), glowMat(c, 2.4), 0.02, 1.14, 0, 0, 0, 0, false); part(r.body, torus(0.43, 0.035), toon(c, 1), 0, 0.56, 0, Math.PI / 2);
    for (const k of [-1, 1]) { const l = pivot(r.root, 0.17 * k, 0.24, 0); part(l, box(0.13, 0.24, 0.24), toon(c, 0.5), 0, -0.12, 0.04); r.legs.push(l); }
    return r;
  }
  if (id === 'spitter') {
    const r = new Rig(); const skin = toon(0x6a9a3a), lit = toon(c, 0.9);
    part(r.body, box(0.7, 0.72, 0.62, 0.2), skin, 0, 0.72, 0); part(r.body, box(0.46, 0.5, 0.1), toon(0xe8ffb0), 0, 0.68, 0.29);
    r.head = pivot(r.body, 0, 1.1, 0.1); part(r.head, box(0.62, 0.4, 0.62, 0.15), skin, 0, 0.16, 0.08); part(r.head, cyl(0.14, 0.2, 0.24), lit, 0, 0.1, 0.46, Math.PI / 2); for (const k of [-1, 1]) { part(r.head, ball(0.14), toon(0xffffff, 0.5), k * 0.22, 0.42, 0.12); part(r.head, ball(0.07), toon(0x120a26), k * 0.22, 0.43, 0.24, 0, 0, 0, false); }
    for (let i = 0; i < 3; i++) part(r.body, ball(0.15), lit, (i - 1) * 0.2, 1.05 - Math.abs(i - 1) * 0.08, -0.28);
    for (const k of [-1, 1]) { const l = pivot(r.root, 0.24 * k, 0.4, 0); part(l, box(0.24, 0.4, 0.4), skin, 0, -0.2, 0.05); r.legs.push(l); }
    r.muzzle = pivot(r.head, 0, 0.1, 0.65); return r;
  }
  if (id === 'warden') {
    const r = new Rig(); const steel = toon(0x6a6fae), dark = toon(0x2f2c5a), lit = toon(c, 0.8);
    for (const k of [-1, 1]) { const l = pivot(r.root, 0.6 * k, 1.25, 0); part(l, box(0.42, 0.85, 0.5), dark, 0, -0.4, 0); part(l, box(0.62, 0.4, 0.95, 0.12), lit, 0, -1.05, 0.1); r.legs.push(l); }
    part(r.body, box(1.75, 1.25, 1.3, 0.25), steel, 0, 1.9, 0); part(r.body, box(1.8, 0.16, 1.35, 0.05), lit, 0, 1.5, 0); for (let i = -2; i <= 2; i++) part(r.body, box(0.12, 0.34, 0.06), dark, i * 0.26, 2.05, 0.65);
    r.head = pivot(r.body, 0, 2.5, 0.05); part(r.head, box(0.64, 0.6, 0.6, 0.19), toon(0xffb88a), 0, 0.32, 0); part(r.head, box(0.78, 0.2, 0.74, 0.08), toon(0x2f3a78), 0, 0.64, 0); part(r.head, box(0.6, 0.07, 0.3), toon(0x1b2148), 0, 0.57, 0.4); part(r.head, box(0.2, 0.15, 0.1), lit, 0, 0.68, 0.37); eyes(r.head, 0.38, 0.27, 0.15, 0.08); part(r.head, box(0.42, 0.13, 0.12), toon(0x6b3a22), 0, 0.2, 0.31);
    for (const k of [-1, 1]) { const a = pivot(r.body, 1.12 * k, 2.25, 0); part(a, ball(0.36), lit); part(a, box(0.42, 0.9, 0.46), steel, 0, -0.5, 0); if (k < 0) { part(a, cyl(0.26, 0.3, 0.75), dark, 0, -1.1, 0); r.muzzle = pivot(a, 0, -1.5, 0); part(a, torus(0.27, 0.06), lit, 0, -1.45, 0, Math.PI / 2); r.armR = a; } else { part(a, box(0.72, 0.62, 0.72, 0.16), lit, 0, -1.15, 0); r.armL = a; } }
    r.aim = 0.75; return r;
  }
  // Doctor Grim: hover throne first, monster suit second
  const r = new Rig(); r.style = 'float';
  const steel = toon(0x4a3a78), dark = toon(0x2a1a48), lit = toon(c, 0.9);
  part(r.body, cyl(1.15, 0.5, 0.8, 18), steel, 0, 0.85, 0); part(r.body, torus(1.12, 0.1), lit, 0, 1.22, 0, Math.PI / 2); const ring = part(r.body, torus(0.62, 0.09), glowMat(0x9dffea, 1.8), 0, 0.42, 0, Math.PI / 2, 0, 0, false); r.spin.push(ring);
  part(r.body, box(1.1, 1.5, 0.24, 0.1), dark, 0, 2, -0.55);
  part(r.body, box(0.72, 0.85, 0.5, 0.15), toon(0xf4f0ff), 0, 1.7, 0); part(r.body, box(0.14, 0.7, 0.06), lit, 0, 1.68, 0.26);
  r.head = pivot(r.body, 0, 2.15, 0.05); part(r.head, box(0.62, 0.7, 0.58, 0.2), toon(0xd8f0c8), 0, 0.35, 0); eyes(r.head, 0.4, 0.26, 0.15, 0.1, 0xff4f9a);
  part(r.head, box(0.36, 0.06, 0.06), toon(0x1a1030), 0, 0.14, 0.3, 0, 0, 0.12, false); for (const k of [-1, 1]) part(r.head, cone(0.17, 0.62, 6), toon(0x1a1030), k * 0.33, 0.68, -0.05, 0, 0, -k * 0.75);
  for (const k of [-1, 1]) { const a = pivot(r.body, 0.95 * k, 1.8, 0); r.wobble.push(a); part(a, ball(0.24), lit); part(a, box(0.24, 0.24, 1.1), steel, 0.12 * k, 0, 0.6); part(a, cone(0.26, 0.6, 6), lit, 0.12 * k, 0, 1.4, Math.PI / 2); if (k < 0) r.muzzle = pivot(a, 0, 0, 1.7); }
  const beast = pivot(r.body, 0, 0, 0); beast.name = 'beast'; beast.visible = false;
  for (const k of [-1, 1]) { const w = pivot(beast, 0.6 * k, 2.3, -0.7); r.wobble.push(w); part(w, box(1.7, 0.1, 0.7), toon(0x54ff8d, 0.6), 0.95 * k, 0.35, 0, 0, 0, k * 0.5); part(w, box(1.2, 0.1, 0.5), toon(0x54ff8d, 0.6), 1.9 * k, 0.55, 0, 0, 0, -k * 0.35); part(beast, ball(0.42), toon(0x35d6ff, 0.5), 0.95 * k, 2.5, 0); eyes(beast, 2.55, 0.38, 0.95, 0.12, 0xffe94d); }
  part(beast, ball(1.0, 20), new THREE.MeshToonMaterial({ color: 0x54ff8d, gradientMap: ramp, emissive: 0x54ff8d, emissiveIntensity: 0.4, transparent: true, opacity: 0.75 }), 0, 0.9, 0);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; part(beast, cone(0.18, 0.9, 6), lit, Math.cos(a) * 1.2, 0.9, Math.sin(a) * 1.2, Math.sin(a) * 1.5, 0, -Math.cos(a) * 1.5); }
  return r;
}


