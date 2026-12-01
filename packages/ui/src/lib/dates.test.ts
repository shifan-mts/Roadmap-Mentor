import { describe, expect, it } from 'vitest';

import { dayForDate, nextDayForDate, scheduledDate } from './dates';

const meta = { startDate: '2026-11-11', durationDays: 30 };

describe('shifted schedule helpers', () => {
  it('maps a shifted day onto today', () => {
    const shifts = [{ fromDay: 18, days: 2 }];
    expect(scheduledDate(meta, shifts, 17)).toBe('2026-11-27');
    expect(scheduledDate(meta, shifts, 18)).toBe('2026-11-30');
    expect(dayForDate(meta, shifts, '2026-11-30')).toBe(18);
  });

  it('reports no scheduled day and finds the next one', () => {
    const shifts = [{ fromDay: 20, days: 12 }];
    expect(dayForDate(meta, shifts, '2026-11-30')).toBeNull();
    expect(nextDayForDate(meta, shifts, '2026-11-30')).toBe(20);
    expect(scheduledDate(meta, shifts, 20)).toBe('2026-12-12');
  });

  it('adds multiple shifts cumulatively', () => {
    const shifts = [
      { fromDay: 10, days: 2 },
      { fromDay: 15, days: -1 },
    ];
    expect(scheduledDate(meta, shifts, 16)).toBe('2026-11-27');
    expect(dayForDate(meta, shifts, '2026-11-27')).toBe(16);
  });
});
