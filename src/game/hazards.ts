import * as THREE from 'three';
import { v3 } from '../core/math';
import type { Enemy } from './enemy';
import { Fx } from './fx';
import { glowMat } from './models';
import type { World } from './world';

interface Hz { life: number; mesh: THREE.Object3D; tick: (dt: number) => void; owner?: Enemy }
const cube = new THREE.BoxGeometry(1, 1, 1); cube.userData.shared = true;

/** Dangerous ground: shockwaves to jump, circles to leave, goo to avoid, beams to hop over. */
export class Hazards {
  list: Hz[] = []; group = new THREE.Group();
  constructor(private w: World) {}
  private push(h: Hz) { this.group.add(h.mesh); this.list.push(h); return h; }

  /** Expanding ring that hits anyone standing on the ground as it passes. */
  shock(x: number, z: number, max: number, speed: number, dmg: number, color: number) {
    const mesh = new THREE.Group(); mesh.position.set(x, 0, z);
    const a = Fx.groundRing(color, 1), b = Fx.groundRing(0xffffff, 1); b.position.y = 0.3; a.position.y = 0.12; mesh.add(a, b);
    let r = 0.6, hit = false;
    const h = this.push({ life: 99, mesh, tick: (dt) => {
      r += speed * dt; a.scale.set(r, 1, r); b.scale.set(r * 0.985, 1, r * 0.985);
      const p = this.w.player, d = Math.hypot(p.pos.x - x, p.pos.z - z);
      if (!hit && Math.abs(d - r) < 0.5 + speed * dt && p.pos.y < 0.55) { hit = true; this.w.hurt(dmg, v3(x, 0, z)); }
      if (r > max) h.life = 0;
    } });
    this.w.ev.emit('sfx', 'slam'); this.w.ev.emit('shake', 0.5);
  }
  /** Warning circle that fills up, then calls back. */
  mark(x: number, z: number, r: number, time: number, color: number, done?: () => void) {
    const mesh = new THREE.Group(); mesh.position.set(x, 0, z);
    const f = Fx.groundDisc(color, 0.1, 0.4); mesh.add(Fx.groundRing(color, r), f);
    let t = 0;
    const h = this.push({ life: 99, mesh, tick: (dt) => { t += dt; f.scale.setScalar(Math.max(0.05, r * Math.min(1, t / time))); if (t >= time) { h.life = 0; done?.(); } } });
  }
  puddle(x: number, z: number, r: number, color: number, life: number, dps: number) {
    const mesh = new THREE.Group(); mesh.position.set(x, 0, z); mesh.add(Fx.groundDisc(color, r, 0.55), Fx.groundRing(color, r));
    const h = this.push({ life, mesh, tick: (dt) => {
      const p = this.w.player; mesh.scale.setScalar(Math.min(1, h.life * 2));
      if (p.pos.y < 0.4 && Math.hypot(p.pos.x - x, p.pos.z - z) < r) this.w.hurt(dps * dt, null, true);
    } });
  }
  /** Rotating beams at shin height. Jump them, dash through, or hide behind cover. */
  beams(owner: Enemy, arms: number, life: number, spin: number, dmg: number, color: number, warn = 0.9) {
    const mesh = new THREE.Group(), bars: THREE.Mesh[] = [];
    for (let i = 0; i < arms; i++) { const m = new THREE.Mesh(cube, glowMat(color, 0.8, 0.35, true)); bars.push(m); mesh.add(m); }
    let t = 0, hot = false, cd = 0;
    const p = this.w.player;
    let ang = Math.atan2(p.pos.x - owner.pos.x, p.pos.z - owner.pos.z) - Math.sign(spin) * 0.9;
    const o = v3(), d = v3();
    this.push({ life: warn + life, mesh, owner, tick: (dt) => {
      t += dt; cd -= dt;
      if (t > warn) { if (!hot) { hot = true; for (const b of bars) b.material = glowMat(color, 2, 0.95, true); this.w.ev.emit('sfx', 'beam'); } ang += spin * dt; }
      o.set(owner.pos.x, 0.75, owner.pos.z);
      for (let i = 0; i < arms; i++) {
        const a = ang + (i / arms) * Math.PI * 2; d.set(Math.sin(a), 0, Math.cos(a));
        const hit = this.w.phys.ray(o, d, 60, false), len = hit ? hit.t : 60, w = hot ? 0.3 : 0.06;
        const b = bars[i]; b.position.copy(o).addScaledVector(d, len / 2); b.rotation.y = a; b.scale.set(w, w, len);
        if (!hot) continue;
        if (Math.random() < 0.4) this.w.fx.burst(o.x + d.x * len, 0.75, o.z + d.z * len, color, 2, 4, 0.1, 0.3);
        const px = p.pos.x - o.x, pz = p.pos.z - o.z, al = px * d.x + pz * d.z;
        if (cd <= 0 && al > 0.5 && al < len + 0.3 && Math.abs(px * d.z - pz * d.x) < p.r + 0.15 && p.pos.y < 0.85 && p.iframes <= 0) { cd = 0.5; this.w.hurt(dmg, o); }
      }
    } });
  }
  drop(owner: Enemy) { for (const h of this.list) if (h.owner === owner) h.life = 0; }
  clear() { for (const h of this.list) h.life = 0; }
  update(dt: number) {
    for (const h of this.list) { h.life -= dt; if (h.life > 0) h.tick(dt); }
    this.list = this.list.filter((h) => { if (h.life <= 0) this.group.remove(h.mesh); return h.life > 0; });
  }
}
