import { appendFileSync } from 'node:fs';
import { Rng } from '../src/core/rng';
import { LEVELS } from '../src/data/levels';
import { rollGun, rollMelee, type Rarity } from '../src/data/items';
import { freshLoadout, type Loadout } from '../src/game/player';
import { playLevel, type RunResult } from './bot';

/** Gear a typical player would carry into level n, so any level can be tested on its own. */
export function gearFor(n: number, seed = n): Loadout {
  const L = freshLoadout(), rng = new Rng(seed * 77 + 5), lv = Math.max(1, n - 1), min = Math.min(2, Math.floor(n / 4)) as Rarity;
  if (n > 1) { L.guns = [rollGun(rng, lv, 0.2, min), rollGun(rng, lv, 0.2, min), rollGun(rng, lv, 0.2, min)]; L.melee = rollMelee(rng, lv, 0.2, min); L.suit = { kind: 'armor', rarity: Math.min(4, 1 + Math.floor(n / 4)) as Rarity }; L.armor = 60; L.medkits = 2; L.coins = 40 * n; }
  return L;
}
export function row(r: RunResult) {
  const g = r.load.guns.map((x) => (x ? `${x.id}${x.rarity}L${x.level}` : '-')).join(' ');
  return `${r.id.padEnd(4)} ${r.ok ? 'ok ' : 'BAD'} ${r.secs.toFixed(0).padStart(4)}s hurt ${r.hurt.toFixed(0).padStart(4)} boss ${r.bossSecs.toFixed(0).padStart(3)}s/${r.bossHurt.toFixed(0)} kills ${r.kills} +${r.coins} bank ${r.load.coins} | ${g} ${r.load.melee.id}${r.load.melee.rarity} suit${r.load.suit.rarity}${r.ok ? '' : '\n   ' + r.bad + r.where}`;
}
/** Set REPORT=path to also log a balance table while testing. */
export const report = (s: string) => { if (process.env.REPORT) appendFileSync(process.env.REPORT, s + '\n'); };
/** Plays levels back to back, carrying gear forward. */
export function campaign(from: number, to: number, seed: number): string[] {
  let load = gearFor(from, seed); const rows: string[] = [];
  for (const l of LEVELS.slice(from - 1, to)) { const r = playLevel(l.id, seed * 1000 + l.n, load); rows.push(row(r)); report(`s${seed} ${row(r)}`); load = r.load; load.hp = 100; if (!r.ok) break; }
  return rows;
}
