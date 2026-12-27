import * as THREE from 'three';
import { v3 } from '../core/math';
import { ARMOR_MAX, itemColor, itemName, itemPrice, itemRarity, rollArmor, rollGear, rollGun, rollMelee, type GearItem, type Item, type Rarity, type SupplyId } from '../data/items';
import { Fx } from './fx';
import { itemModel } from './models';
import { MAX } from './player';
import type { Room } from './stage';
import type { World } from './world';

export interface Pickup { item: Item; pos: THREE.Vector3; vel: THREE.Vector3; r: number; h: number; grounded: boolean; mesh: THREE.Object3D; model: THREE.Object3D; price: number; t: number; gone: boolean; restock: boolean }
export interface Chest { pos: THREE.Vector3; mesh: THREE.Group; open: number; luck: number; min: Rarity; count: number }
export interface Portal { pos: THREE.Vector3; mesh: THREE.Object3D; to: string | null; label: string }
export type Prompt =
  | { kind: 'item'; p: Pickup; price: number; item: Item }
  | { kind: 'chest'; c: Chest }
  | { kind: 'portal'; o: Portal };

export class Pickups {
  list: Pickup[] = []; chests: Chest[] = []; portals: Portal[] = []; group = new THREE.Group();
  prompt: Prompt | null = null;
  constructor(private w: World) {}

  add(item: Item, pos: THREE.Vector3, vel = v3(), price = 0, restock = false): Pickup {
    const mesh = new THREE.Group(), model = itemModel(item); mesh.add(model); mesh.position.copy(pos);
    if (item.kind !== 'supply') mesh.add(Fx.pillar(itemColor(item), 1.6 + itemRarity(item) * 1.5, 0.1 + itemRarity(item) * 0.045), Fx.groundRing(itemColor(item), 0.7));
    this.group.add(mesh);
    const p: Pickup = { item, pos: pos.clone(), vel: vel.clone(), r: 0.25, h: 0.5, grounded: false, mesh, model, price, t: 0, gone: false, restock };
    this.list.push(p); return p;
  }
  supply(id: SupplyId, n: number, pos: THREE.Vector3, vel = v3()) { return this.add({ kind: 'supply', id, n }, pos, vel); }
  toss(item: Item, pos: THREE.Vector3) { const a = this.w.rng.range(0, 6.28); return this.add(item, pos.clone().setY(pos.y + 0.8), v3(Math.cos(a) * 3, 6.5, Math.sin(a) * 3)); }
  chest(x: number, z: number, luck: number, min: Rarity, count: number) { const mesh = this.w.stage.chest(); mesh.position.set(x, 0, z); this.group.add(mesh); mesh.add(Fx.pillar(0xffd23c, 6, 0.3)); this.chests.push({ pos: v3(x, 0, z), mesh, open: 0, luck, min, count }); }
  portal(x: number, z: number, to: string | null, label: string, color: number) { const mesh = this.w.stage.portal(color); mesh.position.set(x, 0, z); this.group.add(mesh); this.portals.push({ pos: v3(x, 0, z), mesh, to, label }); }

  stockShop(room: Room) {
    const { w } = this, n = w.level.n, stands = room.spec.props.filter((p) => p.type === 'pedestal'), rng = w.rng;
    const melee = rollMelee(rng, n, 0.15, 1), stock: Item[] = [
      rollGun(rng, n, 0.1, 0), rollGun(rng, n, 0.25, 1), rng.chance(0.6) ? melee : rollGun(rng, n, 0.3, 2), rollArmor(rng, 0.15, Math.min(3, Math.floor(n / 4)) as Rarity),
      { kind: 'supply', id: 'medkit', n: 1 }, { kind: 'supply', id: 'kunai', n: 8 }, { kind: 'supply', id: rng.chance(0.55) ? 'frag' : 'cryo', n: 2 },
    ];
    stands.forEach((s, i) => { const it = stock[i]; if (it) this.add(it, v3(s.x, s.h + 0.45, s.z), v3(), itemPrice(it, n), it.kind === 'supply'); });
  }

  update(dt: number) {
    const { w } = this, p = w.player, L = p.load;
    this.prompt = null; let best = 2.5;
    const facing = (o: THREE.Vector3) => { const d = Math.hypot(o.x - p.pos.x, o.z - p.pos.z); return Math.abs(o.y - p.pos.y) > 2.2 ? 99 : d; };
    for (const k of this.list) {
      k.t += dt; k.model.rotation.y += dt * 1.8;
      if (k.price) { k.mesh.position.set(k.pos.x, k.pos.y + Math.sin(w.time * 2 + k.pos.x) * 0.06, k.pos.z); const d = facing(k.pos); if (d < best) { best = d; this.prompt = { kind: 'item', p: k, price: k.price, item: k.item }; } continue; }
      const D = Math.hypot(k.pos.x - p.pos.x, k.pos.y - p.pos.y - 0.8, k.pos.z - p.pos.z);
      if (k.item.kind === 'supply') {
        const use = this.useful(k.item.id), pull = k.item.id === 'coin' ? 9 : 4.5;
        if (use && k.t > 0.45 && D < pull && !p.dead) { const s = (k.item.id === 'coin' ? 20 : 15); k.pos.x += ((p.pos.x - k.pos.x) / D) * s * dt; k.pos.y += ((p.pos.y + 0.8 - k.pos.y) / D) * s * dt; k.pos.z += ((p.pos.z - k.pos.z) / D) * s * dt; k.vel.set(0, 0, 0); if (D < 0.9) { this.collect(k.item.id, k.item.n); k.gone = true; } k.mesh.position.copy(k.pos); continue; }
      }
      // Loot slides clear of portals, chests and other loot, so one prompt never hides another.
      if (k.item.kind !== 'supply' && k.grounded) for (const o of [...this.portals, ...this.chests, ...this.list]) {
        if (o === k || ('price' in o && (o.price || o.item.kind === 'supply'))) continue;
        const dx = k.pos.x - o.pos.x, dz = k.pos.z - o.pos.z, d = Math.hypot(dx, dz), m = 'price' in o ? 1.3 : 2.3;
        if (d < m && Math.abs(k.pos.y - o.pos.y) < 1.5) { const a = d > 0.05 ? Math.atan2(dz, dx) : k.t; k.vel.x += Math.cos(a) * 14 * dt; k.vel.z += Math.sin(a) * 14 * dt; }
      }
      w.phys.move(k, dt, 20);
      if (k.grounded) { k.vel.x *= 0.85; k.vel.z *= 0.85; }
      k.mesh.position.set(k.pos.x, k.pos.y + (k.item.kind === 'supply' ? 0.32 : 0), k.pos.z); if (k.item.kind !== 'supply') k.model.position.y = 0.75 + Math.sin(w.time * 2.5) * 0.08;
      if (k.item.kind !== 'supply' && k.t > 0.5) {
        const d = facing(k.pos);
        // Walk over a gun with a free slot and it is yours.
        if (k.item.kind === 'gun' && d < 1.2) { const i = L.guns.indexOf(null); if (i >= 0) { this.equip(k.item, false); k.gone = true; continue; } }
        if (d < best) { best = d; this.prompt = { kind: 'item', p: k, price: 0, item: k.item }; }
      }
    }
    for (const c of this.chests) { if (c.open) { c.open = Math.min(1, c.open + dt * 4); c.mesh.getObjectByName('lid')!.rotation.x = -1.9 * c.open; } else { const d = facing(c.pos); if (d < best + 0.4) { best = d; this.prompt = { kind: 'chest', c }; } } }
    for (const o of this.portals) { o.mesh.rotation.y = Math.atan2(p.pos.x - o.pos.x, p.pos.z - o.pos.z); const d = facing(o.pos); if (d < best + 0.3) { best = d; this.prompt = { kind: 'portal', o }; } }
    this.list = this.list.filter((k) => { if (k.gone) this.group.remove(k.mesh); return !k.gone; });
  }
  useful(id: SupplyId) {
    const L = this.w.player.load;
    return id === 'coin' || (id === 'health' ? L.hp < MAX.hp : id === 'shard' ? L.armor < ARMOR_MAX[L.suit.rarity] : id === 'medkit' ? L.medkits < MAX.medkits : id === 'kunai' ? L.kunai < MAX.kunai : L[id] < MAX.nade);
  }
  collect(id: SupplyId, n: number) {
    const { w } = this, L = w.player.load;
    if (id === 'coin') { L.coins += n; w.stats.coins += n; w.ev.emit('sfx', 'coin'); return; }
    if (id === 'health') w.heal(25 * n);
    else if (id === 'shard') { L.armor = Math.min(w.player.armorMax, L.armor + 20 * n); w.ev.emit('sfx', 'armor'); }
    else { if (id === 'kunai') L.kunai = Math.min(MAX.kunai, L.kunai + n); else if (id === 'medkit') L.medkits = Math.min(MAX.medkits, L.medkits + n); else L[id] = Math.min(MAX.nade, L[id] + n); w.ev.emit('sfx', 'pick'); }
    w.ev.emit('got', id, n);
  }
  equip(it: GearItem, dropOld = true) {
    const { w } = this, p = w.player, L = p.load;
    let old: Item | null = null;
    if (it.kind === 'gun') { const f = L.guns.indexOf(null), i = f >= 0 ? f : L.cur; old = L.guns[i]; L.guns[i] = it; L.cur = i; p.reload = 0; p.swapT = 0.2; }
    else if (it.kind === 'melee') { old = L.melee; L.melee = it; }
    else { old = L.suit; L.suit = it; L.armor = ARMOR_MAX[it.rarity]; }
    if (old && dropOld) this.toss(old, p.pos);
    w.ev.emit('sfx', it.rarity >= 3 ? 'epic' : 'pick'); w.ev.emit('gear', it, itemName(it));
  }
  interact() {
    const q = this.prompt, { w } = this, L = w.player.load;
    if (!q) return false;
    if (q.kind === 'portal') { w.leave(q.o.to); return true; }
    if (q.kind === 'chest') {
      const c = q.c, n = w.level.n; c.open = 0.01; w.ev.emit('sfx', 'chest'); w.fx.confetti(c.pos.x, 1, c.pos.z, 50); w.stats.chests++;
      for (let i = 0; i < c.count; i++) this.toss(i === 0 ? rollGun(w.rng, n, c.luck, c.min) : rollGear(w.rng, n, c.luck, c.min), c.pos);
      for (let i = 0; i < 6; i++) this.supply('coin', Math.round(3 + n), c.pos.clone().setY(1), v3(w.rng.range(-4, 4), 7, w.rng.range(-4, 4)));
      this.supply('health', 1, c.pos.clone().setY(1), v3(2, 6, 2));
      return true;
    }
    const { p, item, price } = q;
    if (price > 0) {
      if (L.coins < price) { w.ev.emit('sfx', 'nope'); w.ev.emit('toast', `You need ${price - L.coins} more bolts`); return true; }
      if (item.kind === 'supply' && !this.useful(item.id)) { w.ev.emit('sfx', 'nope'); w.ev.emit('toast', 'You are already full'); return true; }
      L.coins -= price; w.ev.emit('sfx', 'buy');
      if (item.kind === 'supply') this.collect(item.id, item.n);
      if (p.restock) { p.price = Math.round((p.price * 1.4) / 5) * 5; return true; }
    }
    p.gone = true;
    if (item.kind !== 'supply') this.equip(item);
    return true;
  }
}
