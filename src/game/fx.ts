import * as THREE from 'three';
import { TAU } from '../core/math';
import { ball, cyl, glowMat, torus } from './models';

const MAX_P = 1400, MAX_T = 90;
const flat = new THREE.RingGeometry(0.92, 1, 56); flat.rotateX(-Math.PI / 2);
const disc = new THREE.CircleGeometry(1, 48); disc.rotateX(-Math.PI / 2);
const cube = new THREE.BoxGeometry(1, 1, 1);
for (const g of [flat, disc, cube]) g.userData.shared = true;

interface Temp { obj: THREE.Object3D; t: number; life: number; tick: (k: number, o: THREE.Object3D) => void; mat?: THREE.Material }

/** Cosmetic only. Uses Math.random so effects never disturb the gameplay RNG. */
export class Fx {
  group = new THREE.Group();
  private p = new THREE.InstancedMesh(cube, new THREE.MeshBasicMaterial(), MAX_P);
  private pd = new Float32Array(MAX_P * 9); // pos, vel, life, max, size
  private pi = 0; private live = 0;
  private tr = new THREE.InstancedMesh(cube, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }), MAX_T);
  private td: { t: number; m: THREE.Matrix4; w: number; len: number }[] = [];
  private ti = 0;
  private lights: THREE.PointLight[] = []; private li = 0;
  private temps: Temp[] = [];
  amount = 1; /** Camera position. Particles shrink near it so they never block the view. */ eye = new THREE.Vector3(0, -99, 0);
  private m4 = new THREE.Matrix4(); private c = new THREE.Color(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private a = new THREE.Vector3(); private b = new THREE.Vector3();

  constructor() {
    this.p.frustumCulled = this.tr.frustumCulled = false;
    const z = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < MAX_P; i++) { this.p.setMatrixAt(i, z); this.p.setColorAt(i, this.c.set(0xffffff)); }
    for (let i = 0; i < MAX_T; i++) { this.tr.setMatrixAt(i, z); this.tr.setColorAt(i, this.c); this.td.push({ t: 0, m: new THREE.Matrix4(), w: 0, len: 0 }); }
    this.group.add(this.p, this.tr);
    // A fixed pool, because changing the light count forces every shader to recompile.
    for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xffffff, 0, 16, 1.6); this.lights.push(l); this.group.add(l); }
  }
  burst(x: number, y: number, z: number, color: number, n: number, speed = 6, size = 0.12, life = 0.6, up = 0.4) {
    n = Math.ceil(n * this.amount);
    for (let k = 0; k < n; k++) {
      const i = this.pi; this.pi = (this.pi + 1) % MAX_P;
      const a = Math.random() * TAU, u = Math.random() * 2 - 1 + up, s = speed * (0.35 + Math.random() * 0.75), h = Math.sqrt(Math.max(0, 1 - Math.min(1, u * u)));
      const o = i * 9, d = this.pd;
      d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = Math.cos(a) * h * s; d[o + 4] = u * s; d[o + 5] = Math.sin(a) * h * s;
      d[o + 6] = d[o + 7] = life * (0.6 + Math.random() * 0.7); d[o + 8] = size * (0.45 + Math.random() * 0.65);
      this.p.setColorAt(i, this.c.set(color).multiplyScalar(0.8 + Math.random() * 0.45));
    }
    if (n) { this.p.instanceColor!.needsUpdate = true; this.live = 1; }
  }
  confetti(x: number, y: number, z: number, n = 60) {
    for (const c of [0xff4fa0, 0x2ef2ff, 0xffd23c, 0x5dff7a, 0xc45cff]) this.burst(x, y, z, c, n / 5, 9, 0.14, 1.3, 0.8);
  }
  tracer(from: THREE.Vector3, to: THREE.Vector3, color: number, w = 0.035, life = 0.07) {
    const i = this.ti; this.ti = (this.ti + 1) % MAX_T;
    const d = this.a.subVectors(to, from), len = d.length();
    if (len < 0.2) return;
    this.q.setFromUnitVectors(this.b.set(0, 0, 1), d.divideScalar(len));
    const t = this.td[i]; t.t = life; t.w = w; t.len = len;
    t.m.compose(this.b.addVectors(from, to).multiplyScalar(0.5), this.q, this.a.set(1, 1, 1));
    this.tr.setColorAt(i, this.c.set(color).multiplyScalar(1.8)); this.tr.instanceColor!.needsUpdate = true;
  }
  flash(x: number, y: number, z: number, color: number, power = 30) {
    const l = this.lights[this.li]; this.li = (this.li + 1) % this.lights.length;
    l.position.set(x, y, z); l.color.set(color); l.intensity = power * 0.45;
  }
  private temp(obj: THREE.Object3D, life: number, tick: Temp['tick'], mat?: THREE.Material) { this.group.add(obj); this.temps.push({ obj, t: 0, life, tick, mat }); }
  /** Expanding ring on the ground or facing the camera-agnostic horizontal plane. */
  ring(x: number, y: number, z: number, color: number, r: number, life = 0.35) {
    const mat = glowMat(color, 1.8, 0.9, true).clone();
    const m = new THREE.Mesh(flat, mat); m.position.set(x, y + 0.06, z);
    this.temp(m, life, (k, o) => { o.scale.setScalar(0.2 + r * (1 - (1 - k) ** 2)); mat.opacity = 0.9 * (1 - k); }, mat);
  }
  boom(x: number, y: number, z: number, color: number, r: number) {
    const mat = glowMat(color, 1.1, 0.5, true).clone();
    const m = new THREE.Mesh(ball(1, 20), mat); m.position.set(x, y, z);
    this.temp(m, 0.28, (k, o) => { o.scale.setScalar(r * (0.3 + 0.6 * Math.sqrt(k))); mat.opacity = 0.45 * (1 - k); }, mat);
    this.burst(x, y, z, color, 26, r * 3.2, 0.2, 0.6); this.burst(x, y, z, 0xffffff, 8, r * 2.5, 0.12, 0.35);
    this.ring(x, Math.max(0.05, y - 0.8), z, color, r * 1.15, 0.4); this.flash(x, y + 0.6, z, color, 60);
  }
  /** Sword arc, in front of a facing angle. */
  slash(pos: THREE.Vector3, yaw: number, pitch: number, color: number, reach: number, tilt: number) {
    const g = new THREE.RingGeometry(reach * 0.7, reach, 28, 1, Math.PI / 2 - 1.1, 2.2); g.rotateX(-Math.PI / 2);
    const mat = glowMat(color, 1, 0.34, true).clone();
    const m = new THREE.Mesh(g, mat); m.position.copy(pos); m.rotation.set(pitch, yaw, tilt, 'YXZ');
    this.temp(m, 0.16, (k) => { mat.opacity = 0.34 * (1 - k); m.scale.setScalar(0.85 + k * 0.25); if (k >= 1) g.dispose(); }, mat);
  }
  lightning(a: THREE.Vector3, b: THREE.Vector3, color = 0xffe94d) {
    let p = a.clone(); const n = 5;
    for (let i = 1; i <= n; i++) {
      const q = a.clone().lerp(b, i / n);
      if (i < n) q.add(new THREE.Vector3((Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7));
      this.tracer(p, q, color, 0.06, 0.14); p = q;
    }
  }
  /** Beam of light for loot. The caller owns and removes it. */
  static pillar(color: number, h: number, r = 0.16): THREE.Mesh {
    const m = new THREE.Mesh(cyl(1, 1, 1, 12), glowMat(color, 0.9, 0.2, true)); m.scale.set(r, h, r); m.position.y = h / 2; return m;
  }
  static groundRing(color: number, r: number): THREE.Mesh { const m = new THREE.Mesh(flat, glowMat(color, 1.8, 0.95, true)); m.scale.setScalar(r); m.position.y = 0.07; return m; }
  static groundDisc(color: number, r: number, o = 0.3): THREE.Mesh { const m = new THREE.Mesh(disc, glowMat(color, 1, o, true)); m.scale.setScalar(r); m.position.y = 0.05; return m; }
  static halo(color: number, r: number): THREE.Mesh { return new THREE.Mesh(torus(r, r * 0.08), glowMat(color, 2)); }

  update(dt: number) {
    if (this.live > 0) {
      const d = this.pd; let any = 0;
      for (let i = 0; i < MAX_P; i++) {
        const o = i * 9;
        if (d[o + 6] <= 0) continue;
        d[o + 6] -= dt;
        d[o + 4] -= 15 * dt;
        d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt;
        if (d[o + 1] < 0.05) { d[o + 1] = 0.05; d[o + 4] *= -0.4; d[o + 3] *= 0.7; d[o + 5] *= 0.7; }
        const s = d[o + 6] <= 0 ? 0 : d[o + 8] * Math.min(1, (d[o + 6] / d[o + 7]) * 1.6) * Math.max(0, Math.min(1, (Math.hypot(d[o] - this.eye.x, d[o + 1] - this.eye.y, d[o + 2] - this.eye.z) - 0.8) / 3));
        this.m4.compose(this.a.set(d[o], d[o + 1], d[o + 2]), this.q.setFromEuler(this.e.set(d[o + 6] * 7, d[o + 6] * 5 + i, 0)), this.b.set(s, s, s));
        this.p.setMatrixAt(i, this.m4); any = 1;
      }
      this.p.instanceMatrix.needsUpdate = true; this.live = any;
    }
    for (let i = 0; i < MAX_T; i++) {
      const t = this.td[i];
      if (t.t <= 0) continue;
      t.t -= dt;
      const w = Math.max(0, t.t > 0 ? t.w : 0);
      this.tr.setMatrixAt(i, this.m4.copy(t.m).scale(this.a.set(w, w, w > 0 ? t.len : 0))); this.tr.instanceMatrix.needsUpdate = true;
    }
    for (const l of this.lights) l.intensity = l.intensity < 0.05 ? 0 : l.intensity * Math.exp(-dt * 14);
    this.temps = this.temps.filter((t) => {
      t.t += dt; const k = Math.min(1, t.t / t.life); t.tick(k, t.obj);
      if (k < 1) return true;
      this.group.remove(t.obj); t.mat?.dispose(); return false;
    });
  }
}
