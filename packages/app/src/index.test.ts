import { describe, expect, it } from 'vitest';

import { APP_PACKAGE } from './index';

describe('app package', () => {
  it('exposes its placeholder identity', () => {
    expect(APP_PACKAGE).toBe('@rm/app');
  });
});
