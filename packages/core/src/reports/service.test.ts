import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Clock, DailyReport, ErrorCode, Result } from '@rm/contracts';
import { afterEach, describe, expect, it } from 'vitest';

import { openDatabase } from '../db';
import { createJournalService } from '../journal/service';
import { createRoadmapService } from '../roadmap/service';
import { createTaskService } from '../tasks/service';
import { createReportService, type ReportService } from './service';

const FIXTURE = readFileSync(join(process.cwd(), '../../fixtures/roadmaps/valid-small.md'), 'utf8');
const temps: string[] = [];

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'rm-core-reports-'));
  temps.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function setup() {
  const state = { today: '2026-11-09' };
  const clock: Clock = {
    now: () => new Date(`${state.today}T08:00:00.000Z`),
    today: () => state.today,
  };
  const db = openDatabase(':memory:', { now: () => new Date(`${state.today}T08:00:00.000Z`) });
  createRoadmapService(db, clock).import(FIXTURE);
  const tasks = createTaskService(db, clock);
  const journal = createJournalService(db, clock);
  const reports: ReportService = createReportService(db, clock);
  return { db, state, clock, tasks, journal, reports };
}

function expectOk<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`Expected ok, got ${result.error.code}: ${result.error.message}`);
  return result.data;
}

function expectErr<T>(result: Result<T>, code: ErrorCode): void {
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error.code).toBe(code);
}

describe('build', () => {
  it('builds a daily report from state and journal', () => {
    const { tasks, journal, reports } = setup();
    tasks.setStatus('small-roadmap', 'D01-T01', 'done');
    tasks.setStatus('small-roadmap', 'D01-T02', 'skipped');
    journal.save('small-roadmap', {
      taskKey: 'D01-T01',
      howDone: 'installed with pnpm',
      actualMin: 35,
    });

    expect(expectOk(reports.build('small-roadmap', '2026-11-09'))).toEqual({
      v: 1,
      roadmapId: 'small-roadmap',
      date: '2026-11-09',
      day: 1,
      pctToday: 50,
      pctTotal: 14,
      streak: 1,
      done: [
        {
          key: 'D01-T01',
          title: 'Install the toolchain',
          how: 'installed with pnpm',
          actualMin: 35,
        },
      ],
      missed: [{ key: 'D01-T03', title: 'Write a first script' }],
      skipped: [{ key: 'D01-T02', title: 'Read the language basics' }],
      minutes: { estimated: 135, actual: 35 },
    });
  });

  it('applies overrides and excludes hidden tasks', () => {
    const { tasks, reports } = setup();
    tasks.override('small-roadmap', 'D01-T01', { title: 'Renamed', estimateMin: 5 });
    tasks.override('small-roadmap', 'D01-T02', { hidden: true });

    const report = expectOk(reports.build('small-roadmap', '2026-11-09'));
    expect(report.missed).toEqual([
      { key: 'D01-T01', title: 'Renamed' },
      { key: 'D01-T03', title: 'Write a first script' },
    ]);
    expect(report.minutes).toEqual({ estimated: 50 });
    expect(report.pctTotal).toBe(0);
  });

  it('handles a date with no roadmap day', () => {
    const { reports } = setup();
    const report = expectOk(reports.build('small-roadmap', '2026-11-13'));

    expect(report).toMatchObject({
      day: null,
      pctToday: 0,
      pctTotal: 0,
      streak: 0,
      done: [],
      missed: [],
      skipped: [],
      minutes: { estimated: 0 },
    });
  });

  it('rejects past dates and overwrites the same day', () => {
    const { state, db, tasks, reports } = setup();
    expectOk(reports.build('small-roadmap', '2026-11-09'));
    tasks.setStatus('small-roadmap', 'D01-T01', 'done');
    expectOk(reports.build('small-roadmap', '2026-11-09'));

    const rows = db
      .prepare("SELECT json FROM reports WHERE roadmap_id = 'small-roadmap'")
      .all() as { json: string }[];
    expect(rows).toHaveLength(1);
    expect((JSON.parse(rows[0]?.json ?? '{}') as DailyReport).done).toHaveLength(1);

    state.today = '2026-11-10';
    expectErr(reports.build('small-roadmap', '2026-11-09'), 'IMMUTABLE');
  });

  it('validates the date and roadmap', () => {
    const { reports } = setup();
    expectErr(reports.build('small-roadmap', '2026-13-01'), 'VALIDATION');
    expectErr(reports.build('missing', '2026-11-09'), 'NOT_FOUND');
  });
});

describe('render', () => {
  function goldenReport(): DailyReport {
    return {
      v: 1,
      roadmapId: 'small-roadmap',
      date: '2026-11-09',
      day: 1,
      pctToday: 50,
      pctTotal: 14,
      streak: 1,
      done: [
        {
          key: 'D01-T01',
          title: 'Install the toolchain',
          how: 'installed with pnpm',
          actualMin: 35,
        },
      ],
      missed: [{ key: 'D01-T03', title: 'Write a first script', why: 'no time' }],
      skipped: [{ key: 'D01-T02', title: 'Read the language basics' }],
      minutes: { estimated: 135, actual: 35 },
    };
  }

  it('renders markdown', () => {
    const { reports } = setup();
    expect(reports.render(goldenReport(), 'markdown')).toMatchSnapshot();
  });

  it('renders json', () => {
    const { reports } = setup();
    expect(reports.render(goldenReport(), 'json')).toMatchSnapshot();
  });

  it('renders compact and keeps it under 400 tokens', () => {
    const { reports } = setup();
    const compact = reports.render(goldenReport(), 'compact');
    expect(compact).toMatchSnapshot();
    expect(compact.length).toBeLessThanOrEqual(1600);
  });

  it('truncates long notes in compact output', () => {
    const { reports } = setup();
    const report = goldenReport();
    report.userNote = 'x'.repeat(5000);
    report.done[0] = {
      ...report.done[0]!,
      how: 'y'.repeat(5000),
    };

    const compact = reports.render(report, 'compact');
    expect(compact.length).toBeLessThanOrEqual(1600);
    expect(compact.endsWith('...')).toBe(true);
  });
});

describe('exportToFile', () => {
  it('writes markdown, json and compact files', () => {
    const { reports } = setup();
    const report = expectOk(reports.build('small-roadmap', '2026-11-09'));
    const dir = tempDir();

    const md = expectOk(reports.exportToFile('small-roadmap', '2026-11-09', 'markdown', dir));
    expect(md.path).toBe(join(dir, 'reports', '2026-11-09.md'));
    expect(readFileSync(md.path, 'utf8')).toBe(reports.render(report, 'markdown'));

    const json = expectOk(reports.exportToFile('small-roadmap', '2026-11-09', 'json', dir));
    expect(JSON.parse(readFileSync(json.path, 'utf8'))).toEqual(report);

    const compact = expectOk(reports.exportToFile('small-roadmap', '2026-11-09', 'compact', dir));
    expect(compact.path).toBe(join(dir, 'reports', '2026-11-09.txt'));
  });

  it('exports stored past reports but rejects missing ones', () => {
    const { state, reports } = setup();
    reports.build('small-roadmap', '2026-11-09');
    state.today = '2026-11-10';
    const dir = tempDir();

    const path = expectOk(
      reports.exportToFile('small-roadmap', '2026-11-09', 'markdown', dir),
    ).path;
    expect(readFileSync(path, 'utf8')).toContain('# Day 1');

    expectErr(reports.exportToFile('small-roadmap', '2026-11-08', 'markdown', dir), 'IMMUTABLE');
  });

  it('validates format, date and roadmap', () => {
    const { reports } = setup();
    const dir = tempDir();
    expectErr(
      reports.exportToFile('small-roadmap', '2026-11-09', 'pdf' as 'json', dir),
      'VALIDATION',
    );
    expectErr(reports.exportToFile('small-roadmap', 'soon', 'json', dir), 'VALIDATION');
    expectErr(reports.exportToFile('missing', '2026-11-09', 'json', dir), 'NOT_FOUND');
  });
});

describe('exportAll', () => {
  it('writes reports, roadmap, memory and mentor files', () => {
    const { db, state, reports } = setup();
    expectOk(reports.build('small-roadmap', '2026-11-09'));
    state.today = '2026-11-10';
    expectOk(reports.build('small-roadmap', '2026-11-10'));

    db.prepare(
      "INSERT INTO memory (roadmap_id, version, as_of_date, summary_md, created_at) VALUES ('small-roadmap', 1, '2026-11-09', 'steady progress', ?)",
    ).run('2026-11-09T08:00:00.000Z');
    db.prepare(
      "INSERT INTO mentor_feedback (roadmap_id, date, json, provider, model, created_at) VALUES ('small-roadmap', '2026-11-09', '{\"summary\":\"keep going\"}', 'ollama', 'llama3', ?)",
    ).run('2026-11-09T08:00:00.000Z');

    const dir = tempDir();
    const result = expectOk(reports.exportAll('small-roadmap', dir));

    expect(result.files).toBe(7);
    expect(readFileSync(join(dir, 'reports', '2026-11-09.md'), 'utf8')).toContain('# Day 1');
    expect(readFileSync(join(dir, 'reports', '2026-11-10.json'), 'utf8')).toContain(
      '"date": "2026-11-10"',
    );
    expect(readFileSync(join(dir, 'roadmap.md'), 'utf8')).toBe(FIXTURE);
    expect(readFileSync(join(dir, 'memory.md'), 'utf8')).toBe('steady progress');
    expect(readFileSync(join(dir, 'mentor', '2026-11-09-1.md'), 'utf8')).toContain('keep going');
  });

  it('returns NOT_FOUND for an unknown roadmap', () => {
    const { reports } = setup();
    expectErr(reports.exportAll('missing', tempDir()), 'NOT_FOUND');
  });
});

describe('backup', () => {
  it('creates a backup that opens with the data intact', () => {
    const { reports } = setup();
    const file = join(tempDir(), 'backup.db');

    expect(expectOk(reports.backup(file))).toEqual({ path: file });

    const copy = openDatabase(file, { now: () => new Date('2026-11-09T08:00:00.000Z') });
    const row = copy.prepare('SELECT COUNT(*) AS n FROM roadmaps').get() as { n: number };
    expect(row.n).toBe(1);
    copy.close();
  });

  it('overwrites an existing backup file and validates the path', () => {
    const { reports } = setup();
    const file = join(tempDir(), 'backup.db');

    expectOk(reports.backup(file));
    expectOk(reports.backup(file));
    expectErr(reports.backup('  '), 'VALIDATION');
  });
});
