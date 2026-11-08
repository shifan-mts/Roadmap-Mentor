import type { Clock, MentorFeedback, MemorySummary, MentorRepo, ProviderId } from '@rm/contracts';

import type { Db } from '../db';
import { CoreError } from './error';

interface FeedbackRow {
  id: number;
  json: string;
  provider: string;
  model: string;
  created_at: string;
}

interface MemoryRow {
  roadmap_id: string;
  version: number;
  as_of_date: string;
  summary_md: string;
  created_at: string;
}

export function createMentorRepo(db: Db, clock: Clock): MentorRepo {
  function read(row: FeedbackRow): MentorFeedback {
    const feedback = JSON.parse(row.json) as MentorFeedback;
    const statuses = db
      .prepare('SELECT id, status FROM adjustments WHERE feedback_id = ? ORDER BY rowid')
      .all(row.id) as {
      id: string;
      status: MentorFeedback['tomorrow']['adjustments'][number]['status'];
    }[];
    const byId = new Map(statuses.map((item) => [item.id, item.status]));

    return {
      ...feedback,
      id: row.id,
      provider: row.provider as ProviderId,
      model: row.model,
      createdAt: row.created_at,
      tomorrow: {
        ...feedback.tomorrow,
        adjustments: feedback.tomorrow.adjustments.map((adjustment) =>
          byId.has(adjustment.id)
            ? { ...adjustment, status: byId.get(adjustment.id)! }
            : adjustment,
        ),
      },
    };
  }

  function memory(row: MemoryRow): MemorySummary {
    return {
      roadmapId: row.roadmap_id,
      version: row.version,
      asOfDate: row.as_of_date,
      summaryMd: row.summary_md,
      createdAt: row.created_at,
    };
  }

  return {
    saveFeedback(feedback) {
      const now = clock.now().toISOString();
      return db.transaction(() => {
        const info = db
          .prepare(
            `INSERT INTO mentor_feedback (roadmap_id, date, json, provider, model, created_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
          )
          .run(
            feedback.roadmapId,
            feedback.date,
            JSON.stringify(feedback),
            feedback.provider,
            feedback.model,
            feedback.createdAt ?? now,
          );
        const id = Number(info.lastInsertRowid);

        const upsert = db.prepare(
          `INSERT INTO adjustments (id, feedback_id, text, kind, status, decided_at)
           VALUES (?, ?, ?, ?, 'proposed', NULL)
           ON CONFLICT(id) DO UPDATE SET
             feedback_id = excluded.feedback_id, text = excluded.text,
             kind = excluded.kind, status = 'proposed', decided_at = NULL`,
        );
        for (const adjustment of feedback.tomorrow.adjustments) {
          upsert.run(adjustment.id, id, adjustment.text, adjustment.kind);
        }
        return id;
      })();
    },

    getForDate(roadmapId, date) {
      const row = db
        .prepare(
          `SELECT id, json, provider, model, created_at FROM mentor_feedback
           WHERE roadmap_id = ? AND date = ? ORDER BY id DESC LIMIT 1`,
        )
        .get(roadmapId, date) as FeedbackRow | undefined;
      return row === undefined ? null : read(row);
    },

    recent(roadmapId, n, before) {
      const sql = `SELECT id, json, provider, model, created_at FROM mentor_feedback
                   WHERE roadmap_id = ?${before === undefined ? '' : ' AND date < ?'}
                   ORDER BY date DESC, id DESC LIMIT ?`;
      const params: (string | number)[] =
        before === undefined ? [roadmapId, n] : [roadmapId, before, n];
      return (db.prepare(sql).all(...params) as FeedbackRow[]).map(read);
    },

    setAdjustmentStatus(adjustmentId, status) {
      if (status !== 'accepted' && status !== 'rejected') {
        throw new CoreError('VALIDATION', `Unknown adjustment status: ${String(status)}.`);
      }
      const result = db
        .prepare('UPDATE adjustments SET status = ?, decided_at = ? WHERE id = ?')
        .run(status, clock.now().toISOString(), adjustmentId);
      if (result.changes === 0) {
        throw new CoreError('NOT_FOUND', `Adjustment ${adjustmentId} was not found.`);
      }
    },

    latestMemory(roadmapId) {
      const row = db
        .prepare('SELECT * FROM memory WHERE roadmap_id = ? ORDER BY version DESC LIMIT 1')
        .get(roadmapId) as MemoryRow | undefined;
      return row === undefined ? null : memory(row);
    },

    saveMemory(input) {
      const now = clock.now().toISOString();
      return db.transaction(() => {
        const next = db
          .prepare(
            'SELECT COALESCE(MAX(version), 0) + 1 AS version FROM memory WHERE roadmap_id = ?',
          )
          .get(input.roadmapId) as { version: number };
        db.prepare(
          `INSERT INTO memory (roadmap_id, version, as_of_date, summary_md, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        ).run(input.roadmapId, next.version, input.asOfDate, input.summaryMd, now);
        return {
          roadmapId: input.roadmapId,
          version: next.version,
          asOfDate: input.asOfDate,
          summaryMd: input.summaryMd,
          createdAt: now,
        };
      })();
    },
  };
}
