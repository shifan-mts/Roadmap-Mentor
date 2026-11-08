import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import Database from 'better-sqlite3';

export type Db = Database.Database;

export interface OpenDatabaseOptions {
  migrationsDir?: string;
  now?: () => Date;
}

const defaultMigrationsDir = fileURLToPath(new URL('./migrations/', import.meta.url));

function applyMigrations(db: Db, migrationsDir: string, now: () => Date): void {
  const trackingTableExists = Boolean(
    db
      .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'schema_migrations'")
      .get(),
  );
  const appliedRows = trackingTableExists
    ? (db.prepare('SELECT version FROM schema_migrations').all() as { version: number }[])
    : [];
  const applied = new Set(appliedRows.map((row) => row.version));

  const files = readdirSync(migrationsDir)
    .filter((file) => /^\d+_.+\.sql$/.test(file))
    .sort();

  for (const file of files) {
    const version = Number(file.split('_')[0]);
    if (applied.has(version)) continue;

    const sql = readFileSync(join(migrationsDir, file), 'utf8');
    const run = db.transaction(() => {
      db.exec(sql);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
        version,
        now().toISOString(),
      );
    });
    run();
  }
}

export function openDatabase(path: string, options: OpenDatabaseOptions = {}): Db {
  const db = new Database(path);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  applyMigrations(
    db,
    options.migrationsDir ?? defaultMigrationsDir,
    options.now ?? (() => new Date()),
  );
  return db;
}
