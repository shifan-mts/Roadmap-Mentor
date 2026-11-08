import { describe, expect, it } from 'vitest';

import { RESEARCH_PACKAGE } from './index';

describe('research package', () => {
  it('exposes its placeholder identity', () => {
    expect(RESEARCH_PACKAGE).toBe('@rm/research');
  });
});
