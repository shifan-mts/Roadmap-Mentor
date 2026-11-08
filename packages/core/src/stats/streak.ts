import type { ISODate } from '@rm/contracts';

import type { Db } from '../db';
import { addDays } from '../schedule';

export function completedDates(db: Db): Set<string> {
  const rows = db
    .prepare(
      `SELECT substr(completed_at, 1, 10) AS date FROM task_state
       WHERE status = 'done' AND completed_at IS NOT NULL`,
    )
    .all() as { date: string }[];
  return new Set(rows.map((row) => row.date));
}

export function streakEndingOn(db: Db, endDate: ISODate): number {
  const days = completedDates(db);
  let cursor: ISODate | null = days.has(endDate)
    ? endDate
    : days.has(addDays(endDate, -1))
      ? addDays(endDate, -1)
      : null;

  let streak = 0;
  while (cursor !== null && days.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}
