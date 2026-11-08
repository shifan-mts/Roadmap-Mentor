import type { ISODate, RoadmapMeta, TaskStatus } from '@rm/contracts';

export interface ScheduleShift {
  fromDay: number;
  days: number;
}

const MS_PER_DAY = 86_400_000;

export function parseISODate(value: ISODate): Date {
  const [year, month, day] = value.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day));
}

export function formatISODate(date: Date): ISODate {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDays(date: ISODate, days: number): ISODate {
  const parsed = parseISODate(date);
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return formatISODate(parsed);
}

export function diffDays(from: ISODate, to: ISODate): number {
  return Math.round((parseISODate(to).getTime() - parseISODate(from).getTime()) / MS_PER_DAY);
}

export function totalShiftForDay(shifts: readonly ScheduleShift[], day: number): number {
  return shifts
    .filter((shift) => shift.fromDay <= day)
    .reduce((total, shift) => total + shift.days, 0);
}

export function scheduledDate(
  meta: Pick<RoadmapMeta, 'startDate'>,
  shifts: readonly ScheduleShift[],
  day: number,
): ISODate {
  return addDays(meta.startDate, day - 1 + totalShiftForDay(shifts, day));
}

export function dayForDate(
  meta: Pick<RoadmapMeta, 'startDate' | 'durationDays'>,
  shifts: readonly ScheduleShift[],
  date: ISODate,
): number | null {
  for (let day = 1; day <= meta.durationDays; day += 1) {
    if (scheduledDate(meta, shifts, day) === date) return day;
  }
  return null;
}

export function isOverdue(scheduled: ISODate, today: ISODate, status: TaskStatus): boolean {
  return scheduled < today && status === 'pending';
}
