import type {
  DayDef,
  RoadmapMeta,
  RoadmapSummary,
  ScheduleShift,
  TaskStatus,
  TaskType,
} from '@rm/contracts';

import type { Db } from '../db';

export interface RoadmapRow {
  id: string;
  title: string;
  description: string | null;
  start_date: string;
  duration_days: number;
  version: number;
  milestones_json: string;
  source_md: string;
  imported_at: string;
  archived: number;
}

export interface DayRow {
  roadmap_id: string;
  number: number;
  title: string;
  objectives: string | null;
  resources_json: string;
  completion_criteria: string | null;
}

export interface TaskRow {
  key: string;
  day_number: number;
  ord: number;
  title: string;
  estimate_min: number | null;
  type: TaskType;
  outcome: string | null;
  archived: number;
}

export interface TaskStateRow {
  key: string;
  status: TaskStatus;
  updatedAt: string;
  completedAt: string | null;
}

export interface OverrideRow {
  key: string;
  title: string | null;
  estimateMin: number | null;
  hidden: number | null;
}

export interface CustomTaskRow {
  id: number;
  date: string;
  title: string;
  estimateMin: number | null;
  status: TaskStatus;
  completedAt: string | null;
  createdAt: string;
}

export interface JournalRow {
  taskKey: string;
  howDone: string | null;
  blockers: string | null;
  difficulty: number | null;
  actualMin: number | null;
  updatedAt: string;
}

export interface ShiftRow {
  fromDay: number;
  days: number;
  createdAt: string;
}

export function findRoadmap(db: Db, id: string): RoadmapRow | undefined {
  return db.prepare('SELECT * FROM roadmaps WHERE id = ?').get(id) as RoadmapRow | undefined;
}

export function roadmapMeta(row: RoadmapRow): RoadmapMeta {
  return {
    id: row.id,
    title: row.title,
    ...(row.description === null ? {} : { description: row.description }),
    startDate: row.start_date,
    durationDays: row.duration_days,
    version: row.version,
    milestones: JSON.parse(row.milestones_json) as { day: number; title: string }[],
  };
}

export function loadShifts(db: Db, roadmapId: string): ScheduleShift[] {
  const rows = db
    .prepare(
      `SELECT from_day AS fromDay, days, created_at AS createdAt
       FROM schedule_shifts WHERE roadmap_id = ? ORDER BY created_at, from_day`,
    )
    .all(roadmapId) as ShiftRow[];
  return rows.map((row) => ({ fromDay: row.fromDay, days: row.days, createdAt: row.createdAt }));
}

export function clearShifts(db: Db, roadmapId: string): void {
  db.prepare('DELETE FROM schedule_shifts WHERE roadmap_id = ?').run(roadmapId);
}

export function loadTaskRows(db: Db, roadmapId: string, includeArchived = false): TaskRow[] {
  return db
    .prepare(
      `SELECT key, day_number, ord, title, estimate_min, type, outcome, archived
       FROM tasks WHERE roadmap_id = ? ${includeArchived ? '' : 'AND archived = 0'}
       ORDER BY day_number, ord, key`,
    )
    .all(roadmapId) as TaskRow[];
}

export function loadDays(db: Db, roadmapId: string): DayDef[] {
  const dayRows = db
    .prepare('SELECT * FROM days WHERE roadmap_id = ? ORDER BY number')
    .all(roadmapId) as DayRow[];
  const taskRows = loadTaskRows(db, roadmapId);
  const byDay = new Map<number, DayDef['tasks']>();

  for (const task of taskRows) {
    const list = byDay.get(task.day_number) ?? [];
    list.push({
      key: task.key,
      dayNumber: task.day_number,
      order: task.ord,
      title: task.title,
      ...(task.estimate_min === null ? {} : { estimateMin: task.estimate_min }),
      type: task.type,
      ...(task.outcome === null ? {} : { outcome: task.outcome }),
    });
    byDay.set(task.day_number, list);
  }

  return dayRows.map((row) => ({
    number: row.number,
    title: row.title,
    ...(row.objectives === null ? {} : { objectives: row.objectives }),
    resources: JSON.parse(row.resources_json) as string[],
    ...(row.completion_criteria === null ? {} : { completionCriteria: row.completion_criteria }),
    tasks: byDay.get(row.number) ?? [],
  }));
}

export function loadSummaries(db: Db): RoadmapSummary[] {
  const rows = db
    .prepare(
      `SELECT r.*, (SELECT COUNT(*) FROM tasks t WHERE t.roadmap_id = r.id AND t.archived = 0) AS total_tasks
       FROM roadmaps r ORDER BY r.imported_at DESC, r.id`,
    )
    .all() as (RoadmapRow & { total_tasks: number })[];

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    startDate: row.start_date,
    durationDays: row.duration_days,
    totalTasks: row.total_tasks,
    archived: row.archived === 1,
  }));
}

export function loadTaskStates(db: Db, roadmapId: string): Map<string, TaskStateRow> {
  const rows = db
    .prepare(
      `SELECT task_key AS key, status, updated_at AS updatedAt, completed_at AS completedAt
       FROM task_state WHERE roadmap_id = ?`,
    )
    .all(roadmapId) as TaskStateRow[];
  return new Map(rows.map((row) => [row.key, row]));
}

export function loadOverrides(db: Db, roadmapId: string): Map<string, OverrideRow> {
  const rows = db
    .prepare(
      `SELECT task_key AS key, title, estimate_min AS estimateMin, hidden
       FROM task_overrides WHERE roadmap_id = ?`,
    )
    .all(roadmapId) as OverrideRow[];
  return new Map(rows.map((row) => [row.key, row]));
}

export function loadJournal(db: Db, roadmapId: string): Map<string, JournalRow> {
  const rows = db
    .prepare(
      `SELECT task_key AS taskKey, how_done AS howDone, blockers, difficulty,
              actual_min AS actualMin, updated_at AS updatedAt
       FROM journal WHERE roadmap_id = ?`,
    )
    .all(roadmapId) as JournalRow[];
  return new Map(rows.map((row) => [row.taskKey, row]));
}

export function loadJournalEntry(
  db: Db,
  roadmapId: string,
  taskKey: string,
): JournalRow | undefined {
  return db
    .prepare(
      `SELECT task_key AS taskKey, how_done AS howDone, blockers, difficulty,
              actual_min AS actualMin, updated_at AS updatedAt
       FROM journal WHERE roadmap_id = ? AND task_key = ?`,
    )
    .get(roadmapId, taskKey) as JournalRow | undefined;
}

export function loadCustomTasks(db: Db, roadmapId: string, date?: string): CustomTaskRow[] {
  const sql = `SELECT id, date, title, estimate_min AS estimateMin, status,
                      completed_at AS completedAt, created_at AS createdAt
               FROM custom_tasks WHERE roadmap_id = ?${date === undefined ? '' : ' AND date = ?'}
               ORDER BY date, id`;
  const params = date === undefined ? [roadmapId] : [roadmapId, date];
  return db.prepare(sql).all(...params) as CustomTaskRow[];
}
