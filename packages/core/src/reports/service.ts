import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type { Clock, DailyReport, ExportFormat, ISODate, Result } from '@rm/contracts';

import type { Db } from '../db';
import { isValidISODate } from '../roadmap/parser/frontmatter';
import { err, ok } from '../result';
import { dayForDate } from '../schedule';
import { streakEndingOn } from '../stats/streak';
import {
  findRoadmap,
  loadJournal,
  loadOverrides,
  loadShifts,
  loadTaskRows,
  loadTaskStates,
  roadmapMeta,
} from '../store';
import { renderReport } from './render';

export interface ReportService {
  build(roadmapId: string, date: ISODate): Result<DailyReport>;
  render(report: DailyReport, format: ExportFormat): string;
  exportToFile(
    roadmapId: string,
    date: ISODate,
    format: ExportFormat,
    dir: string,
  ): Result<{ path: string }>;
  exportAll(roadmapId: string, dir: string): Result<{ path: string; files: number }>;
  backup(destFile: string): Result<{ path: string }>;
}

const FORMATS: readonly ExportFormat[] = ['markdown', 'json', 'compact'];
const EXTENSIONS: Record<ExportFormat, string> = {
  markdown: 'md',
  json: 'json',
  compact: 'txt',
};

function isFormat(value: string): value is ExportFormat {
  return (FORMATS as readonly string[]).includes(value);
}

function parseStored(json: string): DailyReport {
  return JSON.parse(json) as DailyReport;
}

export function createReportService(db: Db, clock: Clock): ReportService {
  function storedReport(roadmapId: string, date: ISODate): DailyReport | undefined {
    const row = db
      .prepare('SELECT json FROM reports WHERE roadmap_id = ? AND date = ?')
      .get(roadmapId, date) as { json: string } | undefined;
    return row === undefined ? undefined : parseStored(row.json);
  }

  function buildReport(roadmapId: string, date: ISODate): Result<DailyReport> {
    if (!isValidISODate(date)) return err('VALIDATION', 'date must be a real YYYY-MM-DD date.');
    const row = findRoadmap(db, roadmapId);
    if (!row) return err('NOT_FOUND', `Roadmap ${roadmapId} was not found.`);
    if (date < clock.today()) {
      return err('IMMUTABLE', 'Reports for past dates cannot be rebuilt.', { date });
    }

    const meta = roadmapMeta(row);
    const shifts = loadShifts(db, roadmapId);
    const states = loadTaskStates(db, roadmapId);
    const overrides = loadOverrides(db, roadmapId);
    const journals = loadJournal(db, roadmapId);
    const dayNumber = dayForDate(meta, shifts, date);
    const visible = loadTaskRows(db, roadmapId).filter(
      (task) => overrides.get(task.key)?.hidden !== 1,
    );
    const todays = visible.filter((task) => task.day_number === dayNumber);

    const done: DailyReport['done'] = [];
    const missed: DailyReport['missed'] = [];
    const skipped: DailyReport['skipped'] = [];
    let estimated = 0;
    let actual = 0;
    let hasActual = false;

    for (const task of todays) {
      const override = overrides.get(task.key);
      const title = override?.title ?? task.title;
      const journal = journals.get(task.key);
      estimated += override?.estimateMin ?? task.estimate_min ?? 0;
      if (journal?.actualMin !== null && journal?.actualMin !== undefined) {
        actual += journal.actualMin;
        hasActual = true;
      }

      const status = states.get(task.key)?.status ?? 'pending';
      if (status === 'done') {
        done.push({
          key: task.key,
          title,
          ...(journal?.howDone === null || journal?.howDone === undefined
            ? {}
            : { how: journal.howDone }),
          ...(journal?.actualMin === null || journal?.actualMin === undefined
            ? {}
            : { actualMin: journal.actualMin }),
        });
      } else if (status === 'skipped') {
        skipped.push({ key: task.key, title });
      } else {
        missed.push({
          key: task.key,
          title,
          ...(journal?.blockers === null || journal?.blockers === undefined
            ? {}
            : { why: journal.blockers }),
        });
      }
    }

    let totalDone = 0;
    let totalSkipped = 0;
    for (const task of visible) {
      const status = states.get(task.key)?.status ?? 'pending';
      if (status === 'done') totalDone += 1;
      if (status === 'skipped') totalSkipped += 1;
    }
    const dayDenominator = todays.length - skipped.length;
    const totalDenominator = visible.length - totalSkipped;
    const report: DailyReport = {
      v: 1,
      roadmapId,
      date,
      day: dayNumber,
      pctToday: dayDenominator <= 0 ? 0 : Math.round((done.length / dayDenominator) * 100),
      pctTotal: totalDenominator <= 0 ? 0 : Math.round((totalDone / totalDenominator) * 100),
      streak: streakEndingOn(db, date),
      done,
      missed,
      skipped,
      minutes: { estimated, ...(hasActual ? { actual } : {}) },
    };

    db.prepare(
      `INSERT INTO reports (roadmap_id, date, json, created_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(roadmap_id, date) DO UPDATE SET
         json = excluded.json, created_at = excluded.created_at`,
    ).run(roadmapId, date, JSON.stringify(report), clock.now().toISOString());

    return ok(report);
  }

  return {
    build: buildReport,

    render(report, format) {
      return renderReport(report, format);
    },

    exportToFile(roadmapId, date, format, dir) {
      if (!isFormat(format)) return err('VALIDATION', `Unknown export format: ${format}.`);
      if (!isValidISODate(date)) return err('VALIDATION', 'date must be a real YYYY-MM-DD date.');
      if (!findRoadmap(db, roadmapId)) {
        return err('NOT_FOUND', `Roadmap ${roadmapId} was not found.`);
      }

      let report = storedReport(roadmapId, date);
      if (report === undefined) {
        const built = buildReport(roadmapId, date);
        if (!built.ok) return built;
        report = built.data;
      }

      const path = join(dir, 'reports', `${date}.${EXTENSIONS[format]}`);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, renderReport(report, format), 'utf8');
      return ok({ path });
    },

    exportAll(roadmapId, dir) {
      const roadmap = findRoadmap(db, roadmapId);
      if (!roadmap) return err('NOT_FOUND', `Roadmap ${roadmapId} was not found.`);

      const reportsDir = join(dir, 'reports');
      mkdirSync(reportsDir, { recursive: true });
      let files = 0;

      const rows = db
        .prepare('SELECT date, json FROM reports WHERE roadmap_id = ? ORDER BY date')
        .all(roadmapId) as { date: string; json: string }[];
      for (const row of rows) {
        const report = parseStored(row.json);
        writeFileSync(join(reportsDir, `${row.date}.md`), renderReport(report, 'markdown'), 'utf8');
        writeFileSync(join(reportsDir, `${row.date}.json`), renderReport(report, 'json'), 'utf8');
        files += 2;
      }

      writeFileSync(join(dir, 'roadmap.md'), roadmap.source_md, 'utf8');
      files += 1;

      const memory = db
        .prepare(
          'SELECT summary_md AS summary FROM memory WHERE roadmap_id = ? ORDER BY version DESC LIMIT 1',
        )
        .get(roadmapId) as { summary: string } | undefined;
      writeFileSync(join(dir, 'memory.md'), memory?.summary ?? '', 'utf8');
      files += 1;

      const feedback = db
        .prepare(
          'SELECT id, date, json FROM mentor_feedback WHERE roadmap_id = ? ORDER BY date, id',
        )
        .all(roadmapId) as { id: number; date: string; json: string }[];
      if (feedback.length > 0) {
        const mentorDir = join(dir, 'mentor');
        mkdirSync(mentorDir, { recursive: true });
        for (const item of feedback) {
          const pretty = JSON.stringify(JSON.parse(item.json), null, 2);
          const body = `# Mentor feedback — ${item.date}\n\n\`\`\`json\n${pretty}\n\`\`\`\n`;
          writeFileSync(join(mentorDir, `${item.date}-${item.id}.md`), body, 'utf8');
          files += 1;
        }
      }

      return ok({ path: dir, files });
    },

    backup(destFile) {
      if (destFile.trim() === '') return err('VALIDATION', 'A backup path is required.');
      mkdirSync(dirname(destFile), { recursive: true });
      rmSync(destFile, { force: true });
      try {
        db.exec(`VACUUM INTO '${destFile.replace(/'/g, "''")}'`);
      } catch (error) {
        return err('INTERNAL', 'Backup failed.', String(error));
      }
      return ok({ path: destFile });
    },
  };
}
