import * as THREE from 'three';
import { angDiff, clamp, damp, segCapsule, v3 } from '../core/math';
import { ARMOR_MAX, GUNS, MELEES, PERKS, levelScale, type ArmorItem, type GunItem, type MeleeItem, type Rarity } from '../data/items';
import type { Actions } from './actions';
import type { Enemy } from './enemy';
import type { World } from './world';

export interface Loadout {
  hp: number; armor: number; suit: ArmorItem; guns: (GunItem | null)[]; cur: number; melee: MeleeItem;
  kunai: number; frag: number; cryo: number; nade: 'frag' | 'cryo'; medkits: number; coins: number;
}
export const MAX = { hp: 100, kunai: 20, nade: 5, medkits: 3 };
export function freshLoadout(): Loadout {
  return {
    hp: 100, armor: 25, suit: { kind: 'armor', rarity: 0 as Rarity },
    guns: [{ kind: 'gun', id: 'zip', rarity: 0, level: 1, perk: null, dmg: GUNS.zip.dmg, mag: GUNS.zip.mag }, null, null], cur: 0,
    melee: { kind: 'melee', id: 'katana', rarity: 0, level: 1, dmg: MELEES.katana.dmg },
    kunai: 10, frag: 2, cryo: 1, nade: 'frag', medkits: 1, coins: 0,
  };
}

const SPEED = 8.7, JUMP = 9.6, GRAV = 26, EYE = 1.55;

export class Player {
  pos = v3(); vel = v3(); r = 0.42; h = 1.75; grounded = true;
  yaw = 0; pitch = 0; view: 1 | 3 = 3; blend = 1;
  load: Loadout; dead = false; god = false; assist = true;
  cam = { pos: v3(), dir: v3(0, 0, -1), fov: 78 }; baseFov = 78; aimK = 0;
  fireCd = 0; reload = 0; reloadMax = 1; kick = 0; swapT = 0;
  swingT = 0; swingMax = 0.3; combo = 0; comboT = 0; parry = 0; swings = 0; private swingHit = false;
  throwT = 0; throws = 0; dashT = 0; dashes = 2; dashCd = 0; iframes = 0; healT = 0;
  private jumps = 0; private coyote = 0; private jumpBuf = 0; private dashDir = v3(); private stepT = 0;
  hurtT = 0; shots = 0;

  constructor(load: Loadout) { this.load = structuredClone(load); }
  get gun(): GunItem | null { return this.load.guns[this.load.cur]; }
  get armorMax() { return ARMOR_MAX[this.load.suit.rarity]; }
  get eye() { return v3(this.pos.x, this.pos.y + EYE, this.pos.z); }
  get chest() { return v3(this.pos.x, this.pos.y + 1, this.pos.z); }
  look(out = v3()) { const c = Math.cos(this.pitch); return out.set(-Math.sin(this.yaw) * c, Math.sin(this.pitch), -Math.cos(this.yaw) * c); }

  update(w: World, dt: number, a: Actions) {
    this.aimInput(w, dt, a);
    this.moveBody(w, dt, a);
    this.updateCam(w, dt, a);
    this.weapons(w, dt, a);
    this.hurtT = Math.max(0, this.hurtT - dt); this.iframes -= dt; this.kick *= Math.exp(-dt * 12);
  }

  private aimInput(w: World, dt: number, a: Actions) {
    let slow = 1;
    if (a.pad && this.assist) {
      const t = w.aimTarget(this.cam.pos, this.look(), a.aim ? 0.16 : 0.12, 45);
      if (t) {
        slow = 0.55;
        const c = t.e.center(), dx = c.x - this.cam.pos.x, dz = c.z - this.cam.pos.z;
        const ty = Math.atan2(-dx, -dz), tp = Math.atan2(c.y - this.cam.pos.y, Math.hypot(dx, dz));
        const active = Math.abs(a.lookX) + Math.abs(a.lookY) > 1e-4 || Math.hypot(a.mx, a.mz) > 0.2 || a.fire;
        if (active) { const k = 1 - Math.exp(-dt * (a.aim ? 6 : 3.2)); this.yaw += angDiff(this.yaw, ty) * k; this.pitch += (tp - this.pitch) * k * 0.7; }
      }
    }
    this.yaw -= a.lookX * slow;
    this.pitch = clamp(this.pitch - a.lookY * slow, -1.45, 1.45);
    if (a.view) { this.view = this.view === 1 ? 3 : 1; w.ev.emit('view', this.view); }
  }

  private moveBody(w: World, dt: number, a: Actions) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    let x = c * a.mx - s * a.mz, z = -s * a.mx - c * a.mz;
    const l = Math.hypot(x, z);
    if (l > 1) { x /= l; z /= l; }
    this.dashCd -= dt;
    if (this.dashes < 2 && this.dashCd <= 0) { this.dashes++; this.dashCd = 1.1; }
    if (a.dash && this.dashes > 0 && this.dashT <= 0) {
      if (l > 0.1) this.dashDir.set(x, 0, z).normalize(); else this.dashDir.set(-s, 0, -c);
      this.dashT = 0.17; this.dashes--; this.dashCd = 1.1; this.iframes = 0.27; this.vel.y = Math.max(this.vel.y, 0);
      w.ev.emit('sfx', 'dash'); w.fx.burst(this.pos.x, this.pos.y + 0.5, this.pos.z, 0x2ef2ff, 14, 4, 0.12, 0.35);
    }
    const g = this.gun, firing = a.fire && !!g && this.reload <= 0;
    const sp = SPEED * (a.aim ? 0.68 : 1) * (firing && g ? GUNS[g.id].slow ?? 1 : 1);
    if (this.dashT > 0) {
      this.dashT -= dt; this.vel.x = this.dashDir.x * 25; this.vel.z = this.dashDir.z * 25; this.vel.y = Math.max(0, this.vel.y);
      w.fx.burst(this.pos.x, this.pos.y + 0.9, this.pos.z, 0x2ef2ff, 2, 1, 0.14, 0.3, 0);
      if (this.dashT <= 0) { this.vel.x *= 0.42; this.vel.z *= 0.42; }
    } else {
      const k = this.grounded ? 15 : 6;
      this.vel.x = damp(this.vel.x, x * sp, k, dt); this.vel.z = damp(this.vel.z, z * sp, k, dt);
    }
    if (this.grounded) { this.coyote = 0.1; this.jumps = 0; } else this.coyote -= dt;
    this.jumpBuf = a.jump ? 0.12 : this.jumpBuf - dt;
    if (this.jumpBuf > 0) {
      if (this.coyote > 0) { this.vel.y = JUMP; this.jumps = 1; this.coyote = 0; this.jumpBuf = 0; this.grounded = false; w.ev.emit('sfx', 'jump'); }
      else if (this.jumps < 2) { this.vel.y = JUMP; this.jumps = 2; this.jumpBuf = 0; w.ev.emit('sfx', 'jump2'); w.fx.ring(this.pos.x, this.pos.y, this.pos.z, 0x2ef2ff, 1.2, 0.25); }
    }
    const was = this.grounded, vy = this.vel.y;
    w.phys.move(this, dt, this.dashT > 0 ? 0 : GRAV);
    if (!was && this.grounded && vy < -8) w.ev.emit('sfx', 'land');
    if (this.grounded) {
      if (this.pos.y < 0.3) for (const p of w.stage.pads) if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 1.25) {
        this.vel.y = 16.5; this.grounded = false; this.jumps = 1; this.coyote = 0; w.ev.emit('sfx', 'pad'); w.fx.ring(p.x, 0.1, p.z, 0x5dff7a, 2.2);
      }
      const v = Math.hypot(this.vel.x, this.vel.z);
      this.stepT -= v * dt;
      if (this.stepT <= 0 && v > 2) { this.stepT = 2.6; w.ev.emit('sfx', 'step'); }
    }
  }

  private updateCam(w: World, dt: number, a: Actions) {
    this.blend = damp(this.blend, this.view === 3 ? 1 : 0, 12, dt);
    if (this.blend < 0.004) this.blend = 0;
    this.aimK = damp(this.aimK, a.aim ? 1 : 0, 14, dt);
    const d = this.look(this.cam.dir), eye = this.eye, b = this.blend;
    this.cam.pos.copy(eye);
    if (b > 0) {
      const back = (3.7 - 1.7 * this.aimK) * b, side = 0.78 * b, up = 0.32 * b;
      const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
      // Step out over the shoulder first, then back, so hugging a wall never puts the hero in the way.
      const slide = (dir: THREE.Vector3, len: number) => { const hit = w.phys.ray(this.cam.pos, dir, len + 0.3); this.cam.pos.addScaledVector(dir, hit ? Math.max(0, Math.min(len, hit.t - 0.3)) : len); };
      slide(v3(rx * side, up, rz * side).normalize(), Math.hypot(side, up)); slide(d.clone().negate(), back);
      this.cam.pos.y = Math.max(0.2, this.cam.pos.y);
    }
    const zoom = this.gun ? GUNS[this.gun.id].zoom : 1.2;
    const f = (this.baseFov * Math.PI) / 360, zf = (Math.atan(Math.tan(f) / (1 + (zoom - 1) * this.aimK)) * 360) / Math.PI;
    this.cam.fov = damp(this.cam.fov, zf + (this.dashT > 0 ? 9 : 0), 18, dt);
  }

  /** Where the crosshair lands, ignoring anything between the camera and the hero in 3rd person. */
  aimPoint(w: World): THREE.Vector3 {
    const d = this.cam.dir, o = this.cam.pos.clone(), skip = this.eye.sub(o).dot(d);
    if (skip > 0) o.addScaledVector(d, skip);
    const wall = w.phys.ray(o, d, 120);
    let t = wall ? wall.t : 120;
    for (const e of w.enemies) { const h = e.hittable && segCapsule(o, d, t, e, 0.05); if (h && h.t < t) t = Math.max(h.t, 0.5) + e.r * 0.6; }
    return o.addScaledVector(d, Math.max(t, 1));
  }
  muzzle(): THREE.Vector3 {
    const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw), d = this.cam.dir, s = this.view === 1 ? 0.26 : 0.42;
    return v3(this.pos.x + rx * s + d.x * 0.7, this.pos.y + (this.view === 1 ? EYE - 0.18 : 1.28) + d.y * 0.7, this.pos.z + rz * s + d.z * 0.7);
  }

  swap(w: World, i: number) {
    if (i === this.load.cur || !this.load.guns[i]) return;
    this.load.cur = i; this.reload = 0; this.swapT = 0.22; this.fireCd = Math.max(this.fireCd, 0.16);
    w.ev.emit('sfx', 'swap');
  }
  startReload(w: World) {
    const g = this.gun;
    if (!g || this.reload > 0 || g.mag >= GUNS[g.id].mag) return;
    this.reload = this.reloadMax = GUNS[g.id].reload; w.ev.emit('sfx', 'reload');
  }

  private weapons(w: World, dt: number, a: Actions) {
    const L = this.load;
    this.fireCd -= dt; this.swapT -= dt; this.throwT -= dt; this.parry -= dt; this.healT -= dt; this.comboT -= dt;
    if (a.slot >= 0) this.swap(w, a.slot);
    if (a.cycle) for (let k = 1; k <= 3; k++) { const i = (L.cur + a.cycle * k + 9) % 3; if (L.guns[i]) { this.swap(w, i); break; } }
    if (a.nadeSwap) { L.nade = L.nade === 'frag' ? 'cryo' : 'frag'; w.ev.emit('sfx', 'swap'); }
    if (a.reload) this.startReload(w);
    const g = this.gun;
    if (this.reload > 0) { this.reload -= dt; if (this.reload <= 0 && g) { g.mag = GUNS[g.id].mag; w.ev.emit('sfx', 'reloaded'); } }
    if (a.heal && this.healT <= 0) {
      if (L.medkits > 0 && L.hp < MAX.hp) { L.medkits--; this.healT = 0.8; w.heal(60); }
      else w.ev.emit('sfx', 'nope');
    }

    // Close combat
    if (this.swingT > 0) {
      this.swingT -= dt;
      if (!this.swingHit && this.swingT <= this.swingMax - Math.min(0.09, this.swingMax * 0.35)) { this.swingHit = true; this.strike(w); }
    } else if (a.melee) this.startSwing(w);

    if (a.kunai && this.throwT <= 0) {
      if (L.kunai > 0) {
        L.kunai--; this.throwT = 0.2; this.throws++;
        const o = this.eye.addScaledVector(this.cam.dir, 0.4), p = this.aimPoint(w), d = p.sub(o).normalize();
        const t = w.aimTarget(this.cam.pos, this.cam.dir, 0.1, 40);
        w.shots.add({ pos: o, vel: d.multiplyScalar(48), dmg: 42 * levelScale(w.level.n), from: 'player', kind: 'kunai', r: 0.14, grav: 3, life: 2.5, home: t?.e });
        w.ev.emit('sfx', 'kunai');
      } else { this.throwT = 0.25; w.ev.emit('sfx', 'nope'); w.ev.emit('toast', 'Out of kunai. Pick them back up!'); }
    }
    if (a.nade && this.throwT <= 0) {
      if (L[L.nade] <= 0) { const o = L.nade === 'frag' ? 'cryo' : 'frag'; if (L[o] > 0) L.nade = o; }
      if (L[L.nade] > 0) {
        L[L.nade]--; this.throwT = 0.35; this.throws++;
        const d = this.cam.dir.clone().multiplyScalar(19); d.y += 4.5;
        w.shots.add({ pos: this.eye.addScaledVector(this.cam.dir, 0.5), vel: d, dmg: (L.nade === 'frag' ? 115 : 45) * levelScale(w.level.n), from: 'player', kind: L.nade, r: 0.2, grav: 20, life: 1.5, blast: L.nade === 'frag' ? 5 : 5.5, bounce: 6 });
        w.ev.emit('sfx', 'throw');
      } else { this.throwT = 0.25; w.ev.emit('sfx', 'nope'); }
    }

    if (g && a.fire && this.fireCd <= 0 && this.reload <= 0 && this.swapT <= 0 && this.swingT <= 0) {
      if (g.mag <= 0) this.startReload(w); else this.shoot(w, g, a.aim);
    }
  }

  private shoot(w: World, g: GunItem, aiming: boolean) {
    const def = GUNS[g.id], color = g.perk ? PERKS[g.perk].color : 0x8ff6ff;
    g.mag--; this.fireCd = 1 / def.rate; this.shots++; this.kick = Math.min(1.4, this.kick + def.kick * 14);
    this.pitch = clamp(this.pitch + def.kick * (aiming ? 0.35 : 0.6), -1.45, 1.45);
    const o = this.eye, aim = this.aimPoint(w).sub(o).normalize(), mz = this.muzzle();
    const spread = def.spread * (aiming ? 0.45 : 1);
    w.ev.emit('sfx', `gun_${g.id}`); w.ev.emit('shake', def.kick * 3.2); w.ev.emit('rumble', 0.2 + def.kick * 8, 60 + def.kick * 1500);
    w.fx.flash(mz.x, mz.y, mz.z, color, 9 + def.kick * 180); w.fx.burst(mz.x, mz.y, mz.z, color, 3, 3, 0.09, 0.14, 0);
    const right = v3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)), up = right.clone().cross(aim);
    const jitter = () => { const q = w.rng.next() * Math.PI * 2, m = Math.sqrt(w.rng.next()) * spread; return aim.clone().addScaledVector(right, Math.cos(q) * m).addScaledVector(up, Math.sin(q) * m).normalize(); };
    if (def.shot) {
      w.shots.add({ pos: o.addScaledVector(aim, 0.5), vel: jitter().multiplyScalar(def.shot.speed), dmg: g.dmg, from: 'player', kind: def.shot.blast ? 'rocket' : 'orb', r: def.shot.size, grav: def.shot.grav, life: def.range / def.shot.speed, bounce: def.shot.bounce, blast: def.shot.blast, perk: g.perk, color });
    } else {
      const tally = new Map<Enemy, { n: number; head: number }>();
      for (let i = 0; i < def.pellets; i++) {
        const d = jitter(), r = w.hitscan(o, d, def.range, !!def.pierce);
        w.fx.tracer(mz, r.end, color, def.pierce ? 0.09 : 0.035, def.pierce ? 0.16 : 0.06);
        for (const h of r.hits) { const t = tally.get(h.e) ?? { n: 0, head: 0 }; t.n++; if (h.head) t.head++; tally.set(h.e, t); w.fx.burst(h.p.x, h.p.y, h.p.z, h.e.def.color, 3, 4, 0.09, 0.3); }
        if (r.wall) { w.fx.burst(r.end.x, r.end.y, r.end.z, color, 3, 3, 0.07, 0.25); if (r.prop) w.hitProp(r.prop, g.dmg); }
      }
      for (const [e, t] of tally) w.hitEnemy(e, g.dmg * (t.n + t.head * 0.9), { crit: t.head > 0, kind: 'bullet', dir: aim, perk: g.perk, knock: Math.min(6, 0.6 + def.kick * 40), procs: Math.max(1, t.n / 3) });
    }
    if (g.mag <= 0) this.startReload(w);
  }

  private startSwing(w: World) {
    const m = MELEES[this.load.melee.id];
    this.combo = this.comboT > 0 ? (this.combo + 1) % 3 : 0;
    this.swingT = this.swingMax = m.time * (this.combo === 2 ? 1.25 : 1); this.comboT = this.swingMax + 0.45; this.swingHit = false; this.parry = 0.2; this.swings++; this.reload = 0;
    // Lunge at whoever is close so swings connect at full running speed.
    const t = w.aimTarget(this.eye, this.look(), 0.75, 6.5);
    if (t) { const d = t.e.pos.clone().sub(this.pos); d.y = 0; const l = d.length(); if (l > 1.6) { d.normalize().multiplyScalar(Math.min(20, (l - 1.1) * 7)); this.vel.x = d.x; this.vel.z = d.z; } }
    w.ev.emit('sfx', m.id === 'hammer' ? 'swing2' : 'swing');
    const c = this.eye; c.y -= 0.3;
    w.fx.slash(c, this.yaw + Math.PI, 0, 0x9dffea, m.reach, this.combo === 0 ? 0.45 : this.combo === 1 ? -0.45 : 1.2);
  }
  private strike(w: World) {
    const it = this.load.melee, m = MELEES[it.id], dir = this.look(), end = this.combo === 2;
    let hits = 0;
    for (const e of [...w.enemies]) {
      if (!e.hittable) continue;
      const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z, l = Math.hypot(dx, dz);
      if (l > m.reach + e.r || e.pos.y > this.pos.y + 2.6 || e.pos.y + e.h < this.pos.y - 0.6) continue;
      if (l > e.r + 0.8 && Math.abs(angDiff(Math.atan2(-dx, -dz), this.yaw)) > m.arc) continue;
      if (!w.phys.los(this.eye, e.center())) continue;
      w.hitEnemy(e, it.dmg * (end ? 1.7 : 1), { crit: end, kind: 'melee', dir: v3(dx, 0, dz).normalize(), perk: m.perk ?? null, knock: m.knock * (end ? 1.8 : 1), procs: 1 });
      hits++;
    }
    for (const p of w.nearProps(this.pos, m.reach + 0.6)) if (Math.abs(angDiff(Math.atan2(-(p.x - this.pos.x), -(p.z - this.pos.z)), this.yaw)) < 1.4) { w.hitProp(p, it.dmg); hits++; }
    if (hits) { w.hitstop = end ? 0.075 : 0.045; w.ev.emit('sfx', 'hitMelee'); w.ev.emit('shake', end ? 0.4 : 0.22); w.ev.emit('rumble', 0.7, 110); }
    void dir;
  }
}
