import * as THREE from 'three';
import { segCapsule, v3 } from '../core/math';
import type { Perk } from '../data/items';
import type { Enemy } from './enemy';
import { ball, cone, cyl, glowMat, kunaiModel, part, toon, torus } from './models';
import type { World } from './world';

export type ShotKind = 'orb' | 'rocket' | 'kunai' | 'frag' | 'cryo' | 'goo' | 'rock' | 'blade';
export interface ShotSpec {
  pos: THREE.Vector3; vel: THREE.Vector3; dmg: number; from: 'player' | 'enemy'; kind: ShotKind; r: number;
  grav?: number; life?: number; bounce?: number; blast?: number; color?: number; perk?: Perk | null; home?: Enemy; puddle?: number;
}
export interface Shot extends ShotSpec { life: number; mesh: THREE.Object3D; dead: boolean; hit: Set<Enemy> }

function model(s: ShotSpec): THREE.Object3D {
  const g = new THREE.Group(), c = s.color ?? 0xff4f6d;
  if (s.kind === 'kunai') return kunaiModel();
  if (s.kind === 'blade') { part(g, cone(0.1, 0.5, 4), toon(c, 1.4), 0, 0, 0.1, Math.PI / 2); return g; }
  if (s.kind === 'rocket') { part(g, cyl(0.12, 0.12, 0.5), toon(0xf4f0ff), 0, 0, 0, Math.PI / 2); part(g, cone(0.13, 0.24), toon(0xff4fa0, 1), 0, 0, 0.36, Math.PI / 2); return g; }
  if (s.kind === 'frag' || s.kind === 'cryo') { part(g, ball(0.2), toon(s.kind === 'frag' ? 0xff8a3c : 0x7de8ff, 0.8)); part(g, torus(0.2, 0.03), toon(0x2c2850)); return g; }
  if (s.kind === 'rock') { part(g, ball(s.r, 7), toon(0x6a6498)); part(g, torus(s.r, 0.07), toon(c, 1.2)); return g; }
  // Bright core inside a coloured shell, readable against any theme.
  part(g, ball(s.r * 0.6, 10), glowMat(0xffffff, 1.5), 0, 0, 0, 0, 0, 0, false);
  part(g, ball(s.r * 1.25, 12), glowMat(c, 1.4, 0.55, true), 0, 0, 0, 0, 0, 0, false).castShadow = false;
  return g;
}

export class Shots {
  list: Shot[] = []; group = new THREE.Group();
  constructor(private w: World) {}
  add(s: ShotSpec) {
    const o: Shot = { ...s, pos: s.pos.clone(), vel: s.vel.clone(), life: s.life ?? 4, mesh: model(s), dead: false, hit: new Set() };
    o.mesh.position.copy(o.pos); o.mesh.lookAt(o.pos.clone().add(o.vel)); this.group.add(o.mesh); this.list.push(o);
    return o;
  }
  clearEnemy() { for (const s of this.list) if (s.from === 'enemy') { s.dead = true; this.w.fx.burst(s.pos.x, s.pos.y, s.pos.z, 0xffffff, 3, 2, 0.08, 0.3); } }

  update(dt: number) {
    const { w } = this, p = w.player;
    for (const s of this.list) {
      if (s.dead) continue;
      s.life -= dt;
      if (s.life <= 0) { this.end(s, null); continue; }
      if (s.home && s.home.hittable) {
        const sp = s.vel.length(), to = s.home.center().sub(s.pos).normalize();
        if (to.dot(s.vel) / sp > 0.8) s.vel.divideScalar(sp).lerp(to, 1 - Math.exp(-dt * 9)).normalize().multiplyScalar(sp);
      }
      s.vel.y -= (s.grav ?? 0) * dt;
      let left = s.vel.length() * dt;
      const dir = s.vel.clone().normalize();
      const hit = w.phys.ray(s.pos, dir, left + s.r * 0.5);
      const reach = hit ? hit.t : left;
      if (s.from === 'player') {
        let best: Enemy | null = null, bt = reach, head = false;
        for (const e of w.enemies) {
          if (!e.hittable || s.hit.has(e)) continue;
          const c = segCapsule(s.pos, dir, reach, e, s.r + (s.kind === 'kunai' ? 0.12 : 0));
          if (c && c.t <= bt) { bt = c.t; best = e; head = c.y > e.pos.y + e.h * e.def.head; }
        }
        if (best) { s.pos.addScaledVector(dir, bt); this.struck(s, best, dir, head); if (s.dead) continue; }
      } else {
        if (p.parry > 0 && s.kind !== 'rock' && s.pos.distanceTo(p.eye) < 3 && s.pos.clone().sub(p.eye).normalize().dot(p.look()) > 0.2) {
          // Swinging at a shot bats it back.
          s.from = 'player'; s.vel.copy(p.aimPoint(w).sub(s.pos).normalize().multiplyScalar(Math.max(26, s.vel.length() * 1.6))); s.dmg *= 4; s.grav = 0; s.life = 2; s.blast = 0;
          w.ev.emit('sfx', 'parry'); w.ev.emit('parry'); w.fx.burst(s.pos.x, s.pos.y, s.pos.z, 0x9dffea, 10, 6, 0.1, 0.3); continue;
        }
        const c = segCapsule(s.pos, dir, reach, p, s.r);
        if (c && p.iframes <= 0) { if (!s.blast) w.hurt(s.dmg, s.pos); this.end(s, null); continue; }
      }
      if (hit) {
        const prop = hit.box?.prop;
        s.pos.addScaledVector(dir, Math.max(0, hit.t - s.r * 0.5));
        if (prop && s.from === 'player' && !s.blast) w.hitProp(prop, s.dmg);
        if ((s.bounce ?? 0) > 0 && !(s.kind === 'orb' && prop)) {
          s.bounce!--;
          const n = hit.n, k = s.vel.dot(n);
          s.vel.addScaledVector(n, -2 * k);
          if (s.kind !== 'orb') { s.vel.multiplyScalar(0.55); if (s.bounce! <= 0) s.vel.set(0, 0, 0); }
          left = 0;
        } else { this.end(s, hit.n); continue; }
      } else s.pos.addScaledVector(dir, left);
      s.mesh.position.copy(s.pos);
      if (s.vel.lengthSq() > 1) { if (s.kind === 'kunai' || s.kind === 'rocket' || s.kind === 'blade') s.mesh.lookAt(s.pos.clone().add(s.vel)); else s.mesh.rotation.x += dt * 9; }
      if (s.kind === 'rocket') w.fx.burst(s.pos.x, s.pos.y, s.pos.z, [0xff4fa0, 0xffd23c, 0x2ef2ff][(Math.random() * 3) | 0], 1, 1, 0.12, 0.4);
    }
    this.list = this.list.filter((s) => { if (s.dead) this.group.remove(s.mesh); return !s.dead; });
  }
  private struck(s: Shot, e: Enemy, dir: THREE.Vector3, head: boolean) {
    const { w } = this;
    s.hit.add(e);
    if (s.blast) { this.end(s, null); return; }
    const kunai = s.kind === 'kunai';
    w.hitEnemy(e, s.dmg * (head ? 2 : 1), { crit: head, kind: kunai ? 'kunai' : 'bullet', dir, perk: s.perk ?? null, knock: kunai ? 3 : 1, procs: 1 });
    w.fx.burst(s.pos.x, s.pos.y, s.pos.z, e.def.color, 6, 5, 0.1, 0.35);
    this.end(s, null);
  }
  private end(s: Shot, n: THREE.Vector3 | null) {
    if (s.dead) return;
    s.dead = true;
    const { w } = this, p = s.pos;
    if (s.kind === 'kunai') {
      // Kunai always drop where they land so they can be reused.
      w.pickups.supply('kunai', 1, p.clone().addScaledVector(n ?? v3(), 0.3), v3(w.rng.range(-1, 1), 3, w.rng.range(-1, 1)));
      w.fx.burst(p.x, p.y, p.z, 0x9dffea, 4, 3, 0.07, 0.25); if (n) w.ev.emit('sfx', 'clink');
    } else if (s.blast) {
      w.explode(p, s.blast, s.dmg, s.from, s.color ?? (s.kind === 'cryo' ? 0x7de8ff : 0xff8a3c), s.perk ?? (s.kind === 'cryo' ? 'ice' : null), s.kind === 'rocket');
      if (s.kind === 'cryo') for (const e of w.enemies) if (e.pos.distanceTo(p) < s.blast + e.r) e.freeze(w, 2.6);
      if (s.puddle) w.hazards.puddle(p.x, p.z, s.puddle, s.color ?? 0xb6ff3d, 3.2, s.dmg * 0.8);
    } else w.fx.burst(p.x, p.y, p.z, s.color ?? 0xffffff, 4, 3, 0.08, 0.25);
  }
}
