import * as THREE from 'three';
import { damp } from '../core/math';
import { RARITIES } from '../data/items';
import { gunModel, heroModel, kunaiModel, meleeModel, box, part, toon, type Rig } from './models';
import type { World } from './world';

/** Draws the hero: a full body in 3rd person, arms and weapon in 1st person. Reads state, never changes it. */
export class HeroView {
  body: Rig = heroModel(); arms = new THREE.Group();
  private gunB: THREE.Object3D | null = null; private gunA: THREE.Object3D | null = null; private melB!: THREE.Object3D; private melA!: THREE.Object3D; private key = ''; private bob = 0; private left = new THREE.Group(); private flick = 0; private throws = 0; private swayX = 0; private swayY = 0; private yaw = 0; private pitch = 0; private hold = new THREE.Group(); private melHold = new THREE.Group();
  constructor(cam: THREE.Camera) {
    const sleeve = toon(0x3a34a0), glove = toon(0x1c1846);
    part(this.hold, box(0.11, 0.11, 0.5), sleeve, 0.03, -0.14, -0.3, 0.15, 0, 0, false); part(this.hold, box(0.12, 0.12, 0.14), glove, 0, -0.09, -0.02, 0, 0, 0, false);
    part(this.melHold, box(0.11, 0.11, 0.5), sleeve, 0, -0.05, 0.28, 0, 0, 0, false); part(this.melHold, box(0.12, 0.12, 0.14), glove, 0, 0, 0, 0, 0, 0, false);
    part(this.left, box(0.11, 0.11, 0.5), sleeve, 0, 0, 0.3, 0, 0, 0, false); part(this.left, box(0.12, 0.12, 0.14), glove, 0, 0, 0, 0, 0, 0, false); const k = kunaiModel(); k.rotation.y = Math.PI; k.position.z = -0.12; this.left.add(k);
    this.arms.add(this.hold, this.melHold, this.left); this.arms.traverse((o) => { o.castShadow = false; }); cam.add(this.arms);
    // Small and close looks identical to large and far, but never reaches into walls.
    this.arms.scale.setScalar(0.34);
  }
  private rebuild(w: World) {
    const g = w.player.gun, m = w.player.load.melee; this.gunA?.removeFromParent(); this.gunB?.removeFromParent(); this.melA?.removeFromParent(); this.melB?.removeFromParent();
    if (g) { const c = RARITIES[g.rarity].color; this.gunB = gunModel(g.id, c); this.gunB.scale.setScalar(1.2); this.body.hand!.add(this.gunB); this.gunA = gunModel(g.id, c); this.hold.add(this.gunA); }
    const c = RARITIES[m.rarity].color; this.melB = meleeModel(m.id, c); this.melB.rotation.x = Math.PI / 2; this.melB.scale.setScalar(1.15); this.body.hand!.add(this.melB); this.melA = meleeModel(m.id, c); this.melHold.add(this.melA); for (const o of [this.gunA, this.melA]) o?.traverse((q) => { q.castShadow = false; });
  }
  update(w: World, dt: number) {
    const p = w.player, g = p.gun, key = `${g?.id}${g?.rarity}${p.load.melee.id}${p.load.melee.rarity}`; if (key !== this.key) { this.key = key; this.rebuild(w); }
    if (this.body.root.parent !== w.group) w.group.add(this.body.root);
    const tp = p.blend > 0.35 && !p.dead, sw = p.swingT > 0, sp = Math.hypot(p.vel.x, p.vel.z), prog = sw ? 1 - p.swingT / p.swingMax : 0;
    const b = this.body; b.root.visible = tp && p.cam.pos.distanceTo(p.eye) > 1.15; b.root.position.copy(p.pos); b.root.rotation.y = p.yaw + Math.PI; b.aim = sw ? 0.2 : 1; b.swing = sw ? Math.sin(Math.min(1, prog * 1.5) * Math.PI) * 1.5 * (p.combo === 1 ? -0.6 : 1) : 0; b.animate(dt, sp, p.pitch, !p.grounded); if (sw && b.armR) { b.armR.rotation.x = -2.6 + prog * 2.4; b.armR.rotation.z = (p.combo === 1 ? 1 : -1) * (1 - prog * 2) * 0.9; } b.body.rotation.x += p.dashT > 0 ? 0.5 : 0; b.body.rotation.y = sw ? (0.5 - prog) * (p.combo === 1 ? -1.2 : 1.2) : 0;
    if (this.gunB) this.gunB.visible = !sw; this.melB.visible = sw;
    // First person arms
    this.arms.visible = p.blend < 0.35 && !p.dead; this.bob += sp * dt * 1.15; const k = p.grounded ? Math.min(1, sp / 8) : 0, a = p.aimK;
    this.swayX = damp(this.swayX, THREE.MathUtils.clamp((p.yaw - this.yaw) * 0.9, -0.09, 0.09), 14, dt); this.swayY = damp(this.swayY, THREE.MathUtils.clamp((p.pitch - this.pitch) * 0.9, -0.09, 0.09), 14, dt); this.yaw = p.yaw; this.pitch = p.pitch;
    const re = p.reload > 0 ? Math.sin((1 - p.reload / p.reloadMax) * Math.PI) : 0, sn = p.swapT > 0 ? p.swapT / 0.22 : 0;
    this.hold.visible = !sw && !!g; this.hold.position.set(0.3 - a * 0.16 + this.swayX + Math.sin(this.bob) * 0.014 * k, -0.27 + a * 0.05 - this.swayY + Math.abs(Math.cos(this.bob)) * 0.016 * k - re * 0.2 - sn * 0.3 - p.vel.y * 0.0035, -0.58 + p.kick * 0.1); this.hold.rotation.set(p.kick * -0.16 - re * 0.7, Math.PI + this.swayX * 1.4, re * 0.5, 'YXZ');
    this.melHold.visible = sw; if (sw) { const s = p.combo === 1 ? -1 : 1, e = 1 - (1 - prog) ** 2.4; this.melHold.position.set(s * (0.55 - e * 1.1), p.combo === 2 ? 0.35 - e * 0.75 : 0.02 - e * 0.22, -0.72 - Math.sin(e * Math.PI) * 0.22); this.melHold.rotation.set(p.combo === 2 ? 0.5 - e * 2.4 : -0.75, 0, p.combo === 2 ? 0 : s * (-0.6 + e * 2.4)); }
    if (p.throws !== this.throws) { this.throws = p.throws; this.flick = 1; } this.flick = Math.max(0, this.flick - dt * 5); this.left.visible = this.flick > 0; const f = Math.sin(this.flick * Math.PI); this.left.position.set(-0.3 + f * 0.12, -0.3 + f * 0.14, -0.5 - f * 0.28); this.left.rotation.set(0.3, -0.25, 0);
  }
}
