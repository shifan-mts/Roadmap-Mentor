import type {
  Clock,
  DailyPoint,
  ISODate,
  ProgressOverview,
  ProgressSeries,
  Result,
  WeeklyPoint,
} from '@rm/contracts';

import type { Db } from '../db';
import { isValidISODate } from '../roadmap/parser/frontmatter';
import { err, ok } from '../result';
import { addDays, dayForDate, diffDays, scheduledDate } from '../schedule';
import { findRoadmap, loadShifts, loadTaskRows, loadTaskStates, roadmapMeta } from '../store';

export interface ProgressService {
  overview(roadmapId: string): Result<ProgressOverview>;
  series(roadmapId: string, range?: { from?: ISODate; to?: ISODate }): Result<ProgressSeries>;
}

export function createProgressService(db: Db, clock: Clock): ProgressService {
  function streakDays(): number {
    const rows = db
      .prepare(
        `SELECT substr(completed_at, 1, 10) AS date FROM task_state
         WHERE status = 'done' AND completed_at IS NOT NULL`,
      )
      .all() as { date: string }[];
    const days = new Set(rows.map((row) => row.date));

    const today = clock.today();
    let cursor: ISODate | null = days.has(today)
      ? today
      : days.has(addDays(today, -1))
        ? addDays(today, -1)
        : null;
    let streak = 0;
    while (cursor !== null && days.has(cursor)) {
      streak += 1;
      cursor = addDays(cursor, -1);
    }
    return streak;
  }

  return {
    overview(roadmapId) {
      const row = findRoadmap(db, roadmapId);
      if (!row) return err('NOT_FOUND', `Roadmap ${roadmapId} was not found.`);

      const meta = roadmapMeta(row);
      const shifts = loadShifts(db, roadmapId);
      const tasks = loadTaskRows(db, roadmapId);
      const states = loadTaskStates(db, roadmapId);
      const today = clock.today();

      let done = 0;
      let skipped = 0;
      for (const task of tasks) {
        const status = states.get(task.key)?.status ?? 'pending';
        if (status === 'done') done += 1;
        if (status === 'skipped') skipped += 1;
      }
      const total = tasks.length;
      const pending = total - done - skipped;
      const denominator = total - skipped;
      const pctDone = denominator <= 0 ? 0 : Math.round((done / denominator) * 100);

      const currentDay = dayForDate(meta, shifts, today);
      const overdue = tasks
        .map((task) => ({
          scheduled: scheduledDate(meta, shifts, task.day_number),
          status: states.get(task.key)?.status ?? 'pending',
        }))
        .filter((task) => task.status === 'pending' && task.scheduled < today)
        .map((task) => task.scheduled)
        .sort();

      const earliest = overdue[0];
      const afterEnd = today > scheduledDate(meta, shifts, meta.durationDays);
      const milestone = afterEnd
        ? undefined
        : meta.milestones
            .filter((item) => currentDay === null || item.day >= currentDay)
            .sort((a, b) => a.day - b.day)[0];

      return ok({
        roadmapId,
        totalTasks: total,
        done,
        skipped,
        pending,
        pctDone,
        streakDays: streakDays(),
        currentDay,
        behindByDays: earliest === undefined ? 0 : diffDays(earliest, today),
        overdueCount: overdue.length,
        ...(milestone === undefined
          ? {}
          : {
              nextMilestone: {
                day: milestone.day,
                title: milestone.title,
                date: scheduledDate(meta, shifts, milestone.day),
              },
            }),
      });
    },

    series(roadmapId, range = {}) {
      const row = findRoadmap(db, roadmapId);
      if (!row) return err('NOT_FOUND', `Roadmap ${roadmapId} was not found.`);
      if (range.from !== undefined && !isValidISODate(range.from)) {
        return err('VALIDATION', 'from must be a real YYYY-MM-DD date.');
      }
      if (range.to !== undefined && !isValidISODate(range.to)) {
        return err('VALIDATION', 'to must be a real YYYY-MM-DD date.');
      }
      if (range.from !== undefined && range.to !== undefined && range.from > range.to) {
        return err('VALIDATION', 'from cannot be after to.');
      }

      const meta = roadmapMeta(row);
      const shifts = loadShifts(db, roadmapId);
      const states = loadTaskStates(db, roadmapId);
      const counts = new Map<string, { planned: number; done: number }>();

      for (const task of loadTaskRows(db, roadmapId)) {
        const date = scheduledDate(meta, shifts, task.day_number);
        const entry = counts.get(date) ?? { planned: 0, done: 0 };
        entry.planned += 1;
        if (states.get(task.key)?.status === 'done') entry.done += 1;
        counts.set(date, entry);
      }

      const firstDate = scheduledDate(meta, shifts, 1);
      const lastDate = scheduledDate(meta, shifts, meta.durationDays);
      const from = range.from !== undefined && range.from > firstDate ? range.from : firstDate;
      const to = range.to !== undefined && range.to < lastDate ? range.to : lastDate;

      const daily: DailyPoint[] = [];
      for (let date = from; date <= to; date = addDays(date, 1)) {
        const entry = counts.get(date);
        daily.push({ date, planned: entry?.planned ?? 0, done: entry?.done ?? 0 });
      }

      const weekly: WeeklyPoint[] = [];
      daily.forEach((point, index) => {
        const week = Math.floor(index / 7) + 1;
        let target = weekly[week - 1];
        if (!target) {
          target = { week, planned: 0, done: 0, pct: 0 };
          weekly.push(target);
        }
        target.planned += point.planned;
        target.done += point.done;
      });
      for (const week of weekly) {
        week.pct = week.planned === 0 ? 0 : Math.round((week.done / week.planned) * 100);
      }

      return ok({ daily, weekly });
    },
  };
}
