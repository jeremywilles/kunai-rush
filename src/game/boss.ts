import { v3 } from '../core/math';
import type { Enemy } from './enemy';
import type { World } from './world';

/** An attack yields how many seconds to wait. Yielding 0 resumes next frame with that frame's dt. */
type Script = Generator<number, void, number>;
type Attack = (e: Enemy, w: World) => Script;

const fan = (e: Enemy, w: World, n: number, arc: number, speed: number, kind: 'orb' | 'blade' = 'orb', k = 1) => {
  const p = w.player, m = e.muzzle(); m.y = Math.min(m.y, 2.2);
  const lead = v3(p.pos.x + p.vel.x * 0.15, p.pos.y + 1, p.pos.z + p.vel.z * 0.15), d = lead.sub(m).normalize();
  for (let i = 0; i < n; i++) w.shots.add({ pos: m, vel: d.clone().applyAxisAngle(v3(0, 1, 0), n > 1 ? (i / (n - 1) - 0.5) * arc : 0).multiplyScalar(speed), dmg: e.dmg * k, from: 'enemy', kind, r: kind === 'blade' ? 0.17 : 0.27, color: e.def.color, life: 5 });
  w.ev.emit('sfx', kind === 'blade' ? 'kunai' : 'foeOrb');
};
const spokes = (e: Enemy, w: World, n: number, off: number, speed: number, kind: 'orb' | 'blade' = 'orb') => {
  for (let i = 0; i < n; i++) { const a = off + (i / n) * Math.PI * 2; w.shots.add({ pos: v3(e.pos.x + Math.sin(a) * e.r, 1.0, e.pos.z + Math.cos(a) * e.r), vel: v3(Math.sin(a) * speed, 0, Math.cos(a) * speed), dmg: e.dmg * 0.8, from: 'enemy', kind, r: kind === 'blade' ? 0.17 : 0.26, color: e.def.color, life: 5 }); }
  w.ev.emit('sfx', 'foeOrb');
};
function* tell(e: Enemy, t: number): Script { while (t > 0) { const dt = yield 0; t -= dt; e.face(dt); e.go(0, 0, 0, dt); e.glint(); } }

const volley = (n: number, arc: number, bursts: number, gap = 0.4, speed = 17): Attack => function* (e, w) {
  yield* tell(e, 0.55);
  for (let i = 0; i < bursts; i++) { fan(e, w, n + (i % 2), arc, speed); e.rig.swing = 0.3; yield* tell(e, gap); }
};
const radial = (n: number, rings: number, gap = 0.55, speed = 9, kind: 'orb' | 'blade' = 'orb'): Attack => function* (e, w) {
  yield* tell(e, 0.6);
  for (let i = 0; i < rings; i++) { spokes(e, w, n, (i % 2) * (Math.PI / n), speed, kind); e.rig.squash = 1; yield gap; }
};
const spiral = (arms: number, time: number, speed = 9): Attack => function* (e, w) {
  yield* tell(e, 0.7);
  for (let t = 0, a = 0; t < time; t += 0.13, a += 0.23) { spokes(e, w, arms, a, speed); yield 0.13; }
};
const stomp = (rings: number, gap = 0.75): Attack => function* (e, w) {
  for (let i = 0; i < rings; i++) {
    e.rig.swing = -0.8; yield* tell(e, i ? gap : 0.8);
    e.rig.swing = 1.2; e.rig.squash = 1.2; w.hazards.shock(e.pos.x, e.pos.z, 26, 13, e.dmg, e.def.color);
  }
  yield 0.4;
};
const charge = (times: number, speed = 21): Attack => function* (e, w) {
  for (let i = 0; i < times; i++) {
    w.ev.emit('sfx', 'charge'); e.rig.squash = 1; yield* tell(e, i ? 0.5 : 0.8);
    const p = w.player.pos, dx = p.x - e.pos.x, dz = p.z - e.pos.z, l = Math.hypot(dx, dz) || 1, x = dx / l, z = dz / l;
    let t = Math.min(1.2, (l + 7) / speed), hit = false;
    while (t > 0) {
      const dt = yield 0; t -= dt; e.vel.x = x * speed; e.vel.z = z * speed; w.fx.burst(e.pos.x, 0.4, e.pos.z, e.def.color, 2, 3, 0.18, 0.4);
      if (!hit && e.dist() < e.r + 1 && p.y < e.pos.y + e.h * 0.8) { hit = true; w.hurt(e.dmg * 1.2, e.pos); }
      if (e.brain!.blocked && t < 0.9) { e.vel.set(0, 0, 0); w.ev.emit('sfx', 'slam'); w.ev.emit('shake', 0.7); if (!e.def.fly) { e.stun = 1.4; w.ev.emit('toast', 'Dazed! Go get it!'); } yield 0.1; break; }
    }
    e.vel.x *= 0.2; e.vel.z *= 0.2;
  }
};
const leap = (times: number, spokesN = 0): Attack => function* (e, w) {
  for (let i = 0; i < times; i++) {
    e.rig.squash = 1.4; yield* tell(e, i ? 0.35 : 0.6);
    const p = w.player.pos, T = 0.95, tx = p.x, tz = p.z;
    w.hazards.mark(tx, tz, e.r + 2.2, T, e.def.color); w.ev.emit('sfx', 'jump2');
    e.vel.set((tx - e.pos.x) / T, 0.5 * 24 * T, (tz - e.pos.z) / T); e.grounded = false;
    let t = 0;
    while (t < T * 2 && !(t > 0.3 && e.grounded)) { t += yield 0; }
    e.vel.set(0, 0, 0); e.rig.squash = 1.6;
    if (e.dist() < e.r + 2.2 && w.player.pos.y < 2) w.hurt(e.dmg * 1.3, e.pos);
    w.hazards.shock(e.pos.x, e.pos.z, 15, 13, e.dmg * 0.8, e.def.color);
    if (spokesN) spokes(e, w, spokesN, w.rng.next() * 3, 9);
  }
  yield 0.6;
};
const mortar = (n: number, goo: boolean): Attack => function* (e, w) {
  yield* tell(e, 0.5);
  for (let i = 0; i < n; i++) {
    const p = w.player, near = i % 2 === 0, s = e.room.spec, R = 2.7;
    const x = Math.max(s.x - s.w / 2 + 2, Math.min(s.x + s.w / 2 - 2, p.pos.x + (near ? p.vel.x * 0.5 : w.rng.range(-8, 8))));
    const z = Math.max(s.z - s.d / 2 + 2, Math.min(s.z + s.d / 2 - 2, p.pos.z + (near ? p.vel.z * 0.5 : w.rng.range(-8, 8))));
    w.hazards.mark(x, z, R, 1.05, e.def.color, () => { w.explode(v3(x, 0.5, z), R, e.dmg, 'enemy', e.def.color); if (goo) w.hazards.puddle(x, z, 2.2, e.def.color, 3.5, e.dmg * 0.8); });
    w.ev.emit('sfx', 'lob'); e.rig.swing = 0.5; yield 0.24;
  }
  yield 0.7;
};
const beams = (arms: number, time: number, spin: number): Attack => function* (e, w) {
  w.ev.emit('sfx', 'charge'); w.hazards.beams(e, arms, time, spin * w.rng.sign(), e.dmg, e.def.color);
  let t = time + 0.9; while (t > 0) { const dt = yield 0; t -= dt; e.go(0, 0, 0, dt); e.face(dt, 2); }
};
const call = (ids: string[], cap = 6): Attack => function* (e, w) {
  if (w.enemies.length - 1 >= cap) return;
  w.ev.emit('sfx', 'roar'); e.rig.swing = -1; yield* tell(e, 0.5);
  for (const id of ids) { const q = w.spawnPoint(e.room, 6), m = w.spawn(id, q.x, q.z, e.room); m.summoned = true; }
  yield 0.5;
};
/** Vanish, reappear beside the player, throw a fan or slash. */
const blink = (times: number): Attack => function* (e, w) {
  for (let i = 0; i < times; i++) {
    w.fx.burst(e.pos.x, e.pos.y + 1, e.pos.z, e.def.color, 26, 6, 0.2, 0.5); w.ev.emit('sfx', 'blink'); e.rig.root.visible = false; e.immune = true; yield 0.4;
    const q = w.spawnPoint(e.room, 6, 13); e.pos.x = q.x; e.pos.z = q.z; e.vel.set(0, 0, 0);
    e.rig.root.visible = true; e.immune = false; w.fx.burst(e.pos.x, e.pos.y + 1, e.pos.z, e.def.color, 26, 6, 0.2, 0.5);
    yield* tell(e, 0.42); fan(e, w, 5, 0.75, 21, 'blade', 0.8); yield* tell(e, 0.3);
  }
};
const flurry = (hits: number): Attack => function* (e, w) {
  let t = 1.6;
  while (t > 0 && e.dist() > e.r + 1.9) { const dt = yield 0; t -= dt; e.face(dt, 14); e.chase(dt, 13); }
  for (let i = 0; i < hits; i++) { e.rig.swing = -0.6; yield* tell(e, i ? 0.24 : 0.36); e.strikeNear(e.r + 2.3, e.dmg * 0.8); w.fx.slash(e.center(), e.yaw, 0, e.def.color, 2.6, i % 2 ? 0.5 : -0.5); }
  yield 0.5;
};

interface Phase { at: number; rest: number; speed: number; moves: Attack[]; shout?: string; guards?: string[] }
const BOSSES: Record<string, Phase[]> = {
  warden: [
    { at: 1, rest: 1.35, speed: 1, moves: [volley(5, 0.7, 2), stomp(1), charge(1), volley(3, 0.3, 3)] },
    { at: 0.55, rest: 1, speed: 1.25, shout: 'Warden Wrecks is fuming!', moves: [call(['hound', 'goon']), volley(5, 0.8, 3), stomp(2), charge(2), mortar(5, false)] },
  ],
  queen: [
    { at: 1, rest: 1.1, speed: 1, moves: [leap(1), radial(12, 2), mortar(5, true), call(['glorp', 'glorp'])] },
    { at: 0.62, rest: 0.9, speed: 1.2, shout: 'The Queen is bubbling over!', moves: [leap(2), spiral(3, 2.6), mortar(7, true), call(['glorp', 'spitter']), radial(14, 3)] },
    { at: 0.28, rest: 0.65, speed: 1.4, shout: 'Royal tantrum!', moves: [leap(3, 10), spiral(4, 3), radial(16, 3, 0.5), call(['glorpling', 'glorpling', 'glorpling'])] },
  ],
  grim: [
    { at: 1, rest: 1, speed: 1, moves: [volley(5, 0.7, 3), beams(1, 3, 0.95), mortar(6, false), radial(14, 2), blink(1)] },
    { at: 0.68, rest: 0.85, speed: 1.2, shout: 'Doctor Grim opens the cages!', guards: ['golem', 'hound', 'ninja'], moves: [beams(2, 3.6, 0.85), spiral(3, 3), blink(2), call(['ninja', 'peeper']), charge(1), volley(7, 1, 3)] },
    { at: 0.34, rest: 0.6, speed: 1.45, shout: 'He mixed himself with the monsters!', guards: ['glorp', 'spitter', 'glorp', 'hound'], moves: [leap(2, 12), beams(3, 4, 0.75), spiral(4, 3.2, 10), stomp(3, 0.65), charge(2, 24), mortar(9, true)] },
  ],
  bigfang: [
    { at: 1, rest: 1.1, speed: 1, moves: [charge(1, 19), leap(1), flurry(2)] },
    { at: 0.5, rest: 0.8, speed: 1.2, shout: 'Big Fang howls for the pack!', moves: [call(['hound', 'hound'], 4), charge(2, 21), leap(2), flurry(3)] },
  ],
  shade: [
    { at: 1, rest: 0.85, speed: 1, moves: [blink(2), flurry(3), charge(1, 26)] },
    { at: 0.5, rest: 0.6, speed: 1.2, shout: 'Now you see me...', moves: [blink(3), call(['ninja'], 4), flurry(4), radial(12, 3, 0.45, 12, 'blade'), charge(2, 26)] },
  ],
  megaeye: [
    { at: 1, rest: 0.95, speed: 1, moves: [beams(1, 3, 1), volley(5, 0.8, 3, 0.45, 13), radial(12, 2)] },
    { at: 0.5, rest: 0.7, speed: 1.3, shout: 'It is not blinking anymore!', moves: [beams(2, 3.6, 0.95), spiral(4, 3), call(['peeper', 'peeper'], 4), volley(7, 1, 3, 0.4, 14)] },
  ],
  crystal: [
    { at: 1, rest: 1.05, speed: 1, moves: [stomp(2), mortar(6, false), radial(12, 2, 0.6, 10), charge(1, 17)] },
    { at: 0.5, rest: 0.75, speed: 1.25, shout: 'The Crystal King cracks open!', moves: [stomp(3, 0.65), beams(3, 3.4, 0.7), mortar(8, false), spiral(4, 2.8, 10), leap(2, 8)] },
  ],
};
export const bossPhases = (id: string) => BOSSES[id].length;

export class BossBrain {
  phase = 0; blocked = false;
  private run: Script | null = null; private wait = 1.2; private rest = 0; private bag: Attack[] = []; private guards = false;
  constructor(private e: Enemy, private w: World) {}

  update(dt: number) {
    const { e, w } = this, list = BOSSES[e.id];
    const next = list[this.phase + 1];
    if (next && e.hp / e.maxHp <= next.at) { this.enter(this.phase + 1); return; }
    const ph = list[this.phase];
    if (this.guards) {
      e.face(dt); e.go(0, 0, 0, dt);
      if (Math.random() < 0.3) w.fx.ring(e.pos.x, 0.4, e.pos.z, 0x9dffea, e.r * 2, 0.4);
      if (!w.enemies.some((o) => o !== e && !o.dead)) { this.guards = false; e.immune = false; w.ev.emit('sfx', 'shatter'); w.ev.emit('toast', 'Shield down! Hit him now!'); e.stun = 1.6; }
      return;
    }
    if (this.run) {
      this.wait -= dt;
      if (this.wait <= 0) { const r = this.run.next(dt); if (r.done) { this.run = null; this.rest = ph.rest * w.rng.range(0.8, 1.2); } else this.wait = r.value; }
      if (this.run && this.wait > 0 && e.grounded) e.go(0, 0, 0, dt);
      return;
    }
    e.face(dt);
    const D = e.dist();
    if (D > e.r + 4) e.chase(dt, e.def.speed * ph.speed); else e.go(0, 0, 0, dt);
    this.rest -= dt;
    if (this.rest <= 0 && (e.grounded || e.def.fly)) {
      if (!this.bag.length) this.bag = w.rng.shuffle([...ph.moves]);
      this.run = this.bag.pop()!(e, w); this.wait = 0;
    }
  }
  private enter(i: number) {
    const { e, w } = this, ph = BOSSES[e.id][i];
    this.phase = i; this.run = null; this.bag = []; this.rest = 1; e.immune = false; e.rig.root.visible = true;
    w.hazards.drop(e); w.shots.clearEnemy();
    w.fx.ring(e.pos.x, 0.2, e.pos.z, e.def.color, 9, 0.6); w.fx.burst(e.pos.x, e.h * 0.6, e.pos.z, e.def.color, 40, 10, 0.25, 0.8);
    w.ev.emit('sfx', 'roar'); w.ev.emit('shake', 0.8); if (ph.shout) w.ev.emit('banner', ph.shout);
    if (e.id === 'grim' && i === 2) { const b = e.rig.root.getObjectByName('beast'); if (b) b.visible = true; e.rig.root.scale.multiplyScalar(1.18); }
    if (ph.guards) {
      this.guards = true; e.immune = true;
      for (const id of ph.guards) { const q = w.spawnPoint(e.room, 8); w.spawn(id, q.x, q.z, e.room).summoned = true; }
    }
    // Every phase drops help so long fights stay fair.
    w.pickups.supply('health', 1, e.center(), v3(3, 7, 0)); w.pickups.supply('shard', 1, e.center(), v3(-3, 7, 0));
    for (let k = 0; k < 3; k++) w.pickups.supply('kunai', 1, e.center(), v3(k * 2 - 2, 7, 3));
  }
}
