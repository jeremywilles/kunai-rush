import { expect, test } from 'vitest';
import { LEVELS, HIDDEN } from '../src/data/levels';
import { gearFor, report, row } from './campaign';
import { playLevel } from './bot';

const seed = Number(process.env.SEED ?? 1);
test.each(['h1', 'h2'])('hidden level %s can be found through its cracked wall and beaten', (id) => {
  const n = HIDDEN[id].n, host = LEVELS[n - 1];
  const a = playLevel(host.id, seed * 1000 + n, gearFor(n, seed), { secrets: true }); report('s' + seed + ' ' + row(a));
  expect(a.exit, row(a)).toBe(id);
  const b = playLevel(id, seed * 1000 + n, a.load); report('s' + seed + ' ' + row(b));
  expect(b.ok, row(b)).toBe(true); expect(b.exit).toBe(null);
});
