import type { Clock, MentorFeedback } from '@rm/contracts';
import { describe, expect, it } from 'vitest';

import { openDatabase } from '../db';
import { CoreError } from './error';
import { createMentorRepo } from './mentorRepo';

function feedback(date: string, adjustmentIds: string[] = []): MentorFeedback {
  return {
    v: 1,
    roadmapId: 'sample',
    date,
    summary: 'summary',
    wins: ['win'],
    gaps: [],
    advice: [],
    tomorrow: {
      focus: 'focus',
      adjustments: adjustmentIds.map((id) => ({
        id,
        text: `text ${id}`,
        kind: 'focus',
        status: 'proposed',
      })),
    },
    memoryUpdate: 'memory',
    sources: [],
    provider: 'ollama',
    model: 'llama3',
    promptVersion: '1',
    createdAt: '2026-11-09T08:00:00.000Z',
  };
}

function setup() {
  const state = { today: '2026-11-09' };
  const clock: Clock = {
    now: () => new Date(`${state.today}T08:00:00.000Z`),
    today: () => state.today,
  };
  const db = openDatabase(':memory:', { now: () => new Date(`${state.today}T08:00:00.000Z`) });
  return { db, state, repo: createMentorRepo(db, clock) };
}

describe('MentorRepo feedback', () => {
  it('saves feedback and reads it back with an id', () => {
    const { repo } = setup();
    expect(repo.saveFeedback(feedback('2026-11-09'))).toBe(1);

    expect(repo.getForDate('sample', '2026-11-09')).toMatchObject({
      id: 1,
      roadmapId: 'sample',
      provider: 'ollama',
      model: 'llama3',
      createdAt: '2026-11-09T08:00:00.000Z',
    });
    expect(repo.getForDate('sample', '2026-11-10')).toBeNull();
  });

  it('returns the latest feedback for a date and supports recent', () => {
    const { state, repo } = setup();
    repo.saveFeedback(feedback('2026-11-09'));
    repo.saveFeedback(feedback('2026-11-09'));
    state.today = '2026-11-10';
    repo.saveFeedback(feedback('2026-11-10'));

    expect(repo.getForDate('sample', '2026-11-09')?.id).toBe(2);
    expect(repo.recent('sample', 2).map((item) => item.id)).toEqual([3, 2]);
    expect(repo.recent('sample', 5, '2026-11-10').map((item) => item.id)).toEqual([2, 1]);
  });

  it('persists adjustment decisions', () => {
    const { repo } = setup();
    repo.saveFeedback(feedback('2026-11-09', ['A1', 'A2']));

    repo.setAdjustmentStatus('A1', 'accepted');
    repo.setAdjustmentStatus('A2', 'rejected');

    const stored = repo.getForDate('sample', '2026-11-09');
    expect(stored?.tomorrow.adjustments.map((item) => item.status)).toEqual([
      'accepted',
      'rejected',
    ]);
  });

  it('rejects invalid or unknown adjustment decisions', () => {
    const { repo } = setup();
    repo.saveFeedback(feedback('2026-11-09', ['A1']));

    expect(() => repo.setAdjustmentStatus('A1', 'proposed' as 'accepted')).toThrow(CoreError);
    try {
      repo.setAdjustmentStatus('A1', 'proposed' as 'accepted');
    } catch (error) {
      expect((error as CoreError).code).toBe('VALIDATION');
    }

    try {
      repo.setAdjustmentStatus('A9', 'accepted');
    } catch (error) {
      expect((error as CoreError).code).toBe('NOT_FOUND');
    }
  });

  it('does not modify reports, journal or task state', () => {
    const { db, repo } = setup();
    db.prepare(
      "INSERT INTO reports (roadmap_id, date, json, created_at) VALUES ('sample', '2026-11-09', '{}', 'x')",
    ).run();
    db.prepare(
      "INSERT INTO journal (roadmap_id, task_key, updated_at) VALUES ('sample', 'D01-T01', 'x')",
    ).run();
    db.prepare(
      "INSERT INTO task_state (roadmap_id, task_key, status, updated_at) VALUES ('sample', 'D01-T01', 'done', 'x')",
    ).run();

    repo.saveFeedback(feedback('2026-11-09', ['A1']));
    repo.setAdjustmentStatus('A1', 'accepted');

    const count = (table: string): number =>
      (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;
    expect(count('reports')).toBe(1);
    expect(count('journal')).toBe(1);
    expect(
      (
        db.prepare("SELECT status FROM task_state WHERE task_key = 'D01-T01'").get() as {
          status: string;
        }
      ).status,
    ).toBe('done');
  });
});

describe('MentorRepo memory', () => {
  it('auto-increments versions and returns the latest', () => {
    const { state, repo } = setup();
    expect(repo.latestMemory('sample')).toBeNull();

    expect(
      repo.saveMemory({ roadmapId: 'sample', asOfDate: '2026-11-09', summaryMd: 'one' }),
    ).toMatchObject({ version: 1, summaryMd: 'one', createdAt: '2026-11-09T08:00:00.000Z' });

    state.today = '2026-11-10';
    repo.saveMemory({ roadmapId: 'sample', asOfDate: '2026-11-10', summaryMd: 'two' });
    const third = repo.saveMemory({
      roadmapId: 'sample',
      asOfDate: '2026-11-10',
      summaryMd: 'three',
    });

    expect(third.version).toBe(3);
    expect(repo.latestMemory('sample')).toMatchObject({ version: 3, summaryMd: 'three' });
    expect(repo.latestMemory('other')).toBeNull();
  });
});
