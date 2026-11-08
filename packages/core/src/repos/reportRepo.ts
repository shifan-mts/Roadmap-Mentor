import type { Clock, DailyReport, ISODate, ReportRepo } from '@rm/contracts';

import type { Db } from '../db';
import { CoreError } from './error';

export function createReportRepo(db: Db, clock: Clock): ReportRepo {
  function parse(json: string): DailyReport {
    return JSON.parse(json) as DailyReport;
  }

  return {
    get(roadmapId, date) {
      const found = db
        .prepare('SELECT json FROM reports WHERE roadmap_id = ? AND date = ?')
        .get(roadmapId, date) as { json: string } | undefined;
      return found === undefined ? null : parse(found.json);
    },

    save(report: DailyReport) {
      if (report.date < clock.today()) {
        throw new CoreError('IMMUTABLE', `Report ${report.date} is in the past.`);
      }
      db.prepare(
        `INSERT INTO reports (roadmap_id, date, json, created_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(roadmap_id, date) DO UPDATE SET
           json = excluded.json, created_at = excluded.created_at`,
      ).run(report.roadmapId, report.date, JSON.stringify(report), clock.now().toISOString());
    },

    recent(roadmapId, n, before) {
      const sql = `SELECT date, json FROM reports
                   WHERE roadmap_id = ?${before === undefined ? '' : ' AND date < ?'}
                   ORDER BY date DESC LIMIT ?`;
      const params: (string | number)[] =
        before === undefined ? [roadmapId, n] : [roadmapId, before, n];
      const rows = db.prepare(sql).all(...params) as { date: ISODate; json: string }[];
      return rows.map((item) => parse(item.json));
    },
  };
}
