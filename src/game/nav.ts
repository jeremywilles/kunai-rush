export interface Rect { x0: number; x1: number; z0: number; z1: number }

/** One-unit walk grid for a room. Flooding it from the player gives every enemy a shared path field. */
export class Nav {
  readonly nx: number; readonly nz: number;
  blocked: Uint8Array; dist: Int16Array;
  private q: Int32Array;
  constructor(readonly x0: number, readonly z0: number, w: number, d: number) {
    this.nx = Math.round(w); this.nz = Math.round(d);
    this.blocked = new Uint8Array(this.nx * this.nz);
    this.dist = new Int16Array(this.nx * this.nz).fill(-1);
    this.q = new Int32Array(this.nx * this.nz);
  }
  setBlocked(rects: Rect[], pad = 0.5) {
    this.blocked.fill(0);
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) {
      const x = this.x0 + i + 0.5, z = this.z0 + j + 0.5;
      for (const r of rects) if (x > r.x0 - pad && x < r.x1 + pad && z > r.z0 - pad && z < r.z1 + pad) { this.blocked[j * this.nx + i] = 1; break; }
    }
  }
  cell(x: number, z: number) {
    const i = Math.max(0, Math.min(this.nx - 1, Math.floor(x - this.x0)));
    const j = Math.max(0, Math.min(this.nz - 1, Math.floor(z - this.z0)));
    return j * this.nx + i;
  }
  /** Closest open cell to a point, so standing on a platform still gives enemies somewhere to go. */
  nearestFree(x: number, z: number): number {
    const c = this.cell(x, z);
    if (!this.blocked[c]) return c;
    const ci = c % this.nx, cj = (c / this.nx) | 0;
    let best = -1, bd = 1e9;
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) {
      if (this.blocked[j * this.nx + i]) continue;
      const q = (i - ci) ** 2 + (j - cj) ** 2;
      if (q < bd) { bd = q; best = j * this.nx + i; }
    }
    return best;
  }
  flood(x: number, z: number): number {
    this.dist.fill(-1);
    const s = this.nearestFree(x, z);
    if (s < 0) return 0;
    let h = 0, t = 0;
    this.q[t++] = s; this.dist[s] = 0;
    while (h < t) {
      const c = this.q[h++], i = c % this.nx, j = (c / this.nx) | 0, d = this.dist[c] + 1;
      if (i > 0) t = this.visit(c - 1, d, t);
      if (i < this.nx - 1) t = this.visit(c + 1, d, t);
      if (j > 0) t = this.visit(c - this.nx, d, t);
      if (j < this.nz - 1) t = this.visit(c + this.nx, d, t);
    }
    return t;
  }
  private visit(c: number, d: number, t: number) {
    if (this.blocked[c] || this.dist[c] >= 0) return t;
    this.dist[c] = d; this.q[t] = c;
    return t + 1;
  }
  /** Direction from a point toward the flood source. Null when already there or cut off. */
  step(x: number, z: number): { x: number; z: number } | null {
    let c = this.cell(x, z);
    if (this.dist[c] < 0) c = this.nearestFree(x, z);
    if (c < 0) return null;
    const i = c % this.nx, j = (c / this.nx) | 0;
    let best = this.dist[c] < 0 ? 32000 : this.dist[c], bi = -1, bj = -1;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= this.nx || b >= this.nz) continue;
      const k = b * this.nx + a;
      if (this.dist[k] < 0 || this.dist[k] >= best) continue;
      if (di && dj && (this.dist[j * this.nx + a] < 0 || this.dist[b * this.nx + i] < 0)) continue;
      best = this.dist[k]; bi = a; bj = b;
    }
    if (bi < 0) return null;
    const dx = this.x0 + bi + 0.5 - x, dz = this.z0 + bj + 0.5 - z, l = Math.hypot(dx, dz) || 1;
    return { x: dx / l, z: dz / l };
  }
  center(c: number) { return { x: this.x0 + (c % this.nx) + 0.5, z: this.z0 + ((c / this.nx) | 0) + 0.5 }; }
}
