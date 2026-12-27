import { test } from 'vitest';
import { LEVELS } from '../src/data/levels';
import type { Loadout } from '../src/game/player';
import { playLevel } from './bot';
import { report, row } from './campaign';

/** Not a pass/fail test. A mortal bot retries each level up to 4 times: REPORT=out.txt SEED=1 npx vitest run --config tests/balance.config.ts */
test('balance table', () => {
  let load: Loadout | undefined; const seed = Number(process.env.SEED ?? 1);
  for (const l of LEVELS) {
    let deaths = 0, r;
    for (;;) { r = playLevel(l.id, seed * 1000 + l.n + deaths * 50, load && structuredClone(load), { god: deaths >= 4 }); if (r.ok || deaths >= 4) break; deaths++; }
    report(`s${seed} ${row(r)} deaths ${deaths}`); load = r.load; load.hp = Math.max(60, load.hp);
  }
});
