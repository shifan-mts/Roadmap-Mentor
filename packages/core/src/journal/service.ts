import type { Clock, ISODate, JournalEntry, JournalInput, Result } from '@rm/contracts';

import type { Db } from '../db';
import { isValidISODate } from '../roadmap/parser/frontmatter';
import { err, ok } from '../result';
import { findRoadmap, loadJournalEntry, type JournalRow } from '../store';

export interface JournalService {
  save(roadmapId: string, input: JournalInput): Result<JournalEntry>;
  get(roadmapId: string, taskKey: string): Result<JournalEntry | null>;
  list(
    roadmapId: string,
    opts?: { from?: ISODate; to?: ISODate; query?: string },
  ): Result<(JournalEntry & { title: string; date: ISODate })[]>;
}

type JournalListRow = JournalRow & { title: string; date: string };

const CUSTOM_KEY = /^C-(\d+)$/;

function customTaskExists(db: Db, roadmapId: string, taskKey: string): boolean | undefined {
  const match = CUSTOM_KEY.exec(taskKey);
  if (!match) return undefined;
  return (
    db
      .prepare('SELECT id FROM custom_tasks WHERE roadmap_id = ? AND id = ?')
      .get(roadmapId, Number(match[1])) !== undefined
  );
}

function toEntry(row: JournalRow): JournalEntry {
  return {
    taskKey: row.taskKey,
    ...(row.howDone === null ? {} : { howDone: row.howDone }),
    ...(row.blockers === null ? {} : { blockers: row.blockers }),
    ...(row.difficulty === null ? {} : { difficulty: row.difficulty as 1 | 2 | 3 | 4 | 5 }),
    ...(row.actualMin === null ? {} : { actualMin: row.actualMin }),
    updatedAt: row.updatedAt,
  };
}

function validate(input: JournalInput): string | undefined {
  if (
    input.difficulty !== undefined &&
    (!Number.isInteger(input.difficulty) || input.difficulty < 1 || input.difficulty > 5)
  ) {
    return 'difficulty must be a whole number from 1 to 5.';
  }
  if (
    input.actualMin !== undefined &&
    (!Number.isInteger(input.actualMin) || input.actualMin < 0)
  ) {
    return 'actualMin must be a non-negative whole number.';
  }
  return undefined;
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (match) => `\\${match}`);
}

export function createJournalService(db: Db, clock: Clock): JournalService {
  return {
    save(roadmapId, input) {
      const problem = validate(input);
      if (problem !== undefined) return err('VALIDATION', problem);
      if (!findRoadmap(db, roadmapId)) {
        return err('NOT_FOUND', `Roadmap ${roadmapId} was not found.`);
      }
      const custom = customTaskExists(db, roadmapId, input.taskKey);
      if (custom === false) return err('NOT_FOUND', `Task ${input.taskKey} was not found.`);
      if (custom === undefined) {
        const task = db
          .prepare('SELECT key FROM tasks WHERE roadmap_id = ? AND key = ?')
          .get(roadmapId, input.taskKey);
        if (!task) return err('NOT_FOUND', `Task ${input.taskKey} was not found.`);
      }

      const now = clock.now().toISOString();
      db.prepare(
        `INSERT INTO journal
           (roadmap_id, task_key, how_done, blockers, difficulty, actual_min, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(roadmap_id, task_key) DO UPDATE SET
           how_done = excluded.how_done, blockers = excluded.blockers,
           difficulty = excluded.difficulty, actual_min = excluded.actual_min,
           updated_at = excluded.updated_at`,
      ).run(
        roadmapId,
        input.taskKey,
        input.howDone ?? null,
        input.blockers ?? null,
        input.difficulty ?? null,
        input.actualMin ?? null,
        now,
      );

      const row = loadJournalEntry(db, roadmapId, input.taskKey);
      if (!row) return err('INTERNAL', 'Journal entry could not be read back.');
      return ok(toEntry(row));
    },

    get(roadmapId, taskKey) {
      if (!findRoadmap(db, roadmapId)) {
        return err('NOT_FOUND', `Roadmap ${roadmapId} was not found.`);
      }
      if (customTaskExists(db, roadmapId, taskKey) === false) {
        return err('NOT_FOUND', `Task ${taskKey} was not found.`);
      }
      const row = loadJournalEntry(db, roadmapId, taskKey);
      return ok(row === undefined ? null : toEntry(row));
    },

    list(roadmapId, opts = {}) {
      if (!findRoadmap(db, roadmapId)) {
        return err('NOT_FOUND', `Roadmap ${roadmapId} was not found.`);
      }
      if (opts.from !== undefined && !isValidISODate(opts.from)) {
        return err('VALIDATION', 'from must be a real YYYY-MM-DD date.');
      }
      if (opts.to !== undefined && !isValidISODate(opts.to)) {
        return err('VALIDATION', 'to must be a real YYYY-MM-DD date.');
      }

      const conditions = ['j.roadmap_id = ?'];
      const params: unknown[] = [roadmapId];

      if (opts.from !== undefined) {
        conditions.push('substr(j.updated_at, 1, 10) >= ?');
        params.push(opts.from);
      }
      if (opts.to !== undefined) {
        conditions.push('substr(j.updated_at, 1, 10) <= ?');
        params.push(opts.to);
      }
      if (opts.query !== undefined && opts.query.trim() !== '') {
        const like = `%${escapeLike(opts.query.trim())}%`;
        conditions.push(
          "(j.how_done LIKE ? ESCAPE '\\' OR j.blockers LIKE ? ESCAPE '\\' OR t.title LIKE ? ESCAPE '\\')",
        );
        params.push(like, like, like);
      }

      const rows = db
        .prepare(
          `SELECT j.task_key AS taskKey, j.how_done AS howDone, j.blockers, j.difficulty,
                  j.actual_min AS actualMin, j.updated_at AS updatedAt,
                  COALESCE(t.title, c.title, j.task_key) AS title,
                  substr(j.updated_at, 1, 10) AS date
           FROM journal j
           LEFT JOIN tasks t ON t.roadmap_id = j.roadmap_id AND t.key = j.task_key
           LEFT JOIN custom_tasks c
             ON c.roadmap_id = j.roadmap_id AND ('C-' || c.id) = j.task_key
           WHERE ${conditions.join(' AND ')}
           ORDER BY j.updated_at DESC, j.task_key`,
        )
        .all(...params) as JournalListRow[];

      return ok(rows.map((row) => ({ ...toEntry(row), title: row.title, date: row.date })));
    },
  };
}
