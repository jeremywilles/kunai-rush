import { expect, test } from 'vitest';
import { campaign } from './campaign';

const seed = Number(process.env.SEED ?? 1);
test('a bot can finish levels 6 to 8', () => {
  const rows = campaign(6, 8, seed);
  expect(rows.filter((r) => r.includes('BAD')), rows.join('\n')).toEqual([]);
});
