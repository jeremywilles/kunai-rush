import { Vector3 } from 'three';

export type BoxTag = 'wall' | 'door' | 'prop';
export interface Box {
  x0: number; x1: number; y0: number; y1: number; z0: number; z1: number;
  on: boolean; tag: BoxTag;
  /** Hit points owner for breakables (crates, barrels, cracked walls). */
  prop?: any;
}
export interface Body { pos: Vector3; vel: Vector3; r: number; h: number; grounded: boolean }
export interface RayHit { t: number; box: Box | null; n: Vector3 }

const STEP = 0.45;

export function makeBox(cx: number, y0: number, cz: number, w: number, h: number, d: number, tag: BoxTag = 'wall'): Box {
  return { x0: cx - w / 2, x1: cx + w / 2, y0, y1: y0 + h, z0: cz - d / 2, z1: cz + d / 2, on: true, tag };
}

/** Upright-cylinder bodies against axis-aligned boxes, over an infinite floor at y = 0. */
export class Phys {
  boxes: Box[] = [];

  add(b: Box) { this.boxes.push(b); return b; }
  remove(b: Box) { const i = this.boxes.indexOf(b); if (i >= 0) this.boxes.splice(i, 1); }

  groundAt(x: number, z: number, r: number, y: number): number {
    let g = 0;
    for (const b of this.boxes) {
      if (!b.on || b.y1 > y + STEP || b.y1 <= g) continue;
      if (x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1) g = b.y1;
    }
    return g;
  }

  /** Moves the body and returns true if it was stopped by something sideways. */
  move(b: Body, dt: number, gravity: number): boolean {
    b.vel.y -= gravity * dt;
    const dist = Math.hypot(b.vel.x, b.vel.z) * dt;
    const n = Math.max(1, Math.ceil(dist / 0.3));
    let hit = false;
    for (let i = 0; i < n; i++) {
      b.pos.x += (b.vel.x * dt) / n;
      b.pos.z += (b.vel.z * dt) / n;
      if (this.pushOut(b)) hit = true;
    }
    const prevY = b.pos.y;
    b.pos.y += b.vel.y * dt;
    if (b.vel.y > 0) {
      for (const c of this.boxes) {
        if (!c.on || c.y0 < prevY + b.h - 0.05 || c.y0 > b.pos.y + b.h) continue;
        if (b.pos.x + b.r * 0.6 > c.x0 && b.pos.x - b.r * 0.6 < c.x1 && b.pos.z + b.r * 0.6 > c.z0 && b.pos.z - b.r * 0.6 < c.z1) {
          b.pos.y = c.y0 - b.h; b.vel.y = 0;
        }
      }
    }
    const g = this.groundAt(b.pos.x, b.pos.z, b.r * 0.6, prevY);
    const snap = b.grounded && b.vel.y <= 0 ? STEP : 0;
    if (b.vel.y <= 0 && b.pos.y <= g + snap * 0.5) {
      b.pos.y = g; b.vel.y = 0; b.grounded = true;
    } else b.grounded = false;
    return hit;
  }

  pushOut(b: Body): boolean {
    let hit = false;
    for (const c of this.boxes) {
      if (!c.on || c.y1 <= b.pos.y + STEP || c.y0 >= b.pos.y + b.h) continue;
      const nx = Math.max(c.x0, Math.min(b.pos.x, c.x1));
      const nz = Math.max(c.z0, Math.min(b.pos.z, c.z1));
      const dx = b.pos.x - nx, dz = b.pos.z - nz;
      const q = dx * dx + dz * dz;
      if (q >= b.r * b.r) continue;
      hit = true;
      if (q > 1e-8) {
        const l = Math.sqrt(q), k = (b.r - l) / l;
        b.pos.x += dx * k; b.pos.z += dz * k;
      } else {
        const l = b.pos.x - c.x0, r = c.x1 - b.pos.x, f = b.pos.z - c.z0, k = c.z1 - b.pos.z;
        const m = Math.min(l, r, f, k);
        if (m === l) b.pos.x = c.x0 - b.r;
        else if (m === r) b.pos.x = c.x1 + b.r;
        else if (m === f) b.pos.z = c.z0 - b.r;
        else b.pos.z = c.z1 + b.r;
      }
    }
    return hit;
  }

  ray(o: Vector3, d: Vector3, max: number, floor = true): RayHit | null {
    let best = max, box: Box | null = null, axis = -1, any = false;
    if (floor && d.y < 0) {
      const t = -o.y / d.y;
      if (t >= 0 && t < best) { best = t; axis = 1; any = true; }
    }
    for (const b of this.boxes) {
      if (!b.on) continue;
      let t0 = 0, t1 = best, ax = -1;
      let a = 1 / d.x, n = (b.x0 - o.x) * a, f = (b.x1 - o.x) * a;
      if (n > f) { const s = n; n = f; f = s; }
      if (n > t0) { t0 = n; ax = 0; }
      if (f < t1) t1 = f;
      if (t0 > t1) continue;
      a = 1 / d.y; n = (b.y0 - o.y) * a; f = (b.y1 - o.y) * a;
      if (n > f) { const s = n; n = f; f = s; }
      if (n > t0) { t0 = n; ax = 1; }
      if (f < t1) t1 = f;
      if (t0 > t1) continue;
      a = 1 / d.z; n = (b.z0 - o.z) * a; f = (b.z1 - o.z) * a;
      if (n > f) { const s = n; n = f; f = s; }
      if (n > t0) { t0 = n; ax = 2; }
      if (f < t1) t1 = f;
      if (t0 > t1 || ax < 0 || t0 >= best) continue;
      best = t0; box = b; axis = ax; any = true;
    }
    if (!any) return null;
    const n = new Vector3(axis === 0 ? -Math.sign(d.x) : 0, axis === 1 ? -Math.sign(d.y) : 0, axis === 2 ? -Math.sign(d.z) : 0);
    return { t: best, box, n };
  }

  private _d = new Vector3();
  los(a: Vector3, b: Vector3): boolean {
    const d = this._d.subVectors(b, a);
    const l = d.length();
    if (l < 0.01) return true;
    d.divideScalar(l);
    return !this.ray(a, d, l - 0.05, false);
  }
}
