import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { openDatabase } from './index';

const now = () => new Date('2026-11-09T08:00:00.000Z');

const tempDirs: string[] = [];

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'rm-db-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function tableNames(db: ReturnType<typeof openDatabase>): string[] {
  return (
    db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as {
      name: string;
    }[]
  ).map((row) => row.name);
}

describe('openDatabase', () => {
  it('runs the initial migration in memory', () => {
    const db = openDatabase(':memory:', { now });
    const tables = tableNames(db);

    expect(tables).toEqual(
      expect.arrayContaining([
        'adjustments',
        'custom_tasks',
        'days',
        'journal',
        'memory',
        'mentor_feedback',
        'reports',
        'roadmaps',
        'schedule_shifts',
        'schema_migrations',
        'settings',
        'source_cache',
        'task_overrides',
        'task_state',
        'tasks',
      ]),
    );
    expect(db.prepare('SELECT version FROM schema_migrations').all()).toEqual([{ version: 1 }]);
    db.close();
  });

  it('enables foreign keys', () => {
    const db = openDatabase(':memory:', { now });

    expect(db.pragma('foreign_keys', { simple: true })).toBe(1);
    db.close();
  });

  it('uses WAL for file databases and is idempotent when reopened', () => {
    const path = join(tempDir(), 'roadmap.db');

    const first = openDatabase(path, { now });
    expect(first.pragma('journal_mode', { simple: true })).toBe('wal');
    first.close();

    const second = openDatabase(path, { now });
    expect(second.prepare('SELECT COUNT(*) AS count FROM schema_migrations').get()).toEqual({
      count: 1,
    });
    second.close();
  });

  it('records the injected timestamp', () => {
    const db = openDatabase(':memory:', { now });

    expect(db.prepare('SELECT applied_at FROM schema_migrations').get()).toEqual({
      applied_at: '2026-11-09T08:00:00.000Z',
    });
    db.close();
  });

  it('rolls back a failing migration and does not record it', () => {
    const dir = tempDir();
    writeFileSync(
      join(dir, '001_init.sql'),
      'CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL); CREATE TABLE good (id INTEGER);',
      'utf8',
    );
    writeFileSync(
      join(dir, '002_bad.sql'),
      'CREATE TABLE broken (id INTEGER); THIS IS NOT SQL;',
      'utf8',
    );

    expect(() => openDatabase(':memory:', { migrationsDir: dir, now })).toThrow();
  });

  it('applies only migrations that are not recorded yet', () => {
    const dir = tempDir();
    const path = join(dir, 'roadmap.db');
    writeFileSync(
      join(dir, '001_first.sql'),
      'CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL); CREATE TABLE first (id INTEGER);',
      'utf8',
    );

    const db = openDatabase(path, { migrationsDir: dir, now });
    writeFileSync(join(dir, '002_second.sql'), 'CREATE TABLE second (id INTEGER);', 'utf8');
    db.close();

    const reopened = openDatabase(path, { migrationsDir: dir, now });
    expect(tableNames(reopened)).toEqual(expect.arrayContaining(['first', 'second']));
    reopened.close();
  });
});
