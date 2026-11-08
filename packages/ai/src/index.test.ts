import { describe, expect, it } from 'vitest';

import { AI_PACKAGE } from './index';

describe('ai package', () => {
  it('exposes its placeholder identity', () => {
    expect(AI_PACKAGE).toBe('@rm/ai');
  });
});
