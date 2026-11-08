import type {
  Clock,
  DayDef,
  ParsedRoadmap,
  ParseIssue,
  Result,
  RoadmapMeta,
  RoadmapSummary,
} from '@rm/contracts';

import type { Db } from '../db';
import { err, ok } from '../result';
import { findRoadmap, loadDays, loadSummaries, loadTaskRows, roadmapMeta } from '../store';
import { parseRoadmap } from './parser';

export interface RoadmapService {
  validate(markdown: string): { issues: ParseIssue[]; summary?: RoadmapSummary };
  import(markdown: string): Result<RoadmapSummary & { addedTasks: number; archivedTasks: number }>;
  list(): RoadmapSummary[];
  get(id: string): Result<{ meta: RoadmapMeta; days: DayDef[] }>;
  archive(id: string): Result<void>;
  shiftSchedule(id: string, fromDay: number, days: number): Result<void>;
}

function summarize(roadmap: ParsedRoadmap, archived = false): RoadmapSummary {
  return {
    id: roadmap.meta.id,
    title: roadmap.meta.title,
    startDate: roadmap.meta.startDate,
    durationDays: roadmap.meta.durationDays,
    totalTasks: roadmap.days.reduce((total, day) => total + day.tasks.length, 0),
    archived,
  };
}

export function createRoadmapService(db: Db, clock: Clock): RoadmapService {
  return {
    validate(markdown) {
      const { roadmap, issues } = parseRoadmap(markdown);
      return roadmap === undefined ? { issues } : { issues, summary: summarize(roadmap) };
    },

    import(markdown) {
      const { roadmap, issues } = parseRoadmap(markdown);
      const hasErrors = issues.some((item) => item.severity === 'error');
      if (!roadmap || hasErrors) {
        return err('VALIDATION', 'Roadmap has validation errors.', issues);
      }

      const { meta, days } = roadmap;
      const existing = findRoadmap(db, meta.id);
      const existingKeys = new Set(loadTaskRows(db, meta.id, true).map((row) => row.key));
      const activeKeys = new Set(days.flatMap((day) => day.tasks.map((task) => task.key)));
      const addedTasks = [...activeKeys].filter((key) => !existingKeys.has(key)).length;
      const archivedTasks = existing
        ? loadTaskRows(db, meta.id).filter((row) => !activeKeys.has(row.key)).length
        : 0;
      const now = clock.now().toISOString();

      const run = db.transaction(() => {
        db.prepare(
          `INSERT INTO roadmaps
             (id, title, description, start_date, duration_days, version, milestones_json,
              source_md, imported_at, archived)
           VALUES
             (@id, @title, @description, @startDate, @durationDays, @version, @milestones,
              @source, @importedAt, 0)
           ON CONFLICT(id) DO UPDATE SET
             title = excluded.title, description = excluded.description,
             start_date = excluded.start_date, duration_days = excluded.duration_days,
             version = excluded.version, milestones_json = excluded.milestones_json,
             source_md = excluded.source_md, imported_at = excluded.imported_at, archived = 0`,
        ).run({
          id: meta.id,
          title: meta.title,
          description: meta.description ?? null,
          startDate: meta.startDate,
          durationDays: meta.durationDays,
          version: meta.version,
          milestones: JSON.stringify(meta.milestones),
          source: markdown,
          importedAt: now,
        });

        db.prepare('DELETE FROM days WHERE roadmap_id = ?').run(meta.id);
        const insertDay = db.prepare(
          `INSERT INTO days (roadmap_id, number, title, objectives, resources_json, completion_criteria)
           VALUES (?, ?, ?, ?, ?, ?)`,
        );
        for (const day of days) {
          insertDay.run(
            meta.id,
            day.number,
            day.title,
            day.objectives ?? null,
            JSON.stringify(day.resources),
            day.completionCriteria ?? null,
          );
        }

        const upsertTask = db.prepare(
          `INSERT INTO tasks
             (roadmap_id, key, day_number, ord, title, estimate_min, type, outcome, archived)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
           ON CONFLICT(roadmap_id, key) DO UPDATE SET
             day_number = excluded.day_number, ord = excluded.ord, title = excluded.title,
             estimate_min = excluded.estimate_min, type = excluded.type,
             outcome = excluded.outcome, archived = 0`,
        );
        for (const day of days) {
          for (const task of day.tasks) {
            upsertTask.run(
              meta.id,
              task.key,
              task.dayNumber,
              task.order,
              task.title,
              task.estimateMin ?? null,
              task.type,
              task.outcome ?? null,
            );
          }
        }

        if (activeKeys.size === 0) {
          db.prepare('UPDATE tasks SET archived = 1 WHERE roadmap_id = ? AND archived = 0').run(
            meta.id,
          );
        } else {
          const placeholders = [...activeKeys].map(() => '?').join(', ');
          db.prepare(
            `UPDATE tasks SET archived = 1
             WHERE roadmap_id = ? AND archived = 0 AND key NOT IN (${placeholders})`,
          ).run(meta.id, ...activeKeys);
        }
      });
      run();

      return ok({
        id: meta.id,
        title: meta.title,
        startDate: meta.startDate,
        durationDays: meta.durationDays,
        totalTasks: activeKeys.size,
        archived: false,
        addedTasks,
        archivedTasks,
      });
    },

    list() {
      return loadSummaries(db);
    },

    get(id) {
      const row = findRoadmap(db, id);
      if (!row) return err('NOT_FOUND', `Roadmap ${id} was not found.`);
      return ok({ meta: roadmapMeta(row), days: loadDays(db, id) });
    },

    archive(id) {
      const result = db.prepare('UPDATE roadmaps SET archived = 1 WHERE id = ?').run(id);
      if (result.changes === 0) return err('NOT_FOUND', `Roadmap ${id} was not found.`);
      return ok(undefined);
    },

    shiftSchedule(id, fromDay, days) {
      if (!Number.isInteger(fromDay) || fromDay < 1 || !Number.isInteger(days)) {
        return err('VALIDATION', 'fromDay must be >= 1 and days must be a whole number.');
      }
      if (!findRoadmap(db, id)) return err('NOT_FOUND', `Roadmap ${id} was not found.`);
      db.prepare(
        'INSERT INTO schedule_shifts (roadmap_id, from_day, days, created_at) VALUES (?, ?, ?, ?)',
      ).run(id, fromDay, days, clock.now().toISOString());
      return ok(undefined);
    },
  };
}
