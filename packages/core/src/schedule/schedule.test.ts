import { describe, expect, it } from 'vitest';

import {
  addDays,
  dayForDate,
  diffDays,
  formatISODate,
  isOverdue,
  parseISODate,
  scheduledDate,
  totalShiftForDay,
  type ScheduleShift,
} from './index';

const meta = { startDate: '2026-11-09', durationDays: 5 };
const noShifts: ScheduleShift[] = [];

describe('date math', () => {
  it('round-trips an ISO date', () => {
    expect(formatISODate(parseISODate('2026-11-09'))).toBe('2026-11-09');
  });

  it('adds and subtracts days', () => {
    expect(addDays('2026-11-09', 1)).toBe('2026-11-10');
    expect(addDays('2026-11-09', -1)).toBe('2026-11-08');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('crosses leap day', () => {
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDays('2024-02-29', 1)).toBe('2024-03-01');
    expect(addDays('2023-02-28', 1)).toBe('2023-03-01');
  });

  it('is stable across DST change weekends', () => {
    expect(addDays('2026-03-07', 1)).toBe('2026-03-08');
    expect(addDays('2026-03-08', 1)).toBe('2026-03-09');
    expect(addDays('2026-10-24', 1)).toBe('2026-10-25');
    expect(addDays('2026-10-25', 1)).toBe('2026-10-26');
    expect(addDays('2026-03-28', 1)).toBe('2026-03-29');
    expect(addDays('2026-10-24', 1)).toBe('2026-10-25');
  });

  it('computes the difference in calendar days', () => {
    expect(diffDays('2026-11-09', '2026-11-12')).toBe(3);
    expect(diffDays('2026-11-12', '2026-11-09')).toBe(-3);
    expect(diffDays('2024-02-28', '2024-03-01')).toBe(2);
    expect(diffDays('2026-03-07', '2026-03-10')).toBe(3);
  });
});

describe('shifts and scheduling', () => {
  it('schedules days consecutively without shifts', () => {
    expect(scheduledDate(meta, noShifts, 1)).toBe('2026-11-09');
    expect(scheduledDate(meta, noShifts, 5)).toBe('2026-11-13');
  });

  it('applies a shift from its day onward', () => {
    const shifts = [{ fromDay: 2, days: 3 }];

    expect(scheduledDate(meta, shifts, 1)).toBe('2026-11-09');
    expect(scheduledDate(meta, shifts, 2)).toBe('2026-11-13');
    expect(scheduledDate(meta, shifts, 3)).toBe('2026-11-14');
  });

  it('accumulates multiple shifts', () => {
    const shifts = [
      { fromDay: 2, days: 2 },
      { fromDay: 3, days: 1 },
    ];

    expect(totalShiftForDay(shifts, 1)).toBe(0);
    expect(totalShiftForDay(shifts, 2)).toBe(2);
    expect(totalShiftForDay(shifts, 3)).toBe(3);
    expect(scheduledDate(meta, shifts, 3)).toBe('2026-11-14');
  });

  it('supports negative shifts', () => {
    expect(scheduledDate(meta, [{ fromDay: 2, days: -1 }], 2)).toBe('2026-11-09');
  });

  it('finds the day for a date', () => {
    expect(dayForDate(meta, noShifts, '2026-11-09')).toBe(1);
    expect(dayForDate(meta, noShifts, '2026-11-13')).toBe(5);
    expect(dayForDate(meta, [{ fromDay: 2, days: 2 }], '2026-11-12')).toBe(2);
  });

  it('returns null before the start and after the end', () => {
    expect(dayForDate(meta, noShifts, '2026-11-08')).toBeNull();
    expect(dayForDate(meta, noShifts, '2026-11-14')).toBeNull();
  });

  it('handles a shifted schedule at the boundaries', () => {
    const shifts = [{ fromDay: 4, days: 2 }];

    expect(dayForDate(meta, shifts, '2026-11-15')).toBe(5);
    expect(dayForDate(meta, shifts, '2026-11-13')).toBeNull();
  });
});

describe('isOverdue', () => {
  it('is true only for pending tasks before today', () => {
    expect(isOverdue('2026-11-08', '2026-11-09', 'pending')).toBe(true);
    expect(isOverdue('2026-11-09', '2026-11-09', 'pending')).toBe(false);
    expect(isOverdue('2026-11-08', '2026-11-09', 'done')).toBe(false);
    expect(isOverdue('2026-11-08', '2026-11-09', 'skipped')).toBe(false);
  });
});
