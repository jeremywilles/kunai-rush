import { angDiff, clamp } from '../src/core/math';
import { Rng } from '../src/core/rng';
import { itemPower } from '../src/data/items';
import type { Loadout } from '../src/game/player';
import { noActions, type Actions } from '../src/game/actions';
import { Nav } from '../src/game/nav';
import type { Room } from '../src/game/stage';
import { World } from '../src/game/world';

/** Plays through the same Actions interface as a person: aims with a limited turn rate, strafes, jumps, shops. */
export class Bot {
  private rnd = new Rng(99); private nav: Nav | null = null; private navKey = ''; private t = 0; private side = 1; private n = 0; private sold = new Set<unknown>();
  constructor(private w: World, private opts: { secrets?: boolean } = {}) {}

  private path(from: Room, to: Room): Room[] | null {
    const rooms = this.w.stage.rooms, prev = new Map<Room, Room | null>([[from, null]]), q = [from];
    while (q.length) {
      const r = q.shift()!;
      if (r === to) { const out: Room[] = []; let c: Room | null = r; while (c && c !== from) { out.unshift(c); c = prev.get(c)!; } return out; }
      for (const d of r.doors) { const m = rooms[d.to]; if (prev.has(m) || (d.crack && !d.crack.dead && !this.opts.secrets)) continue; prev.set(m, r); q.push(m); }
    }
    return null;
  }
  private walk(a: Actions, room: Room | null, x: number, z: number) {
    const p = this.w.player, s = room?.spec;
    let dx = x - p.pos.x, dz = z - p.pos.z;
    if (room && s && Math.abs(p.pos.x - s.x) < s.w / 2 && Math.abs(p.pos.z - s.z) < s.d / 2) {
      const key = `${s.id},${x.toFixed(0)},${z.toFixed(0)},${room.props.filter((q) => q.dead).length}`;
      if (key !== this.navKey) { this.nav = new Nav(s.x - s.w / 2, s.z - s.d / 2, s.w, s.d); this.nav.setBlocked([...s.props.filter((q) => q.type !== 'pad' && q.type !== 'crate' && q.type !== 'barrel').map((q) => ({ x0: q.x - q.w / 2, x1: q.x + q.w / 2, z0: q.z - q.d / 2, z1: q.z + q.d / 2 })), ...room.props.filter((q) => !q.dead).map((q) => q.box)]); this.nav.flood(x, z); this.navKey = key; }
      const st = this.nav!.step(p.pos.x, p.pos.z); if (st) { dx = st.x; dz = st.z; }
    }
    const l = Math.hypot(dx, dz) || 1; this.go(a, dx / l, dz / l);
  }
  private go(a: Actions, x: number, z: number) { const s = Math.sin(this.w.player.yaw), c = Math.cos(this.w.player.yaw); a.mx = c * x - s * z; a.mz = -s * x - c * z; }
  private look(a: Actions, x: number, y: number, z: number, dt: number, rate = 7): number {
    const p = this.w.player, o = p.cam.pos, dx = x - o.x, dz = z - o.z, ey = angDiff(p.yaw, Math.atan2(-dx, -dz)), ep = Math.atan2(y - o.y, Math.hypot(dx, dz)) - p.pitch, m = rate * dt;
    a.lookX = -clamp(ey * 0.35, -m, m); a.lookY = -clamp(ep * 0.35, -m, m); return Math.hypot(ey, ep);
  }
  act(dt: number): Actions {
    const { w } = this, p = w.player, a = noActions(), L = p.load; this.t -= dt; this.n++;
    if (this.t <= 0) { this.t = 0.5 + this.rnd.next() * 1.2; this.side = this.rnd.next() < 0.5 ? -1 : 1; if (w.active) { if (this.rnd.next() < 0.35) a.jump = true; if (this.rnd.next() < 0.3) a.dash = true; } }
    if (L.hp < 45) a.heal = this.n % 20 === 0;
    const foes = w.enemies.filter((e) => e.hittable).sort((x, y) => (x.brain && x.immune ? 99 : x.dist()) - (y.brain && y.immune ? 99 : y.dist()));
    if (w.active && w.room) {
      const f = foes.find((e) => e.see) ?? foes[0];
      if (!f) { this.go(a, Math.sin(this.n / 60), Math.cos(this.n / 60)); return a; }
      const c = f.center(), err = this.look(a, c.x, c.y, c.z, dt), D = f.dist();
      if (f.see) {
        a.fire = err < Math.max(0.05, f.r / D); a.aim = D > 14;
        const x = (c.x - p.pos.x) / D, z = (c.z - p.pos.z) / D, k = D > 11 ? 1 : D < 5 ? -0.8 : 0; this.go(a, x * k - z * this.side * 0.9, z * k + x * this.side * 0.9);
        if (D < 2.6 + f.r) a.melee = this.n % 6 === 0; else if (this.n % 55 === 0 && err < 0.1) a.kunai = true; else if (this.n % 400 === 0 && err < 0.15 && D > 7) a.nade = true;
        for (const h of w.hazards.list) if (h.mesh.children.length === 2 && this.n % 24 === 0 && this.rnd.next() < 0.6) a.jump = true;
      } else this.walk(a, w.room, f.pos.x, f.pos.z);
      return a;
    }
    // Loot, then unexplored rooms, then the portal
    const pr = w.pickups.prompt;
    if (pr && this.n % 5 === 0) {
      if (pr.kind === 'chest') a.interact = true;
      else if (pr.kind === 'item' && !this.sold.has(pr.p)) {
        const it = pr.item; let want: boolean;
        if (it.kind === 'supply') want = w.pickups.useful(it.id) && (it.id === 'medkit' || L.coins > pr.price * 2);
        else { const mine = it.kind === 'gun' ? L.guns.reduce<number>((m, g, i) => { const v = g ? itemPower(g) : 0; if (v < m) { L.cur = i; return v; } return m; }, 1e9) : it.kind === 'melee' ? itemPower(L.melee) : itemPower(L.suit); want = itemPower(it) > mine * 1.03; }
        if (want && L.coins >= pr.price) a.interact = true; else this.sold.add(pr.p);
      }
    }
    if (this.n % 40 === 0) { let b = 0; L.guns.forEach((g, i) => { if (g && itemPower(g) > (L.guns[b] ? itemPower(L.guns[b]!) : 0)) b = i; }); if (b !== L.cur) a.slot = b; }
    const here = w.stage.roomAt(p.pos.x, p.pos.z), at = here ?? this.last; this.last = at;
    if (!at) return a;
    const rooms = w.stage.rooms;
    const goalIn = (r: Room): [number, number] | null => {
      const inR = (x: number, z: number) => Math.abs(x - r.spec.x) < r.spec.w / 2 && Math.abs(z - r.spec.z) < r.spec.d / 2;
      if (r.state === 'idle') return [r.spec.x, r.spec.z];
      const ch = w.pickups.chests.find((c) => !c.open && inR(c.pos.x, c.pos.z)); if (ch) return [ch.pos.x, ch.pos.z];
      const g = w.pickups.list.find((k) => k.item.kind !== 'supply' && !this.sold.has(k) && inR(k.pos.x, k.pos.z)); if (g) return [g.pos.x, g.pos.z];
      const sup = w.pickups.list.find((k) => k.price > 0 && k.item.kind === 'supply' && !this.sold.has(k) && inR(k.pos.x, k.pos.z)); if (sup) return [sup.pos.x, sup.pos.z];
      const o = this.opts.secrets && r.spec.kind === 'secret' && w.pickups.portals.find((q) => q.to && inR(q.pos.x, q.pos.z)); return o ? [o.pos.x, o.pos.z] : null;
    };
    let goal: [number, number] | null = null, route: Room[] = [], bl = 1e9, bossLast = 0;
    for (const r of rooms) { const g = goalIn(r); if (!g) continue; const rt = this.path(at, r); if (!rt) continue; const cost = rt.length + (r.spec.last && r.state === 'idle' ? 50 : 0) + (r.spec.kind === 'secret' ? 20 : 0); if (cost < bl) { bl = cost; goal = g; route = rt; } bossLast++; }
    if (!goal) { const o = w.pickups.portals.find((q) => !q.to); if (!o) return a; goal = [o.pos.x, o.pos.z]; route = this.path(at, w.stage.roomAt(o.pos.x, o.pos.z)!) ?? []; }
    // Loot can land on a ledge. Give up on it after a while, as this bot cannot plan jumps.
    const gk = goal.map((v) => v.toFixed(1)).join(); if (gk !== this.goalKey) { this.goalKey = gk; this.goalT = 0; } else if (!route.length && (this.goalT += dt) > 6) { this.goalT = 0; for (const k of w.pickups.list) if (Math.hypot(k.pos.x - goal[0], k.pos.z - goal[1]) < 0.2) this.sold.add(k); }
    if (pr?.kind === 'portal' && !route.length && this.n % 5 === 0 && Math.hypot(goal[0] - pr.o.pos.x, goal[1] - pr.o.pos.z) < 0.2) a.interact = true;
    if (route.length) {
      const d = at.doors.find((q) => rooms[q.to] === route[0])!, inx = [1, -1, 0, 0][d.dir], inz = [0, 0, 1, -1][d.dir];
      if (d.crack && !d.crack.dead) { const e = this.look(a, d.x, 1.5, d.z, dt); a.fire = e < 0.2; if (Math.hypot(d.x - p.pos.x, d.z - p.pos.z) > 8) this.walk(a, at, d.x - inx, d.z - inz); return a; }
      const s = at.spec, inside = Math.abs(p.pos.x - s.x) < s.w / 2 - 0.9 && Math.abs(p.pos.z - s.z) < s.d / 2 - 0.9;
      const near = Math.abs(inx ? p.pos.z - d.z : p.pos.x - d.x) < 1.6 && Math.hypot(p.pos.x - d.x, p.pos.z - d.z) < 3;
      if (inside && !near) this.walk(a, at, d.x - inx * 1.6, d.z - inz * 1.6);
      else { const lat = inx ? d.z - p.pos.z : d.x - p.pos.x, k = clamp(lat, -1, 1); this.go(a, inx || k * 0.6, inz || k * 0.6); }
      this.look(a, d.x + inx * 6, 1.5, d.z + inz * 6, dt);
    } else { this.walk(a, here, goal[0], goal[1]); this.look(a, goal[0], 1, goal[1], dt); if (Math.hypot(goal[0] - p.pos.x, goal[1] - p.pos.z) < 1.5 && this.n % 600 === 599) { const k = w.pickups.list.find((q) => Math.hypot(q.pos.x - goal![0], q.pos.z - goal![1]) < 0.1); if (k) this.sold.add(k); } }
    return a;
  }
  private last: Room | null = null; private goalKey = ''; private goalT = 0;
}

export interface RunResult { id: string; ok: boolean; exit: string | null; secs: number; hurt: number; bossSecs: number; bossHurt: number; kills: number; coins: number; load: Loadout; where: string; bad: string }
export function playLevel(id: string, seed: number, load: Loadout | undefined, o: { god?: boolean; secrets?: boolean; max?: number } = {}): RunResult {
  const w = new World({ headless: true, load }); w.player.god = o.god ?? true;
  let hurt = 0, exit: string | null | undefined, bossT = 0, bossHurt = 0, bad = '';
  w.ev.on('hurt', (d: number) => { hurt += d; if (w.boss) bossHurt += d; });
  w.ev.on('exit', (to: string | null) => { exit = to; });
  w.load(id, seed); const bot = new Bot(w, { secrets: o.secrets }), dt = 1 / 60, max = (o.max ?? 900) * 60; let i = 0;
  for (; i < max && exit === undefined && !w.player.dead; i++) {
    w.update(dt, bot.act(dt)); if (w.boss) bossT += dt;
    const p = w.player.pos; if (!Number.isFinite(p.x + p.y + p.z) || p.y < -0.5) { bad = `player at ${p.toArray()}`; break; }
  }
  const p = w.player, r = w.stage.roomAt(p.pos.x, p.pos.z);
  return { id, ok: exit !== undefined && !bad, exit: exit ?? null, secs: i / 60, hurt, bossSecs: bossT, bossHurt, kills: w.stats.kills, coins: w.stats.coins, load: p.load, bad, where: `room ${r?.spec.id} ${r?.spec.kind} ${r?.state} pos ${p.pos.toArray().map((v) => v.toFixed(1))} foes ${w.enemies.map((e) => `${e.id}@${e.pos.toArray().map((v) => v.toFixed(1))}/${e.act}`).join(' ')} prompt ${w.pickups.prompt?.kind} rooms ${w.stage.rooms.map((q) => q.spec.kind[0] + q.state[0]).join()}` };
}
