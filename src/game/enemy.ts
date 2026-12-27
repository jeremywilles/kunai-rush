import * as THREE from 'three';
import { angDiff, dampAng, damp, segCapsule, v3 } from '../core/math';
import { FOES, type FoeDef } from '../data/foes';
import type { Perk } from '../data/items';
import { BossBrain } from './boss';
import { Fx } from './fx';
import { foeModel, glowMat, type Rig } from './models';
import type { Room } from './stage';
import type { World } from './world';

export interface HitOpts { crit?: boolean; kind: 'bullet' | 'melee' | 'kunai' | 'boom' | 'dot'; dir?: THREE.Vector3; perk?: Perk | null; knock?: number; procs?: number }
const GRAV = 24;

export class Enemy {
  pos = v3(); vel = v3(); r: number; h: number; grounded = true; yaw = 0;
  hp: number; maxHp: number; dmg: number; def: FoeDef; rig: Rig; dead = false;
  spawnT = 0.75; flashT = 0; hurtShow = 0;
  act = ''; t = 0; cd: number; burst = 0; strafe = 1; strafeT = 0; see = false; private seeT: number;
  burn = 0; burnDps = 0; private burnTick = 0; chill = 0; frozen = 0; stun = 0; shield = 0;
  touch = 0; elite: boolean; immune = false; brain: BossBrain | null = null; private vfx: THREE.Object3D[] = [];
  private laser: THREE.Mesh | null = null; private aimDir = v3(0, 0, 1); private hopT = 0; summoned = false; stuckT = 0;

  constructor(readonly w: World, readonly id: string, x: number, z: number, readonly room: Room, elite = false) {
    const d = (this.def = FOES[id]), n = w.level.n, boss = d.ai === 'boss';
    this.elite = elite; const k = elite ? 1.25 : 1;
    this.r = d.r * k; this.h = d.h * k;
    this.maxHp = this.hp = d.hp * (boss ? 1 : 1 + 0.15 * (n - 1)) * w.diff.hp * (elite ? 2.3 : 1);
    this.dmg = d.dmg * (boss ? 1 : 1 + 0.05 * (n - 1)) * w.diff.hurt * (elite ? 1.2 : 1);
    this.pos.set(x, d.fly ? d.fly : 0, z);
    this.yaw = Math.atan2(w.player.pos.x - x, w.player.pos.z - z);
    this.rig = foeModel(id); this.rig.root.scale.multiplyScalar(k);
    this.cd = w.rng.range(0.4, 1.6); this.seeT = w.rng.range(0, 0.2); this.strafe = w.rng.sign();
    if (d.ai === 'shield') this.shield = 90 * (1 + 0.12 * (n - 1));
    if (boss) { this.brain = new BossBrain(this, w); this.spawnT = 1.6; }
    if (elite) { const g = Fx.groundRing(0xffd23c, this.r * 1.7); this.rig.root.add(g); this.vfx.push(g); }
    const c = d.human ? 0xff7a3c : 0x5dff7a;
    const beam = Fx.pillar(boss ? d.color : c, 12, this.r * 1.1); w.group.add(beam); beam.position.x = x; beam.position.z = z; this.vfx.push(beam);
    w.after(this.spawnT, () => { w.group.remove(beam); w.fx.ring(x, 0, z, boss ? d.color : c, this.r * 3); });
    this.rig.root.visible = false;
    w.group.add(this.rig.root); this.sync(0);
  }
  get hittable() { return !this.dead && this.spawnT <= 0; }
  center(o = v3()) { return o.set(this.pos.x, this.pos.y + this.h * 0.55, this.pos.z); }
  eyePos(o = v3()) { return o.set(this.pos.x, this.pos.y + this.h * 0.75, this.pos.z); }
  muzzle(): THREE.Vector3 {
    if (this.rig.muzzle && !this.w.headless) return this.rig.muzzle.getWorldPosition(v3());
    return v3(this.pos.x + Math.sin(this.yaw) * this.r, this.pos.y + this.h * 0.65, this.pos.z + Math.cos(this.yaw) * this.r);
  }
  freeze(w: World, t: number) {
    if (this.dead) return;
    if (this.brain) { this.chill = Math.max(this.chill, t); return; }
    this.frozen = Math.max(this.frozen, t); this.act = ''; this.dropLaser(); w.ev.emit('sfx', 'freeze');
  }
  dist() { const p = this.w.player.pos; return Math.hypot(p.x - this.pos.x, p.z - this.pos.z); }
  face(dt: number, k = 9) { const p = this.w.player.pos; this.yaw = dampAng(this.yaw, Math.atan2(p.x - this.pos.x, p.z - this.pos.z), k, dt); }
  go(x: number, z: number, sp: number, dt: number, k = 9) { this.vel.x = damp(this.vel.x, x * sp, k, dt); this.vel.z = damp(this.vel.z, z * sp, k, dt); }

  /** Run at the player: straight when the way is open, otherwise along the room's path field. */
  chase(dt: number, sp: number) {
    const p = this.w.player.pos, dx = p.x - this.pos.x, dz = p.z - this.pos.z, l = Math.hypot(dx, dz) || 1;
    let x = dx / l, z = dz / l;
    const low = v3(this.pos.x, 0.7, this.pos.z);
    if (l > 1.2 && !this.w.phys.los(low, v3(p.x, 0.7, p.z))) { const s = this.room.nav.step(this.pos.x, this.pos.z); if (s) { x = s.x; z = s.z; } }
    this.go(x, z, sp, dt);
    // The hero is camping on a ledge: jump up after them.
    if (!this.def.fly && this.grounded && p.y > this.pos.y + 0.9 && l < 5.5 && this.def.ai !== 'tank') { this.vel.y = Math.min(13.5, 6 + (p.y - this.pos.y) * 2.6); this.vel.x = (dx / l) * 7; this.vel.z = (dz / l) * 7; this.grounded = false; }
  }
  private circle(dt: number, sp: number, near: number, far: number) {
    const p = this.w.player.pos, dx = p.x - this.pos.x, dz = p.z - this.pos.z, l = Math.hypot(dx, dz) || 1;
    this.strafeT -= dt;
    if (this.strafeT <= 0) { this.strafeT = this.w.rng.range(0.8, 2.2); this.strafe = this.w.rng.sign(); }
    const f = l > far ? 1 : l < near ? -0.9 : 0;
    const x = (dx / l) * f + (-dz / l) * this.strafe * 0.8, z = (dz / l) * f + (dx / l) * this.strafe * 0.8;
    this.go(x, z, sp, dt, 6);
  }
  private wind(act: string, t: number) { this.act = act; this.t = t; }
  private fire(aim: THREE.Vector3, sp: number, off = 0, o: Partial<{ r: number; dmg: number; kind: 'orb' | 'blade'; color: number }> = {}) {
    const m = this.muzzle(), d = aim.clone().sub(m).normalize();
    if (off) d.applyAxisAngle(v3(0, 1, 0), off);
    this.w.shots.add({ pos: m, vel: d.multiplyScalar(sp), dmg: o.dmg ?? this.dmg, from: 'enemy', kind: o.kind ?? 'orb', r: o.r ?? 0.17, color: o.color ?? this.def.color, life: 4 });
  }
  private lob(blast: number, puddle: number, kind: 'goo' | 'rock', flight = 1.05) {
    const p = this.w.player, m = this.muzzle(), G = 16;
    const tx = p.pos.x + p.vel.x * 0.35, tz = p.pos.z + p.vel.z * 0.35;
    const vel = v3((tx - m.x) / flight, (0.1 - m.y) / flight + 0.5 * G * flight, (tz - m.z) / flight);
    this.w.shots.add({ pos: m, vel, dmg: this.dmg, from: 'enemy', kind, r: kind === 'rock' ? 0.45 : 0.28, grav: G, life: 3, blast, puddle, color: this.def.color });
    this.w.hazards.mark(tx, tz, blast, flight, this.def.color); this.w.ev.emit('sfx', 'lob');
  }
  private dropLaser() { if (this.laser) { this.w.group.remove(this.laser); this.laser = null; } }
  strikeNear(reach: number, dmg = this.dmg) {
    this.rig.swing = 1; this.w.ev.emit('sfx', 'swing');
    const p = this.w.player;
    if (this.dist() < reach && Math.abs(p.pos.y - this.pos.y) < 2) this.w.hurt(dmg, this.pos);
  }

  update(dt: number) {
    const { w } = this;
    this.flashT -= dt; this.hurtShow -= dt; this.touch -= dt; this.chill -= dt;
    if (this.spawnT > 0) { this.spawnT -= dt; if (this.spawnT <= 0) { this.rig.root.visible = true; w.ev.emit('sfx', this.brain ? 'roar' : 'spawn'); w.fx.burst(this.pos.x, this.pos.y + 0.8, this.pos.z, this.def.color, 16, 6, 0.14, 0.5); } this.sync(dt); return; }
    if (this.burn > 0) {
      this.burn -= dt; this.burnTick -= dt;
      if (this.burnTick <= 0) { this.burnTick = 0.3; w.fx.burst(this.pos.x, this.pos.y + this.h * 0.6, this.pos.z, 0xff6a2b, 4, 2.5, 0.13, 0.5, 1); w.hitEnemy(this, this.burnDps * 0.3, { kind: 'dot' }); if (this.dead) return; }
    }
    if (this.frozen > 0) { this.frozen -= dt; this.vel.x = this.vel.z = 0; if (this.frozen <= 0) w.fx.burst(this.pos.x, this.pos.y + 0.8, this.pos.z, 0xa8f0ff, 14, 5, 0.14, 0.5); if (!this.def.fly) w.phys.move(this, dt, GRAV); this.sync(dt); return; }
    const slow = this.chill > 0 ? 0.55 : 1, t = dt * slow;
    this.seeT -= dt; if (this.seeT <= 0) { this.seeT = 0.18; this.see = w.phys.los(this.eyePos(), w.player.chest); }
    if (this.stun > 0) { this.stun -= dt; this.go(0, 0, 0, dt, 5); if (Math.random() < 0.15) w.fx.burst(this.pos.x, this.pos.y + this.h, this.pos.z, 0xffe94d, 1, 2, 0.12, 0.4); }
    else if (this.brain) this.brain.update(t);
    else { this.cd -= t; this.t -= t; this.think(t); }
    if (this.dead) return;
    // Keep the crowd from stacking up
    for (const o of w.enemies) if (o !== this && !o.dead) { const dx = this.pos.x - o.pos.x, dz = this.pos.z - o.pos.z, m = (this.r + o.r) * 0.95, q = dx * dx + dz * dz; if (q < m * m && q > 1e-5) { const l = Math.sqrt(q), k = ((m - l) / l) * (this.brain ? 0.05 : 0.5); this.pos.x += dx * k; this.pos.z += dz * k; } }
    const vx = this.vel.x, vz = this.vel.z, fr = this.r;
    this.vel.x *= slow; this.vel.z *= slow; this.r = Math.min(fr, 1.15);
    let blocked: boolean;
    if (this.def.fly) { blocked = w.phys.move(this, dt, 0); this.pos.y = damp(this.pos.y, this.def.fly + Math.sin(w.time * 2 + this.strafe) * 0.3, 3, dt); this.vel.y = 0; this.grounded = false; }
    else blocked = w.phys.move(this, dt, GRAV);
    if (this.brain) this.brain.blocked = blocked;
    this.r = fr; if (!blocked) { this.vel.x = vx; this.vel.z = vz; }
    const s = this.room.spec;
    if (Math.abs(this.pos.x - s.x) > s.w / 2 + 0.6 || Math.abs(this.pos.z - s.z) > s.d / 2 + 0.6 || !Number.isFinite(this.pos.x)) { const q = w.spawnPoint(this.room, 0); this.pos.set(q.x, this.def.fly ?? 0, q.z); this.vel.set(0, 0, 0); }
    this.sync(dt);
  }

  private think(dt: number) {
    const { w, def } = this, p = w.player, D = this.dist(), n = w.level.n, rng = w.rng, sp = def.speed;
    const may = () => this.cd <= 0 && w.attackers() < 3 + n / 3;
    this.face(dt, this.act === 'leap' ? 0 : 9); this.rig.aim = def.human ? damp(this.rig.aim, this.act || def.ai === 'gunner' || def.ai === 'sniper' ? 1 : 0.45, 10, dt) : 0;
    switch (def.ai) {
      case 'gunner':
        if (this.act === 'wind') { this.go(0, 0, 0, dt); this.glint(); if (this.t <= 0) { this.act = 'burst'; this.burst = 3; this.t = 0; } }
        else if (this.act === 'burst') { this.go(0, 0, 0, dt); if (this.t <= 0) { this.fire(p.chest, 17 + n * 0.5, (rng.next() - 0.5) * 0.12); w.ev.emit('sfx', 'foeShot'); this.t = 0.14; if (--this.burst <= 0) { this.act = ''; this.cd = rng.range(1.5, 2.6); } } }
        else if (!this.see) this.chase(dt, sp); else { this.circle(dt, sp, 5, 13); if (may()) this.wind('wind', 0.42); }
        break;
      case 'shield':
        if (this.act === 'wind') { this.go(0, 0, 0, dt); if (this.t <= 0) { this.strikeNear(2.6); this.act = ''; this.cd = 1.2; } }
        else if (D < 2 && Math.abs(p.pos.y - this.pos.y) < 1.5) { this.go(0, 0, 0, dt); if (this.cd <= 0) { this.wind('wind', 0.45); this.rig.swing = -0.5; } }
        else this.chase(dt, sp * (D > 9 ? 1.5 : 1));
        break;
      case 'sniper':
        if (this.act === 'wind') {
          this.go(0, 0, 0, dt);
          const m = this.muzzle();
          if (this.t > 0.32) this.aimDir.copy(p.chest).sub(m).normalize();
          const hit = w.phys.ray(m, this.aimDir, 60), len = hit ? hit.t : 60;
          if (!this.laser) { this.laser = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), glowMat(0xff3d5e, 1.6, 0.7, true)); w.group.add(this.laser); w.ev.emit('sfx', 'charge'); }
          const f = this.t < 0.32 ? 0.07 : 0.025;
          this.laser.position.copy(m).addScaledVector(this.aimDir, len / 2); this.laser.scale.set(f, f, len); this.laser.lookAt(m);
          if (this.t <= 0) {
            this.dropLaser(); this.act = ''; this.cd = rng.range(2, 3.2);
            w.fx.tracer(m, m.clone().addScaledVector(this.aimDir, len), 0xff3d5e, 0.16, 0.22); w.ev.emit('sfx', 'gun_long');
            if (segCapsule(m, this.aimDir, len, p, 0.08)) w.hurt(this.dmg, m);
          }
        } else if (!this.see) this.chase(dt, sp); else { this.circle(dt, sp, 10, 20); if (may()) this.wind('wind', 1.3); }
        break;
      case 'ninja':
        if (this.act === 'slash') { this.go(0, 0, 0, dt); if (this.t <= 0) { this.strikeNear(2.4); this.act = ''; this.cd = 0.9; } }
        else if (this.act === 'throw') { this.go(0, 0, 0, dt); this.glint(); if (this.t <= 0) { for (const o of [-0.16, 0, 0.16]) this.fire(p.chest, 21, o, { kind: 'blade', r: 0.14, dmg: this.dmg * 0.8 }); w.ev.emit('sfx', 'kunai'); this.act = ''; this.cd = rng.range(1.6, 2.6); this.strafe *= -1; this.hopT = 0.25; } }
        else if (this.hopT > 0) { this.hopT -= dt; const x = p.pos.x - this.pos.x, z = p.pos.z - this.pos.z, l = Math.hypot(x, z) || 1; this.go((-z / l) * this.strafe, (x / l) * this.strafe, 15, dt, 20); }
        else if (D < 2 && Math.abs(p.pos.y - this.pos.y) < 1.5) { this.go(0, 0, 0, dt); if (this.cd <= 0) { this.wind('slash', 0.28); this.rig.swing = -0.6; } }
        else if (this.see && D > 5 && D < 15 && may()) this.wind('throw', 0.34);
        else { this.chase(dt, sp); if (this.see && D > 4) { const a = Math.sin(w.time * 4 + this.strafe) * 0.8, c = Math.cos(a), s = Math.sin(a), x = this.vel.x; this.vel.x = x * c - this.vel.z * s; this.vel.z = x * s + this.vel.z * c; } }
        break;
      case 'lobber':
        if (this.act === 'wind') { this.go(0, 0, 0, dt); this.glint(); if (this.t <= 0) { this.lob(2.3, this.w.level.n > 3 ? 2.2 : 1.8, 'goo'); this.act = ''; this.rig.swing = 1; this.cd = rng.range(2, 3.2); } }
        else if (!this.see) this.chase(dt, sp); else { this.circle(dt, sp, 7, 15); if (may()) this.wind('wind', 0.5); }
        break;
      case 'hopper':
        if (this.grounded) {
          this.go(0, 0, 0, dt, 12); this.hopT -= dt;
          if (this.hopT <= 0) { this.hopT = rng.range(0.22, 0.5); this.chase(1, sp * 1.35); this.vel.y = Math.max(this.vel.y, 6.2); this.grounded = false; this.rig.squash = -0.6; if (D < 14) w.ev.emit('sfx', 'hop'); }
        }
        this.bump(D);
        break;
      case 'leaper':
        if (this.act === 'crouch') { this.go(0, 0, 0, dt, 14); this.rig.squash = 1; this.glint(); if (this.t <= 0) { const x = p.pos.x + p.vel.x * 0.18 - this.pos.x, z = p.pos.z + p.vel.z * 0.18 - this.pos.z, l = Math.hypot(x, z) || 1; this.vel.set((x / l) * 16, 5.2 + Math.max(0, p.pos.y - this.pos.y) * 2, (z / l) * 16); this.grounded = false; this.act = 'leap'; this.t = 0.9; w.ev.emit('sfx', 'bark'); } }
        else if (this.act === 'leap') { this.bump(D); if (this.t <= 0 || this.grounded) { this.act = ''; this.cd = rng.range(1, 2); } }
        else if (this.act === 'bite') { this.go(0, 0, 0, dt); if (this.t <= 0) { this.strikeNear(2.1, this.dmg * 0.7); this.act = ''; this.cd = 0.8; } }
        else if (D < 1.7 && Math.abs(p.pos.y - this.pos.y) < 1.2) { this.go(0, 0, 0, dt); if (this.cd <= 0) this.wind('bite', 0.3); }
        else { this.chase(dt, sp); if (this.see && D > 3.5 && D < 9.5 && may()) this.wind('crouch', 0.42); }
        break;
      case 'flyer':
        if (this.act === 'wind') { this.go(0, 0, 0, dt, 4); this.glint(); if (this.t <= 0) { for (const o of n > 5 ? [-0.2, 0, 0.2] : [0]) this.fire(p.chest, 12 + n * 0.3, o, { r: 0.26 }); w.ev.emit('sfx', 'foeOrb'); this.act = ''; this.cd = rng.range(1.7, 2.8); } }
        else if (!this.see) this.chase(dt, sp); else { this.circle(dt, sp, 6, 11); if (may()) this.wind('wind', 0.5); }
        break;
      case 'bomber':
        if (this.act === 'fuse') { this.go(0, 0, 0, dt, 5); const f = 1 + (0.6 - this.t) * 0.6; this.rig.body.scale.setScalar(f); if (Math.sin(this.t * 40) > 0) this.flashT = 0.03; if (this.t <= 0) w.kill(this, { kind: 'boom' }); }
        else { this.chase(dt, sp); if (D < 2.3 && Math.abs(p.pos.y - this.pos.y) < 1.6) { this.wind('fuse', 0.6); w.ev.emit('sfx', 'fuse'); } }
        break;
      case 'tank':
        if (this.act === 'slam') { this.go(0, 0, 0, dt); this.glint(); this.rig.swing = -0.9; if (this.t <= 0) { this.rig.swing = 1.4; w.hazards.shock(this.pos.x, this.pos.z, 9, 11, this.dmg, def.color); if (D < 3) w.hurt(this.dmg * 0.6, this.pos); this.act = ''; this.cd = rng.range(1.8, 2.6); } }
        else if (this.act === 'rock') { this.go(0, 0, 0, dt); this.glint(); this.rig.swing = -0.9; if (this.t <= 0) { this.rig.swing = 1.2; this.lob(2.8, 0, 'rock', 0.95); this.act = ''; this.cd = rng.range(2.2, 3.2); } }
        else { this.chase(dt, sp); if (this.cd <= 0 && D < 4.6) this.wind('slam', 0.75); else if (this.see && D > 6.5 && may()) this.wind('rock', 0.7); }
        break;
    }
  }
  /** Little muzzle sparkle so every ranged attack is readable before it lands. */
  glint() { if (Math.random() < 0.35) { const m = this.muzzle(); this.w.fx.burst(m.x, m.y, m.z, 0xffffff, 1, 1.5, 0.1, 0.2); } }
  private bump(D: number) {
    const p = this.w.player;
    if (this.touch <= 0 && D < this.r + p.r + 0.3 && p.pos.y < this.pos.y + this.h && p.pos.y + p.h > this.pos.y) { this.touch = 0.9; this.w.hurt(this.dmg, this.pos); this.vel.x *= -0.4; this.vel.z *= -0.4; }
  }

  /** Bouncers block everything from the front until the shield breaks. Swords and booms wreck it. */
  blocks(o: HitOpts, amount: number): boolean {
    if (this.shield <= 0 || !o.dir || o.kind === 'dot' || this.frozen > 0) return false;
    if (Math.abs(angDiff(Math.atan2(-o.dir.x, -o.dir.z), this.yaw)) > 1.1) return false;
    this.shield -= amount * (o.kind === 'melee' ? 3 : o.kind === 'boom' ? 2.5 : o.kind === 'kunai' ? 1.5 : 0.8);
    if (this.shield <= 0) { if (this.rig.shield) this.rig.shield.visible = false; this.stun = 1.3; this.act = ''; this.w.ev.emit('sfx', 'shatter'); this.w.fx.burst(this.pos.x, this.pos.y + 1, this.pos.z, this.def.color, 24, 7, 0.17, 0.6); }
    return true;
  }
  private sync(dt: number) {
    const r = this.rig, p = this.w.player;
    r.root.position.copy(this.pos); r.root.rotation.y = this.yaw;
    r.setLook(this.flashT > 0 ? 'flash' : this.frozen > 0 ? 'ice' : 'normal');
    if (this.frozen > 0 || this.w.headless) return;
    r.animate(dt, Math.hypot(this.vel.x, this.vel.z), Math.atan2(p.pos.y + 1 - this.pos.y - this.h * 0.6, this.dist()) * 0.8, !this.grounded && !this.def.fly);
  }
  remove() { this.dropLaser(); this.w.group.remove(this.rig.root); for (const v of this.vfx) v.removeFromParent(); this.w.hazards.drop(this); }
}
