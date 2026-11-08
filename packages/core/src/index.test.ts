import { describe, expect, it } from 'vitest';

import { CORE_PACKAGE } from './index';

describe('core package', () => {
  it('exposes its placeholder identity', () => {
    expect(CORE_PACKAGE).toBe('@rm/core');
  });
});
