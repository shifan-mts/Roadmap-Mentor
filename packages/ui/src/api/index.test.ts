import { describe, expect, it } from 'vitest';

import { api, usingMockApi } from './index';

describe('api bridge', () => {
  it('uses the demo API when window.api is absent', async () => {
    expect(window.api).toBeUndefined();
    expect(usingMockApi).toBe(true);

    const settings = await api.settings.get();
    expect(settings.ok).toBe(true);
  });
});
