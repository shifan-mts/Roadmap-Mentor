import { describe, expect, it } from 'vitest';

import { UI_PACKAGE } from './index';

describe('ui package', () => {
  it('exposes its placeholder identity', () => {
    expect(UI_PACKAGE).toBe('@rm/ui');
  });
});
