import { expect, test } from 'vitest';
import { Rng } from '../src/core/rng';
import { itemPower, makeGun, rollRarity } from '../src/data/items';
import { noActions } from '../src/game/actions';
import { World } from '../src/game/world';
import { v3 } from '../src/core/math';

const world = () => { const w = new World({ headless: true }); w.load('l1', 5); return w; };
const run = (w: World, s: number, a = noActions()) => { for (let i = 0; i < s * 60; i++) w.update(1 / 60, a); };

test('rarer guns are less common and stronger', () => {
  const rng = new Rng(3), n = [0, 0, 0, 0, 0];
  for (let i = 0; i < 20000; i++) n[rollRarity(rng)]++;
  for (let i = 1; i < 5; i++) expect(n[i]).toBeLessThan(n[i - 1]);
  expect(n[4]).toBeGreaterThan(0);
  expect(itemPower(makeGun(rng, 'volt', 4, 3))).toBeGreaterThan(itemPower(makeGun(rng, 'volt', 0, 3)) * 1.7);
});
test('armor soaks damage before health, and dashing avoids it', () => {
  const w = world(), L = w.player.load; run(w, 0.1);
  L.armor = 10; w.hurt(25, null); expect(L.armor).toBe(0); expect(L.hp).toBe(85);
  run(w, 0.3); w.update(1 / 60, { ...noActions(), dash: true }); w.hurt(25, null); expect(L.hp).toBe(85);
});
test('kunai fly out and can be picked back up', () => {
  const w = world(), L = w.player.load, n = L.kunai;
  w.update(1 / 60, { ...noActions(), kunai: true }); expect(L.kunai).toBe(n - 1);
  run(w, 2); expect(w.pickups.list.some((p) => p.item.kind === 'supply' && p.item.id === 'kunai' && !p.price) || L.kunai === n).toBe(true);
});
test('shop refuses when broke, then sells and takes the bolts', () => {
  const w = world(), it = w.pickups.list.find((p) => p.price && p.item.kind === 'supply' && p.item.id === 'kunai')!, L = w.player.load;
  w.player.pos.set(it.pos.x, 0, it.pos.z + (it.pos.z > w.stage.roomAt(it.pos.x, it.pos.z)!.spec.z ? -1.4 : 1.4)); run(w, 0.05);
  L.coins = 0; L.kunai = 2; w.pickups.interact(); expect(L.kunai).toBe(2);
  L.coins = 500; const price = it.price; w.pickups.interact(); expect(L.kunai).toBe(10); expect(L.coins).toBe(500 - price);
});
test('loot never hides a portal prompt', () => {
  const w = world(), p = w.player.pos; w.pickups.portal(p.x, p.z + 4, null, 'x', 0xffffff);
  for (let i = 0; i < 3; i++) w.pickups.add(makeGun(w.rng, 'volt', 1, 1), v3(p.x, 0.5, p.z + 4)); w.player.load.guns = [0, 1, 2].map(() => makeGun(w.rng, 'zip', 0, 1));
  run(w, 3); for (const k of w.pickups.list) if (k.item.kind === 'gun' && !k.price) expect(Math.hypot(k.pos.x - p.x, k.pos.z - p.z - 4)).toBeGreaterThan(1.9);
});
test('switching view changes the camera, not where the hero is', () => {
  const w = world(), a = w.player.pos.clone(); run(w, 0.5); expect(w.player.cam.pos.distanceTo(w.player.eye)).toBeGreaterThan(1.5);
  w.update(1 / 60, { ...noActions(), view: true }); run(w, 1); expect(w.player.cam.pos.distanceTo(w.player.eye)).toBeLessThan(0.05); expect(w.player.pos.distanceTo(a)).toBeLessThan(0.01);
});
