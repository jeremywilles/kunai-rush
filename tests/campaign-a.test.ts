import { expect, test } from 'vitest';
import { campaign } from './campaign';

const seed = Number(process.env.SEED ?? 1);
test('a bot can finish levels 1 to 5', () => {
  const rows = campaign(1, 5, seed);
  expect(rows.filter((r) => r.includes('BAD')), rows.join('\n')).toEqual([]);
});
