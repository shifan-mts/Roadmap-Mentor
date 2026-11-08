import { describe, expect, it } from 'vitest';

import { parseEstimateMinutes } from './estimate';

describe('parseEstimateMinutes', () => {
  it.each([
    ['45m', 45],
    ['1h', 60],
    ['1h30m', 90],
    ['2h 15m', 135],
    ['0m', 0],
    [' 30M ', 30],
  ])('parses %s as %i minutes', (input, expected) => {
    expect(parseEstimateMinutes(input)).toBe(expected);
  });

  it.each(['', '45', '1.5h', '1h30', 'abc', '-5m'])('rejects %j', (input) => {
    expect(parseEstimateMinutes(input)).toBeNull();
  });
});
