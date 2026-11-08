import { describe, expect, it } from 'vitest';
import { nextFireTime } from './scheduler';

describe('scheduler', () => {
  it('morning future', () => {
    const now = new Date('2026-11-08T07:00:00').getTime();
    const t = nextFireTime(
      { enabled: true, time: '09:00', eveningCheck: false, eveningTime: '20:00' },
      now,
      new Set(),
    );
    expect(new Date(t!).getHours()).toBe(9);
  });
  it('disabled returns null', () => {
    const now = new Date('2026-11-08T07:00:00').getTime();
    expect(
      nextFireTime(
        { enabled: false, time: '09:00', eveningCheck: false, eveningTime: '20:00' },
        now,
        new Set(),
      ),
    ).toBeNull();
  });
});
