import { expect, test } from 'vitest';
import { campaign } from './campaign';

const seed = Number(process.env.SEED ?? 1);
test('a bot can finish levels 9 to 10', () => {
  const rows = campaign(9, 10, seed);
  expect(rows.filter((r) => r.includes('BAD')), rows.join('\n')).toEqual([]);
});
