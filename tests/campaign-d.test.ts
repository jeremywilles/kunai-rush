import { expect, test } from 'vitest';
import { campaign } from './campaign';

const seed = Number(process.env.SEED ?? 1);
test('a bot can finish levels 11 to 12', () => {
  const rows = campaign(11, 12, seed);
  expect(rows.filter((r) => r.includes('BAD')), rows.join('\n')).toEqual([]);
});
