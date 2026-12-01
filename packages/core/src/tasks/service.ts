import type {
  Clock,
  CustomTaskInput,
  DayDef,
  ISODate,
  JournalEntry,
  Result,
  RoadmapMeta,
  TaskOverride,
  TaskStatus,
  TaskView,
  TodayView,
} from '@rm/contracts';

import type { Db } from '../db';
import { isValidISODate } from '../roadmap/parser/frontmatter';
import { err, ok } from '../result';
import { dayForDate, isOverdue, scheduledDate, type ScheduleShift } from '../schedule';
import {
  findRoadmap,
  loadCustomTasks,
  loadDays,
  loadJournal,
  loadOverrides,
  loadShifts,
  loadTaskRows,
  loadTaskStates,
  roadmapMeta,
  type CustomTaskRow,
  type JournalRow,
  type OverrideRow,
  type TaskRow,
  type TaskStateRow,
} from '../store';

export interface TaskService {
  today(roadmapId: string): Result<TodayView>;
  forDay(roadmapId: string, dayNumber: number): Result<TaskView[]>;
  setStatus(roadmapId: string, taskKey: string, status: TaskStatus): Result<TaskView>;
  override(roadmapId: string, taskKey: string, patch: TaskOverride): Result<void>;
  addCustom(input: CustomTaskInput): Result<TaskView>;
  removeCustom(roadmapId: string, taskKey: string): Result<void>;
}

interface ViewContext {
  meta: RoadmapMeta;
  shifts: ScheduleShift[];
  today: ISODate;
  states: Map<string, TaskStateRow>;
  overrides: Map<string, OverrideRow>;
  journals: Map<string, JournalRow>;
}

const STATUSES: readonly TaskStatus[] = ['pending', 'done', 'skipped'];
const CUSTOM_KEY = /^C-(\d+)$/;

function toJournal(row: JournalRow): JournalEntry {
  return {
    taskKey: row.taskKey,
    ...(row.howDone === null ? {} : { howDone: row.howDone }),
    ...(row.blockers === null ? {} : { blockers: row.blockers }),
    ...(row.difficulty === null ? {} : { difficulty: row.difficulty as 1 | 2 | 3 | 4 | 5 }),
    ...(row.actualMin === null ? {} : { actualMin: row.actualMin }),
    updatedAt: row.updatedAt,
  };
}

function viewForRoadmapTask(task: TaskRow, scheduled: ISODate, ctx: ViewContext): TaskView {
  const override = ctx.overrides.get(task.key);
  const state = ctx.states.get(task.key);
  const status = state?.status ?? 'pending';
  const journal = ctx.journals.get(task.key);
  const estimateMin = override?.estimateMin ?? task.estimate_min;

  return {
    key: task.key,
    origin: 'roadmap',
    dayNumber: task.day_number,
    scheduledDate: scheduled,
    title: override?.title ?? task.title,
    ...(estimateMin === null ? {} : { estimateMin }),
    type: task.type,
    ...(task.outcome === null ? {} : { outcome: task.outcome }),
    status,
    ...(state?.completedAt === null || state?.completedAt === undefined
      ? {}
      : { completedAt: state.completedAt }),
    overdue: isOverdue(scheduled, ctx.today, status),
    ...(journal === undefined ? {} : { journal: toJournal(journal) }),
  };
}

function viewForCustomTask(
  row: CustomTaskRow,
  today: ISODate,
  journals?: Map<string, JournalRow>,
): TaskView {
  const key = `C-${row.id}`;
  const journal = journals?.get(key);
  return {
    key,
    origin: 'custom',
    dayNumber: null,
    scheduledDate: row.date,
    title: row.title,
    ...(row.estimateMin === null ? {} : { estimateMin: row.estimateMin }),
    type: 'other',
    status: row.status,
    ...(row.completedAt === null ? {} : { completedAt: row.completedAt }),
    overdue: row.status === 'pending' && row.date < today,
    ...(journal === undefined ? {} : { journal: toJournal(journal) }),
  };
}

function isHidden(ctx: ViewContext, key: string): boolean {
  return ctx.overrides.get(key)?.hidden === 1;
}

function contextFor(db: Db, roadmapId: string, clock: Clock): ViewContext | undefined {
  const row = findRoadmap(db, roadmapId);
  if (!row) return undefined;
  return {
    meta: roadmapMeta(row),
    shifts: loadShifts(db, roadmapId),
    today: clock.today(),
    states: loadTaskStates(db, roadmapId),
    overrides: loadOverrides(db, roadmapId),
    journals: loadJournal(db, roadmapId),
  };
}

function nextDay(
  meta: RoadmapMeta,
  shifts: ScheduleShift[],
  today: ISODate,
  day: number | null,
  days: DayDef[],
  tasks: TaskRow[],
): TodayView['nextDay'] {
  let number: number | undefined;
  if (day === null) {
    if (today < scheduledDate(meta, shifts, 1)) number = 1;
  } else if (day < meta.durationDays) {
    number = day + 1;
  }
  if (number === undefined) return undefined;

  const def = days.find((item) => item.number === number);
  return {
    number,
    date: scheduledDate(meta, shifts, number),
    title: def?.title ?? `Day ${number}`,
    taskCount: tasks.filter((task) => task.day_number === number).length,
  };
}

export function createTaskService(db: Db, clock: Clock): TaskService {
  return {
    today(roadmapId) {
      const ctx = contextFor(db, roadmapId, clock);
      if (!ctx) return err('NOT_FOUND', `Roadmap ${roadmapId} was not found.`);

      const days = loadDays(db, roadmapId);
      const allTasks = loadTaskRows(db, roadmapId);
      const dayNumber = dayForDate(ctx.meta, ctx.shifts, ctx.today);
      const day = dayNumber === null ? undefined : days.find((item) => item.number === dayNumber);

      const todaysTasks = allTasks
        .filter((task) => task.day_number === dayNumber && !isHidden(ctx, task.key))
        .map((task) => viewForRoadmapTask(task, ctx.today, ctx));
      const custom = loadCustomTasks(db, roadmapId, ctx.today).map((row) =>
        viewForCustomTask(row, ctx.today, ctx.journals),
      );

      const overdue = [
        ...allTasks
          .filter((task) => task.day_number !== dayNumber && !isHidden(ctx, task.key))
          .map((task) =>
            viewForRoadmapTask(task, scheduledDate(ctx.meta, ctx.shifts, task.day_number), ctx),
          ),
        ...loadCustomTasks(db, roadmapId)
          .filter((row) => row.date !== ctx.today)
          .map((row) => viewForCustomTask(row, ctx.today, ctx.journals)),
      ]
        .filter((task) => task.overdue)
        .sort((a, b) =>
          a.scheduledDate === b.scheduledDate
            ? (a.dayNumber ?? 0) - (b.dayNumber ?? 0)
            : a.scheduledDate < b.scheduledDate
              ? -1
              : 1,
        );

      return ok({
        date: ctx.today,
        roadmapId,
        dayNumber,
        ...(day?.title === undefined ? {} : { dayTitle: day.title }),
        ...(day?.objectives === undefined ? {} : { objectives: day.objectives }),
        resources: day?.resources ?? [],
        ...(day?.completionCriteria === undefined
          ? {}
          : { completionCriteria: day.completionCriteria }),
        tasks: [...todaysTasks, ...custom],
        overdue,
        ...(() => {
          const upcoming = nextDay(ctx.meta, ctx.shifts, ctx.today, dayNumber, days, allTasks);
          return upcoming === undefined ? {} : { nextDay: upcoming };
        })(),
        ...(() => {
          const milestone = ctx.meta.milestones.find((item) => item.day === dayNumber);
          return milestone === undefined ? {} : { milestone: milestone.title };
        })(),
      });
    },

    forDay(roadmapId, dayNumber) {
      if (!Number.isInteger(dayNumber) || dayNumber < 1) {
        return err('VALIDATION', 'dayNumber must be a positive whole number.');
      }
      const ctx = contextFor(db, roadmapId, clock);
      if (!ctx) return err('NOT_FOUND', `Roadmap ${roadmapId} was not found.`);
      if (dayNumber > ctx.meta.durationDays) {
        return err('VALIDATION', `Day ${dayNumber} is outside the roadmap.`);
      }

      const day = loadDays(db, roadmapId).find((item) => item.number === dayNumber);
      if (!day) return err('NOT_FOUND', `Day ${dayNumber} was not found.`);

      const scheduled = scheduledDate(ctx.meta, ctx.shifts, dayNumber);
      return ok(
        loadTaskRows(db, roadmapId)
          .filter((task) => task.day_number === dayNumber && !isHidden(ctx, task.key))
          .map((task) => viewForRoadmapTask(task, scheduled, ctx)),
      );
    },

    setStatus(roadmapId, taskKey, status) {
      if (!STATUSES.includes(status)) {
        return err('VALIDATION', `Unknown task status: ${String(status)}.`);
      }
      if (!findRoadmap(db, roadmapId)) {
        return err('NOT_FOUND', `Roadmap ${roadmapId} was not found.`);
      }

      const customMatch = CUSTOM_KEY.exec(taskKey);
      if (customMatch) {
        const id = Number(customMatch[1]);
        const custom = loadCustomTasks(db, roadmapId).find((row) => row.id === id);
        if (!custom) return err('NOT_FOUND', `Task ${taskKey} was not found.`);

        const completedAt = status === 'done' ? clock.now().toISOString() : null;
        db.prepare(
          'UPDATE custom_tasks SET status = ?, completed_at = ? WHERE roadmap_id = ? AND id = ?',
        ).run(status, completedAt, roadmapId, id);

        return ok(
          viewForCustomTask(
            { ...custom, status, completedAt },
            clock.today(),
            loadJournal(db, roadmapId),
          ),
        );
      }

      const task = loadTaskRows(db, roadmapId).find((row) => row.key === taskKey);
      if (!task) return err('NOT_FOUND', `Task ${taskKey} was not found.`);

      const now = clock.now().toISOString();
      db.prepare(
        `INSERT INTO task_state (roadmap_id, task_key, status, updated_at, completed_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(roadmap_id, task_key) DO UPDATE SET
           status = excluded.status, updated_at = excluded.updated_at,
           completed_at = excluded.completed_at`,
      ).run(roadmapId, taskKey, status, now, status === 'done' ? now : null);

      const ctx = contextFor(db, roadmapId, clock);
      if (!ctx) return err('NOT_FOUND', `Roadmap ${roadmapId} was not found.`);
      return ok(
        viewForRoadmapTask(task, scheduledDate(ctx.meta, ctx.shifts, task.day_number), ctx),
      );
    },

    override(roadmapId, taskKey, patch) {
      if (patch.title !== undefined && patch.title.trim() === '') {
        return err('VALIDATION', 'An override title cannot be empty.');
      }
      if (
        patch.estimateMin !== undefined &&
        (!Number.isInteger(patch.estimateMin) || patch.estimateMin < 0)
      ) {
        return err('VALIDATION', 'estimateMin must be a non-negative whole number.');
      }
      if (!findRoadmap(db, roadmapId)) {
        return err('NOT_FOUND', `Roadmap ${roadmapId} was not found.`);
      }
      if (!loadTaskRows(db, roadmapId).some((row) => row.key === taskKey)) {
        return err('NOT_FOUND', `Task ${taskKey} was not found.`);
      }

      db.prepare(
        `INSERT INTO task_overrides (roadmap_id, task_key, title, estimate_min, hidden)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(roadmap_id, task_key) DO UPDATE SET
           title = COALESCE(excluded.title, title),
           estimate_min = COALESCE(excluded.estimate_min, estimate_min),
           hidden = COALESCE(excluded.hidden, hidden)`,
      ).run(
        roadmapId,
        taskKey,
        patch.title ?? null,
        patch.estimateMin ?? null,
        patch.hidden === undefined ? null : patch.hidden ? 1 : 0,
      );
      return ok(undefined);
    },

    addCustom(input) {
      const title = input.title.trim();
      if (title === '') return err('VALIDATION', 'A custom task needs a title.');
      if (!isValidISODate(input.date)) return err('VALIDATION', 'date must be a real YYYY-MM-DD.');
      if (
        input.estimateMin !== undefined &&
        (!Number.isInteger(input.estimateMin) || input.estimateMin < 0)
      ) {
        return err('VALIDATION', 'estimateMin must be a non-negative whole number.');
      }
      if (!findRoadmap(db, input.roadmapId)) {
        return err('NOT_FOUND', `Roadmap ${input.roadmapId} was not found.`);
      }

      const now = clock.now().toISOString();
      const info = db
        .prepare(
          `INSERT INTO custom_tasks
             (roadmap_id, date, title, estimate_min, status, from_feedback_id, created_at)
           VALUES (?, ?, ?, ?, 'pending', ?, ?)`,
        )
        .run(
          input.roadmapId,
          input.date,
          title,
          input.estimateMin ?? null,
          input.fromFeedbackId ?? null,
          now,
        );

      return ok(
        viewForCustomTask(
          {
            id: Number(info.lastInsertRowid),
            date: input.date,
            title,
            estimateMin: input.estimateMin ?? null,
            status: 'pending',
            completedAt: null,
            createdAt: now,
          },
          clock.today(),
        ),
      );
    },

    removeCustom(roadmapId, taskKey) {
      if (!findRoadmap(db, roadmapId)) {
        return err('NOT_FOUND', `Roadmap ${roadmapId} was not found.`);
      }
      const customMatch = CUSTOM_KEY.exec(taskKey);
      if (!customMatch) {
        return err('VALIDATION', `Task ${taskKey} is not a custom task.`);
      }
      const id = Number(customMatch[1]);
      const custom = loadCustomTasks(db, roadmapId).find((row) => row.id === id);
      if (!custom) return err('NOT_FOUND', `Task ${taskKey} was not found.`);

      const run = db.transaction(() => {
        db.prepare('DELETE FROM custom_tasks WHERE roadmap_id = ? AND id = ?').run(roadmapId, id);
        db.prepare('DELETE FROM journal WHERE roadmap_id = ? AND task_key = ?').run(
          roadmapId,
          taskKey,
        );
      });
      run();

      return ok(undefined);
    },
  };
}
