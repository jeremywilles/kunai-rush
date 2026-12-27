import * as THREE from 'three';
import { Emitter } from '../core/emitter';
import { segCapsule, v3 } from '../core/math';
import { Phys } from '../core/phys';
import { Rng } from '../core/rng';
import { FOES } from '../data/foes';
import { rollGear, type Perk } from '../data/items';
import { DIFFS, HIDDEN, levelById, type Difficulty, type LevelDef } from '../data/levels';
import type { Actions } from './actions';
import { Enemy, type HitOpts } from './enemy';
import { Fx } from './fx';
import { Hazards } from './hazards';
import { generateLevel } from './levelgen';
import { shopkeeperModel } from './models';
import { Pickups } from './pickups';
import { MAX, Player, freshLoadout, type Loadout } from './player';
import { Shots } from './shots';
import { Stage, type Prop, type Room } from './stage';

export interface Stats { kills: number; time: number; coins: number; chests: number; secrets: number; bestCombo: number }
const freshStats = (): Stats => ({ kills: 0, time: 0, coins: 0, chests: 0, secrets: 0, bestCombo: 0 });

/** One running level. Knows nothing about the screen, the DOM or input devices. */
export class World {
  scene = new THREE.Scene(); group = new THREE.Group(); ev = new Emitter();
  phys = new Phys(); fx = new Fx(); rng = new Rng(1); stage!: Stage;
  shots = new Shots(this); hazards = new Hazards(this); pickups = new Pickups(this);
  player: Player; enemies: Enemy[] = []; level: LevelDef = levelById('l1'); room: Room | null = null;
  time = 0; hitstop = 0; slowmo = 0; combo = 0; comboT = 0; done = false; boss: Enemy | null = null;
  stats = freshStats();
  private timers: { t: number; fn: () => void }[] = []; private navT = 0; private dry = 0; private sinceGear = 0;
  readonly headless: boolean; diffId: Difficulty;

  constructor(o: { headless?: boolean; load?: Loadout; diff?: Difficulty } = {}) {
    this.headless = !!o.headless; this.diffId = o.diff ?? 'hero';
    if (this.headless) this.fx.amount = 0;
    this.player = new Player(o.load ?? freshLoadout());
  }
  get diff() { return DIFFS[this.diffId]; }
  get active() { return this.room?.state === 'active'; }

  load(id: string, seed: number) {
    this.stage?.dispose(); this.scene.clear(); this.group = new THREE.Group(); this.phys = new Phys(); this.enemies = []; this.timers = [];
    this.fx = new Fx(); if (this.headless) this.fx.amount = 0;
    this.shots = new Shots(this); this.hazards = new Hazards(this); this.pickups = new Pickups(this);
    this.level = levelById(id); this.rng = new Rng(seed ^ 0x5f3759df); this.done = false; this.boss = null; this.room = null; this.time = 0; this.combo = 0; this.hitstop = this.slowmo = 0; this.stats = freshStats();
    const spec = generateLevel(this.level, seed);
    this.stage = new Stage(spec, this.level.theme, this.phys);
    this.scene.fog = new THREE.Fog(this.level.theme.fog, 45, 230);
    this.scene.add(this.stage.group, this.group, this.fx.group, this.shots.group, this.hazards.group, this.pickups.group);
    const s = spec.rooms[0], d = s.doors[0], p = this.player;
    const old = p.load; this.player = new Player(old); this.player.god = p.god; this.player.view = p.view; this.player.blend = p.blend; this.player.assist = p.assist; this.player.baseFov = p.baseFov;
    this.player.yaw = Math.atan2(-(d.x - s.x), -(d.z - s.z));
    this.player.pos.set(s.x - (d.x - s.x) * 0.5, 0, s.z - (d.z - s.z) * 0.5);
    let k = 0;
    for (const r of this.stage.rooms) {
      if (r.spec.kind === 'combat') r.waves = this.planWaves(k++);
      else if (r.spec.kind === 'boss') r.waves = [[this.level.boss!]];
      else if (r.spec.kind === 'shop') { this.pickups.stockShop(r); this.keeper(r); }
      else if (r.spec.kind === 'vault') this.pickups.chest(r.spec.x, r.spec.z, 0.2, 1, 2);
      else if (r.spec.kind === 'secret') {
        const h = this.level.secret && HIDDEN[this.level.secret];
        if (h) this.pickups.portal(r.spec.x, r.spec.z, h.id, h.name, 0xc45cff); else this.pickups.chest(r.spec.x, r.spec.z, 0.6, 2, 3);
      }
    }
    this.ev.emit('level', this.level);
  }
  private keeper(r: Room) {
    const rig = shopkeeperModel(), side = r.spec.doors[0].dir === 3 ? 1 : -1;
    rig.root.position.set(r.spec.x, 0, r.spec.z + side * (r.spec.d / 2 - 1.6)); this.group.add(rig.root); r.keeper = rig;
  }
  private planWaves(i: number): string[][] {
    const n = this.level.n, rng = this.rng, waves = 1 + (n > 1 || i > 0 ? 1 : 0) + (n >= 7 && rng.chance(0.5) ? 1 : 0), out: string[][] = [];
    for (let w = 0; w < waves; w++) {
      let left = (3 + n * 0.72 + i * 0.5) * (w ? 1.1 : 1); const list: string[] = [];
      while (left > 0.4 && list.length < 11) { const id = rng.weighted(this.level.pool); if (FOES[id].cost > left + 0.8 || (id === 'golem' && list.filter((x) => x === 'golem').length >= 2)) { left -= 0.35; continue; } list.push(id); left -= FOES[id].cost; }
      out.push(list.length ? list : [this.level.pool[0][0]]);
    }
    return out;
  }
  after(t: number, fn: () => void) { this.timers.push({ t, fn }); }

  // ---- queries -------------------------------------------------------------
  attackers() { let n = 0; for (const e of this.enemies) if (e.act) n++; return n; }
  aimTarget(o: THREE.Vector3, d: THREE.Vector3, cone: number, max: number): { e: Enemy; ang: number } | null {
    let best: { e: Enemy; ang: number } | null = null;
    for (const e of this.enemies) {
      if (!e.hittable) continue;
      const c = e.center().sub(o), l = c.length();
      if (l > max || l < 0.1) continue;
      const ang = c.divideScalar(l).angleTo(d) - e.r / Math.max(l, 1);
      if (ang < cone && (!best || ang < best.ang) && this.phys.los(o, e.center())) best = { e, ang };
    }
    return best;
  }
  hitscan(o: THREE.Vector3, d: THREE.Vector3, range: number, pierce: boolean) {
    const wall = this.phys.ray(o, d, range); let end = wall ? wall.t : range;
    let hits: { e: Enemy; t: number; head: boolean; p: THREE.Vector3 }[] = [];
    for (const e of this.enemies) {
      const c = e.hittable && segCapsule(o, d, end, e, 0.1);
      if (c) hits.push({ e, t: c.t, head: c.y > e.pos.y + e.h * e.def.head, p: o.clone().addScaledVector(d, c.t) });
    }
    hits.sort((a, b) => a.t - b.t);
    if (!pierce && hits.length) { hits = hits.slice(0, 1); end = hits[0].t; }
    return { hits, end: o.clone().addScaledVector(d, end), wall: !!wall && (pierce || !hits.length), prop: (wall?.box?.prop as Prop) ?? null };
  }
  nearProps(p: THREE.Vector3, r: number): Prop[] {
    const out: Prop[] = [];
    for (const b of this.phys.boxes) if (b.on && b.prop) { const x = Math.max(b.x0, Math.min(p.x, b.x1)) - p.x, z = Math.max(b.z0, Math.min(p.z, b.z1)) - p.z; if (x * x + z * z < r * r) out.push(b.prop); }
    return out;
  }
  private freshNav(r: Room) {
    if (r.navDirty) { r.nav.setBlocked([...r.spec.props.filter((p) => p.type !== 'pad' && p.type !== 'crate' && p.type !== 'barrel').map((p) => ({ x0: p.x - p.w / 2, x1: p.x + p.w / 2, z0: p.z - p.d / 2, z1: p.z + p.d / 2 })), ...r.props.filter((p) => !p.dead).map((p) => p.box)]); r.navDirty = false; }
    r.nav.flood(this.player.pos.x, this.player.pos.z);
  }
  spawnPoint(r: Room, min: number, max = 99): { x: number; z: number } {
    this.freshNav(r);
    const { nav } = r, P = this.player.pos; let best = { x: r.spec.x, z: r.spec.z }, bd = -1;
    for (let i = 0; i < 60; i++) {
      const c = this.rng.int(0, nav.dist.length - 1); if (nav.dist[c] < 0) continue;
      const q = nav.center(c), d = Math.hypot(q.x - P.x, q.z - P.z);
      if (d >= min && d <= max) return q;
      if (d > bd && d <= max) { bd = d; best = q; }
    }
    return best;
  }

  // ---- actions on the world --------------------------------------------------
  spawn(id: string, x: number, z: number, room: Room, elite = false) { const e = new Enemy(this, id, x, z, room, elite); this.enemies.push(e); if (e.brain) { this.boss = e; this.ev.emit('boss', e); } return e; }
  hitEnemy(e: Enemy, amount: number, o: HitOpts) {
    if (!e.hittable) return;
    if (e.immune) { this.ev.emit('num', e.center(), 0, 'IMMUNE'); this.ev.emit('sfx', 'block'); return; }
    if (e.blocks(o, amount)) { this.ev.emit('num', e.center(), 0, 'BLOCK'); this.ev.emit('sfx', 'block'); this.fx.burst(e.pos.x + Math.sin(e.yaw) * 0.7, e.pos.y + 1, e.pos.z + Math.cos(e.yaw) * 0.7, 0xffffff, 5, 5, 0.09, 0.25); return; }
    if (e.frozen > 0) amount *= 1.4;
    if (e.brain && e.stun > 0) amount *= 1.35;
    e.hp -= amount; e.hurtShow = 3;
    if (o.kind !== 'dot') {
      if (e.flashT < -0.13) e.flashT = e.brain ? 0.035 : 0.06; // rest between flashes so fast guns never bleach a target
      this.ev.emit('hit', o.crit, o.kind); this.ev.emit('num', e.center(), amount, o.crit ? 'crit' : '', e);
      if (o.dir && o.knock && !e.brain) { const k = o.knock / (e.def.ai === 'tank' ? 4 : 1); e.vel.x += o.dir.x * k; e.vel.z += o.dir.z * k; if (o.kind === 'melee' && k > 4) { e.vel.y = Math.min(6, k * 0.4); e.grounded = false; } }
      if (o.kind === 'melee' && !e.brain && e.def.ai !== 'tank' && e.act !== 'fuse') { e.stun = Math.max(e.stun, 0.28); e.act = ''; }
    }
    if (e.hp <= 0) { this.kill(e, o); return; }
    if (o.perk) this.perk(e, amount, o.perk, o.procs ?? 1);
  }
  private perk(e: Enemy, amount: number, k: Perk, procs: number) {
    if (k === 'fire') { e.burn = 3; e.burnDps = Math.max(e.burnDps * 0.9, amount * 0.35 / Math.max(1, procs) + 6); }
    else if (k === 'ice') { e.chill = 1.8; if (this.rng.chance(0.07 * procs)) e.freeze(this, 1.4); }
    else if (k === 'shock' && this.rng.chance(0.4 * procs)) {
      let t: Enemy | null = null, bd = 7.5;
      for (const x of this.enemies) if (x !== e && x.hittable) { const d = x.pos.distanceTo(e.pos); if (d < bd) { bd = d; t = x; } }
      if (t) { this.fx.lightning(e.center(), t.center()); this.ev.emit('sfx', 'zap'); this.hitEnemy(t, amount * 0.5, { kind: 'bullet' }); }
    } else if (k === 'boom' && this.rng.chance(0.14 * procs)) { const c = e.center(); this.explode(c, 2.6, amount * 0.7, 'player', 0xff4d9a); }
  }
  explode(p: THREE.Vector3, r: number, dmg: number, from: 'player' | 'enemy' | 'neutral', color: number, perk: Perk | null = null, party = false) {
    this.fx.boom(p.x, p.y, p.z, color, r); if (party) this.fx.confetti(p.x, p.y, p.z, 40);
    this.ev.emit('sfx', r > 2.7 ? 'boom' : 'pop'); this.ev.emit('shake', Math.min(0.8, r * 0.13));
    if (from !== 'enemy') for (const e of [...this.enemies]) {
      const c = e.center(), d = Math.max(0, c.distanceTo(p) - e.r); if (d > r) continue;
      this.hitEnemy(e, dmg * (1 - 0.45 * (d / r)), { kind: 'boom', dir: c.sub(p).setY(0).normalize(), knock: 8, perk, procs: 1 });
    }
    const c = this.player.chest, d = Math.max(0, c.distanceTo(p) - 0.4);
    if (d < r) {
      if (from === 'player') { if (d < r * 0.7) { const u = c.sub(p).normalize(); this.player.vel.addScaledVector(u, 7); this.player.vel.y = Math.max(this.player.vel.y, 8); this.player.grounded = false; } }
      else this.hurt(dmg * (1 - 0.5 * (d / r)), p);
    }
    for (const q of this.nearProps(p, r)) this.after(0.09, () => this.hitProp(q, dmg));
  }
  hitProp(p: Prop, dmg: number) {
    if (p.dead) return;
    p.hp -= dmg; this.fx.burst(p.x, p.h * 0.6, p.z, p.type === 'crack' ? 0xffe94d : 0xc9b8ff, 3, 4, 0.12, 0.35);
    if (p.hp > 0) return;
    p.dead = true; p.room.navDirty = true; this.phys.remove(p.box); p.mesh.removeFromParent();
    if (p.type === 'barrel') this.explode(v3(p.x, 0.8, p.z), 4.4, 70 * (1 + 0.12 * (this.level.n - 1)), 'neutral', 0xff7a3c);
    else if (p.type === 'crack') {
      this.fx.burst(p.x, 2, p.z, this.level.theme.wall, 60, 9, 0.4, 0.9); this.fx.confetti(p.x, 2, p.z, 50); this.ev.emit('sfx', 'secret'); this.ev.emit('shake', 0.6); this.ev.emit('banner', 'Secret found!'); this.stats.secrets++;
      if (p.room.state === 'active') this.stage.setDoors(p.room, true);
    } else {
      this.fx.burst(p.x, 0.7, p.z, 0x9a7cff, 18, 6, 0.24, 0.6); this.ev.emit('sfx', 'crate');
      const at = v3(p.x, 0.7, p.z), up = () => v3(this.rng.range(-2, 2), 5, this.rng.range(-2, 2)), k = this.rng.weighted([['coin', 5], ['kunai', 2], ['health', 1.4], ['shard', 1.4], ['frag', 0.5], ['cryo', 0.4], ['none', 1.5]] as const);
      if (k === 'coin') for (let i = 0; i < 3; i++) this.pickups.supply('coin', 1 + Math.round(this.level.n / 3), at, up()); else if (k !== 'none') this.pickups.supply(k, k === 'kunai' ? 2 : 1, at, up());
    }
  }
  heal(n: number) { const L = this.player.load; L.hp = Math.min(MAX.hp, L.hp + n); this.ev.emit('sfx', 'heal'); this.ev.emit('healed', n); this.fx.burst(this.player.pos.x, this.player.pos.y + 1, this.player.pos.z, 0x5dff7a, 12, 3, 0.12, 0.6, 1); }
  hurt(dmg: number, from: THREE.Vector3 | null, dot = false) {
    const p = this.player, L = p.load;
    if (p.dead || this.done || (!dot && p.iframes > 0)) return;
    if (!dot) p.iframes = 0.14;
    p.hurtT = 0.3; this.ev.emit('hurt', dmg, from, dot);
    if (p.god) return;
    const a = Math.min(L.armor, dmg); L.armor -= a; L.hp -= dmg - a;
    if (L.hp <= 0) { L.hp = 0; p.dead = true; this.slowmo = 1.2; this.fx.confetti(p.pos.x, p.pos.y + 1, p.pos.z, 40); this.ev.emit('sfx', 'die'); this.ev.emit('death'); }
  }
  kill(e: Enemy, o: HitOpts) {
    if (e.dead) return;
    e.dead = true; e.remove(); this.enemies = this.enemies.filter((x) => x !== e);
    const c = e.center(), col = e.def.color, k = Math.min(2.5, e.r / 0.5);
    this.fx.burst(c.x, c.y, c.z, col, 26 * k, 7, 0.18 * k, 0.75); this.fx.burst(c.x, c.y, c.z, 0xffffff, 8, 5, 0.12, 0.4); this.fx.ring(e.pos.x, 0.05, e.pos.z, col, 1.8 * k, 0.35);
    this.ev.emit('sfx', e.def.human ? 'koHuman' : 'koMonster'); this.stats.kills++;
    this.combo = this.comboT > 0 ? this.combo + 1 : 1; this.comboT = 3.4; this.stats.bestCombo = Math.max(this.stats.bestCombo, this.combo);
    this.ev.emit('kill', e, this.combo, o.kind);
    if (e.id === 'boomling') this.explode(c, 3.3, e.dmg, 'neutral', col);
    if (e.id === 'glorp') for (const s of [-1, 1]) { const m = this.spawn('glorpling', e.pos.x + s * 0.5, e.pos.z, e.room); m.spawnT = 0.15; m.summoned = e.summoned; }
    this.drop(e);
    if (e.brain) {
      this.boss = null; this.slowmo = 1.6; this.shots.clearEnemy(); this.hazards.clear(); this.ev.emit('bossDead', e); this.ev.emit('shake', 1);
      for (let i = 0; i < 5; i++) this.after(i * 0.16, () => this.fx.boom(c.x + this.rng.range(-2, 2), c.y + this.rng.range(-1, 1.5), c.z + this.rng.range(-2, 2), col, 2.6));
      this.fx.confetti(c.x, c.y, c.z, 200);
      for (const x of [...this.enemies]) { x.summoned = true; this.kill(x, { kind: 'dot' }); }
    }
  }
  private drop(e: Enemy) {
    const rng = this.rng, n = this.level.n, L = this.player.load, at = e.center(), up = (k = 3) => v3(rng.range(-k, k), rng.range(5, 8), rng.range(-k, k));
    const s = (id: 'health' | 'shard' | 'kunai' | 'frag' | 'cryo' | 'medkit', c = 1) => this.pickups.supply(id, c, at, up());
    let coins = Math.round(e.def.coin * (1 + 0.03 * (n - 1)) * (e.elite ? 2.5 : 1) * (e.summoned ? 0.4 : 1) * (1 + Math.min(0.5, this.combo * 0.04)));
    const piles = Math.min(e.brain ? 24 : 5, coins); for (let i = 0; i < piles; i++) { const v = Math.ceil(coins / (piles - i)); coins -= v; if (v > 0) this.pickups.supply('coin', v, at, up(e.brain ? 6 : 3)); }
    if (e.brain) { for (let i = 0; i < 3; i++) s('health'); s('shard'); s('shard'); s('medkit'); return; }
    const hurt = 1 - L.hp / MAX.hp, k = e.summoned ? 0.6 : e.id === 'glorpling' ? 0.4 : 1;
    if (rng.chance((0.1 + hurt * 0.2) * k)) s('health');
    if (rng.chance(0.12 * k)) s('shard');
    if (rng.chance((L.kunai < 5 ? 0.25 : 0.12) * k)) s('kunai', 2);
    if (rng.chance(0.05 * k)) s(rng.chance(0.6) ? 'frag' : 'cryo');
    if (rng.chance(0.02 * k)) s('medkit');
    if (e.summoned) return;
    this.sinceGear++;
    if (e.elite || this.sinceGear > 15 || rng.chance(0.07)) { this.sinceGear = 0; this.pickups.toss(rollGear(rng, n, e.elite ? 0.35 : 0.05, e.elite ? 1 : 0), e.pos); }
  }
  leave(to: string | null) { if (this.done) return; this.done = true; this.ev.emit('sfx', 'portal'); this.ev.emit('exit', to); }

  // ---- main loop ---------------------------------------------------------------
  update(real: number, a: Actions) {
    let dt = real;
    if (this.hitstop > 0) { this.hitstop -= real; dt *= 0.06; }
    if (this.slowmo > 0) { this.slowmo -= real; dt *= 0.32; }
    this.time += dt; if (!this.done && !this.player.dead) this.stats.time += real;
    const due = this.timers.filter((t) => (t.t -= dt) <= 0); if (due.length) { this.timers = this.timers.filter((t) => t.t > 0); for (const t of due) t.fn(); }
    const p = this.player;
    if (!p.dead && !this.done) { p.update(this, dt, a); if (a.interact) this.pickups.interact(); }
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) { this.combo = 0; this.ev.emit('comboEnd'); } }
    this.rooms(dt);
    for (const e of [...this.enemies]) if (!e.dead) e.update(dt);
    this.shots.update(dt); this.hazards.update(dt); this.pickups.update(dt); this.fx.update(dt);
    this.stage.update(this.time, p.pos.x, p.pos.y, p.pos.z);
  }
  private rooms(dt: number) {
    const p = this.player.pos, here = this.stage.roomAt(p.x, p.z);
    if (here && !here.seen) { here.seen = true; if (here.spec.kind === 'shop') this.ev.emit('toast', "Blip's Shop! Spend your bolts here."); }
    if (!this.active) { this.room = here; const inside = this.stage.roomAt(p.x, p.z, 1.7); if (inside && inside.state === 'idle') this.enter(inside); }
    for (const r of this.stage.rooms) if (r.keeper && !this.headless) { r.keeper.root.rotation.y = Math.atan2(p.x - r.keeper.root.position.x, p.z - r.keeper.root.position.z); r.keeper.animate(dt, 0); }
    const r = this.room; if (!r) return;
    // Shimmer near a cracked wall so sharp eyes get a hint
    for (const d of r.doors) if (d.crack && !d.crack.dead && Math.random() < 0.05) this.fx.burst(d.x, 0.6 + Math.random() * 2.6, d.z, 0xffe94d, 1, 1, 0.09, 0.8, 0.6);
    if (r.state !== 'active') return;
    this.navT -= dt; if (this.navT <= 0) { this.navT = 0.2; this.freshNav(r); }
    if (this.enemies.length) { this.dry = 0; return; }
    this.dry += dt; if (this.dry < 0.55) return;
    this.dry = 0; r.wave++;
    if (r.wave < r.waves.length) this.wave(r); else this.clear(r);
  }
  private enter(r: Room) {
    this.room = r; r.state = 'active'; r.wave = 0; this.stage.setDoors(r, true); this.ev.emit('sfx', 'lock'); this.ev.emit('fight', r); this.wave(r);
  }
  private wave(r: Room) {
    const list = r.waves[r.wave];
    list.forEach((id) => {
      const boss = FOES[id].ai === 'boss', q = boss ? { x: r.spec.x, z: r.spec.z } : this.spawnPoint(r, 7);
      this.spawn(id, q.x, q.z, r, !boss && this.level.n > 1 && this.rng.chance(0.03 + this.level.n * 0.008));
    });
    if (r.wave > 0) this.ev.emit('toast', r.wave === r.waves.length - 1 ? 'Last wave!' : 'More incoming!');
  }
  private clear(r: Room) {
    r.state = 'clear'; this.stage.setDoors(r, false); this.shots.clearEnemy(); this.hazards.clear(); this.ev.emit('sfx', 'clear'); this.ev.emit('cleared', r);
    if (!r.spec.last) { if (!r.spec.main) { const q = this.spawnPoint(r, 3, 9); this.pickups.chest(q.x, q.z, 0.2, 1, 1); } return; }
    const q = this.spawnPoint(r, 5, 12), boss = !!this.level.boss;
    this.pickups.portal(q.x, q.z, null, this.level.id === 'l12' ? 'Escape the lab' : 'Next level', 0x2ef2ff);
    let c = this.spawnPoint(r, 3, 12);
    for (let i = 0; i < 30 && Math.hypot(c.x - q.x, c.z - q.z) < 3.5; i++) c = this.spawnPoint(r, 3, 14);
    this.pickups.chest(c.x, c.z, boss ? 0.8 : 0.1, boss ? 2 : 0, boss ? 3 : 1);
    this.ev.emit('banner', boss ? 'Boss defeated!' : 'Level clear! Find the portal');
  }
}
