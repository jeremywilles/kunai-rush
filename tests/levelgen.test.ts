import { expect, test } from 'vitest';
import { HIDDEN, LEVELS } from '../src/data/levels';
import { generateLevel, roomIsOpen } from '../src/game/levelgen';

const all = [...LEVELS, ...Object.values(HIDDEN)];
test.each(all)('$id always builds a connected, walkable layout', (def) => {
  for (let seed = 1; seed <= 120; seed++) {
    const s = generateLevel(def, seed);
    const seen = new Set([0]), q = [0];
    while (q.length) for (const d of s.rooms[q.pop()!].doors) if (!seen.has(d.to)) { seen.add(d.to); q.push(d.to); }
    expect(seen.size).toBe(s.rooms.length);
    expect(s.rooms.filter((r) => r.last)).toHaveLength(1);
    expect(s.rooms.filter((r) => r.kind === 'shop')).toHaveLength(1);
    expect(s.rooms.filter((r) => r.kind === 'boss')).toHaveLength(def.boss ? 1 : 0);
    expect(s.rooms.filter((r) => r.kind === 'secret')).toHaveLength(def.secret ? 1 : 0);
    for (const r of s.rooms) expect(roomIsOpen(r), `${def.id} seed ${seed} room ${r.id} ${r.kind}`).toBe(true);
    for (const a of s.rooms) for (const b of s.rooms) if (a.id < b.id) expect(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.z - b.z) >= (a.d + b.d) / 2).toBe(true);
  }
});
test('the same seed gives the same level, different seeds do not', () => {
  const j = (n: number) => JSON.stringify(generateLevel(LEVELS[4], n));
  expect(j(7)).toBe(j(7)); expect(j(7)).not.toBe(j(8));
});
test('bosses are on 3, 7 and 12, and each hidden level is reachable from exactly one level', () => {
  expect(LEVELS.filter((l) => l.boss).map((l) => l.n)).toEqual([3, 7, 12]); expect(LEVELS).toHaveLength(12);
  for (const h of Object.values(HIDDEN)) { expect(h.boss).toBeTruthy(); expect(LEVELS.filter((l) => l.secret === h.id)).toHaveLength(1); }
});
