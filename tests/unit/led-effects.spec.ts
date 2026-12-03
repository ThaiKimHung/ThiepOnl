import { test, expect } from '@playwright/test';
import { createSeededRandom } from '../../src/led/reference/effects/random';

test('seeded random sequences replay exactly and vary by seed', () => {
  const a = createSeededRandom(42), b = createSeededRandom(42), c = createSeededRandom(43);
  const first = Array.from({length: 20}, () => a());
  expect(Array.from({length: 20}, () => b())).toEqual(first);
  expect(Array.from({length: 20}, () => c())).not.toEqual(first);
  expect(first.every(x => x >= 0 && x < 1)).toBe(true);
});
