import { Rng } from '../core/rng';
import type { LevelDef } from '../data/levels';
import { Nav } from './nav';

export type RoomKind = 'start' | 'combat' | 'shop' | 'vault' | 'boss' | 'secret';
export type PropType = 'block' | 'pillar' | 'crate' | 'barrel' | 'tank' | 'pad' | 'pedestal';
export interface PropSpec { type: PropType; x: number; z: number; w: number; d: number; h: number }
/** dir: 0 = +x, 1 = -x, 2 = +z, 3 = -z */
export interface DoorSpec { dir: number; x: number; z: number; to: number; cracked: boolean }
export interface RoomSpec {
  id: number; kind: RoomKind; x: number; z: number; w: number; d: number;
  parent: number; main: boolean; last: boolean; doors: DoorSpec[]; props: PropSpec[];
}
export interface CorrSpec { a: number; b: number; x0: number; x1: number; z0: number; z1: number; alongX: boolean; cracked: boolean }
export interface LevelSpec { seed: number; rooms: RoomSpec[]; corrs: CorrSpec[] }

export const DOOR_W = 5;
const DX = [1, -1, 0, 0], DZ = [0, 0, 1, -1];
const even = (rng: Rng, a: number, b: number) => rng.int(a / 2, b / 2) * 2;

class Builder {
  rooms: RoomSpec[] = []; corrs: CorrSpec[] = [];
  constructor(private rng: Rng) {}
  first(w: number, d: number) {
    this.rooms.push({ id: 0, kind: 'start', x: 0, z: 0, w, d, parent: -1, main: true, last: false, doors: [], props: [] });
    return this.rooms[0];
  }
  attach(p: RoomSpec, kind: RoomKind, w: number, d: number, main: boolean, cracked = false): RoomSpec | null {
    for (const dir of this.rng.shuffle([0, 1, 2, 3])) {
      if (p.doors.some((q) => q.dir === dir)) continue;
      const len = this.rng.int(5, 9);
      const ex = dir < 2, half = ex ? p.w / 2 + w / 2 : p.d / 2 + d / 2;
      const x = p.x + DX[dir] * (half + len), z = p.z + DZ[dir] * (half + len);
      const px = p.x + DX[dir] * p.w / 2, pz = p.z + DZ[dir] * p.d / 2;
      const qx = x - DX[dir] * w / 2, qz = z - DZ[dir] * d / 2;
      const hw = DOOR_W / 2;
      const c: CorrSpec = {
        a: p.id, b: this.rooms.length, alongX: ex, cracked,
        x0: ex ? Math.min(px, qx) : px - hw, x1: ex ? Math.max(px, qx) : px + hw,
        z0: ex ? pz - hw : Math.min(pz, qz), z1: ex ? pz + hw : Math.max(pz, qz),
      };
      const m = 3;
      const bad = this.rooms.some((r) => Math.abs(r.x - x) < (r.w + w) / 2 + m && Math.abs(r.z - z) < (r.d + d) / 2 + m)
        || this.corrs.some((k) => k.x0 - m < x + w / 2 && k.x1 + m > x - w / 2 && k.z0 - m < z + d / 2 && k.z1 + m > z - d / 2)
        || this.rooms.some((r) => r !== p && c.x0 - m < r.x + r.w / 2 && c.x1 + m > r.x - r.w / 2 && c.z0 - m < r.z + r.d / 2 && c.z1 + m > r.z - r.d / 2)
        || this.corrs.some((k) => k.x0 - 2 < c.x1 && k.x1 + 2 > c.x0 && k.z0 - 2 < c.z1 && k.z1 + 2 > c.z0);
      if (bad) continue;
      const r: RoomSpec = { id: this.rooms.length, kind, x, z, w, d, parent: p.id, main, last: false, doors: [], props: [] };
      p.doors.push({ dir, x: px, z: pz, to: r.id, cracked });
      r.doors.push({ dir: dir ^ 1, x: qx, z: qz, to: p.id, cracked: false });
      this.rooms.push(r); this.corrs.push(c);
      return r;
    }
    return null;
  }
}

function tryBuild(def: LevelDef, rng: Rng): Builder | null {
  const b = new Builder(rng);
  let cur = b.first(16, 16);
  const mains: RoomSpec[] = [];
  for (let i = 0; i < def.rooms; i++) {
    const r = b.attach(cur, 'combat', even(rng, 24, 32), even(rng, 24, 32), true);
    if (!r) return null;
    mains.push(r); cur = r;
  }
  if (def.boss) {
    const s = def.boss === 'grim' ? 50 : def.mini ? 38 : 44;
    // The shop goes right before the arena so there is always a chance to stock up.
    if (!b.attach(cur, 'shop', 18, 16, false)) return null;
    const boss = b.attach(cur, 'boss', s, s, true);
    if (!boss) return null;
    boss.last = true;
  } else {
    cur.last = true;
    if (!b.attach(mains[Math.max(0, mains.length - 2)], 'shop', 18, 16, false)) return null;
  }
  if (!def.mini) {
    if (rng.chance(0.7) && !b.attach(rng.pick(mains), 'vault', even(rng, 16, 20), even(rng, 16, 20), false)) return null;
    if (def.n >= 4 && rng.chance(0.6) && !b.attach(rng.pick(mains), 'combat', even(rng, 22, 26), even(rng, 22, 26), false)) return null;
  }
  if (def.secret && !b.attach(rng.pick(mains), 'secret', 14, 14, false, true)) return null;
  return b;
}

export function generateLevel(def: LevelDef, seed: number): LevelSpec {
  const rng = new Rng(seed);
  for (let i = 0; i < 500; i++) {
    const b = tryBuild(def, rng);
    if (!b) continue;
    for (const r of b.rooms) furnish(r, rng, def);
    return { seed, rooms: b.rooms, corrs: b.corrs };
  }
  throw new Error(`Could not lay out ${def.id} with seed ${seed}`);
}

type Add = (type: PropType, x: number, z: number, w: number, d: number, h: number) => void;
const LAYOUTS: ((add: Add, hw: number, hd: number, rng: Rng) => void)[] = [
  // Pillars with low cover between them
  (add, hw, hd, rng) => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add('pillar', sx * hw * 0.5, sz * hd * 0.5, 2.4, 2.4, 7);
    add('block', 0, 0, rng.chance(0.5) ? 5 : 1.4, 1.4, 1.3);
    add('block', -hw * 0.55, 0, 1.2, 3.6, 1.3); add('block', hw * 0.55, 0, 1.2, 3.6, 1.3);
  },
  // Two-step pyramid in the middle, fed by jump pads
  (add, hw, hd) => {
    add('block', 0, 0, 9, 9, 1.5); add('block', 0, 0, 4.5, 4.5, 3);
    add('pad', -hw * 0.68, hd * 0.68, 2, 2, 0); add('pad', hw * 0.68, -hd * 0.68, 2, 2, 0);
    add('block', hw * 0.62, hd * 0.6, 3.6, 1.2, 1.3); add('block', -hw * 0.62, -hd * 0.6, 3.6, 1.2, 1.3);
  },
  // Corner platforms
  (add, hw, hd) => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add('block', sx * (hw - 3), sz * (hd - 3), 5, 5, 2.2);
    add('pad', 0, 0, 2.4, 2.4, 0);
    add('block', -hw * 0.35, 0, 1.2, 4, 1.3); add('block', hw * 0.35, 0, 1.2, 4, 1.3);
  },
  // Long walls making three lanes
  (add, hw, hd, rng) => {
    const l = hw * 0.75;
    if (rng.chance(0.5)) { add('block', 0, -hd * 0.38, l, 1.2, 2.6); add('block', 0, hd * 0.38, l, 1.2, 2.6); }
    else { add('block', -hw * 0.38, 0, 1.2, hd * 0.75, 2.6); add('block', hw * 0.38, 0, 1.2, hd * 0.75, 2.6); }
    add('block', 0, 0, 2.6, 2.6, 1.3);
  },
  // Ring of cover
  (add, hw, hd, rng) => {
    const n = 7, o = rng.range(0, 1);
    for (let i = 0; i < n; i++) {
      const a = ((i + o) / n) * Math.PI * 2;
      add(i % 2 ? 'pillar' : 'block', Math.cos(a) * hw * 0.55, Math.sin(a) * hd * 0.55, 2, 2, i % 2 ? 7 : 1.4);
    }
  },
  // Offset high ground
  (add, hw, hd, rng) => {
    const s = rng.sign();
    add('block', s * hw * 0.5, -hd * 0.45, 7, 5, 2); add('block', -s * hw * 0.5, hd * 0.45, 7, 5, 2);
    add('block', s * hw * 0.5, hd * 0.5, 1.4, 4, 1.3); add('block', -s * hw * 0.5, -hd * 0.5, 1.4, 4, 1.3);
    add('pad', 0, 0, 2, 2, 0);
  },
];

const solid = (p: PropSpec) => p.type !== 'pad';
const rect = (p: PropSpec) => ({ x0: p.x - p.w / 2, x1: p.x + p.w / 2, z0: p.z - p.d / 2, z1: p.z + p.d / 2 });

/** True when every door can walk to every other door and most of the open floor is connected. */
export function roomIsOpen(r: RoomSpec, props = r.props): boolean {
  const nav = new Nav(r.x - r.w / 2, r.z - r.d / 2, r.w, r.d);
  nav.setBlocked(props.filter(solid).map(rect));
  const spots = r.doors.map((q) => nav.cell(q.x - DX[q.dir], q.z - DZ[q.dir]));
  if (spots.some((c) => nav.blocked[c])) return false;
  const s = nav.center(spots[0] ?? nav.nearestFree(r.x, r.z));
  const n = nav.flood(s.x, s.z);
  const open = nav.blocked.reduce((a, v) => a + (v ? 0 : 1), 0);
  return spots.every((c) => nav.dist[c] >= 0) && n > open * 0.85;
}

function furnish(r: RoomSpec, rng: Rng, def: LevelDef) {
  const hw = r.w / 2, hd = r.d / 2;
  const add: Add = (type, x, z, w, d, h) => {
    const p = { type, x: r.x + x, z: r.z + z, w, d, h };
    // Leave a landing zone inside each door.
    for (const q of r.doors) {
      const cx = q.x - DX[q.dir] * 2.5, cz = q.z - DZ[q.dir] * 2.5;
      if (Math.abs(p.x - cx) < w / 2 + 3 && Math.abs(p.z - cz) < d / 2 + 3) return;
    }
    r.props.push(p);
  };
  const free = (x: number, z: number, s: number) => !r.props.some((p) => Math.abs(p.x - r.x - x) < p.w / 2 + s && Math.abs(p.z - r.z - z) < p.d / 2 + s);
  const scatter = (type: PropType, n: number, s: number, h: number) => {
    for (let i = 0, k = 0; i < n && k < 40; k++) {
      const x = rng.range(-hw + 1.5, hw - 1.5), z = rng.range(-hd + 1.5, hd - 1.5);
      if (free(x, z, s)) { add(type, x, z, s, s, h); i++; }
    }
  };
  if (r.kind === 'shop') {
    // Seven stands along the two long sides, kept clear of the door on either axis.
    for (const x of [-6, -3.6, 3.6, 6]) r.props.push({ type: 'pedestal', x: r.x + x, z: r.z - hd + 2, w: 1.2, d: 1.2, h: 0.9 });
    for (const x of [-6, 3.6, 6]) r.props.push({ type: 'pedestal', x: r.x + x, z: r.z + hd - 2, w: 1.2, d: 1.2, h: 0.9 });
    return;
  }
  if (r.kind === 'start' || r.kind === 'vault' || r.kind === 'secret') {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(rng.chance(0.5) ? 'tank' : 'crate', sx * (hw - 1.6), sz * (hd - 1.6), 1.6, 1.6, rng.chance(0.5) ? 1.6 : 1.4);
    for (const p of r.props) p.h = p.type === 'tank' ? 4 : 1.5;
    return;
  }
  if (r.kind === 'boss') {
    const k = 0.55;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      add('pillar', sx * hw * k, sz * hd * k, 2.8, 2.8, 7);
      add('pad', sx * (hw - 3.5), sz * (hd - 3.5), 2.2, 2.2, 0);
    }
    if (!def.mini) {
      add('block', 0, -hd * 0.62, 5, 1.4, 1.4); add('block', 0, hd * 0.62, 5, 1.4, 1.4);
      add('block', -hw * 0.62, 0, 1.4, 5, 1.4); add('block', hw * 0.62, 0, 1.4, 5, 1.4);
    }
  } else {
    rng.pick(LAYOUTS)(add, hw, hd, rng);
    scatter('crate', rng.int(2, 5), 1.4, 1.4);
    scatter('barrel', rng.int(1, 3), 1.1, 1.5);
  }
  // Monster tanks against the walls
  for (let i = 0; i < 4; i++) {
    const side = rng.int(0, 3), u = rng.range(-0.8, 0.8);
    const x = side < 2 ? (side ? -1 : 1) * (hw - 1.1) : u * hw, z = side < 2 ? u * hd : (side === 2 ? 1 : -1) * (hd - 1.1);
    if (free(x, z, 1.4)) add('tank', x, z, 1.8, 1.8, 4);
  }
  while (r.props.some(solid) && !roomIsOpen(r)) {
    const s = r.props.filter(solid);
    r.props.splice(r.props.indexOf(rng.pick(s)), 1);
  }
}
