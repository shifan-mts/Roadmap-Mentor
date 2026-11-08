import type { Clock, Source, SourceCacheRepo } from '@rm/contracts';

import type { Db } from '../db';

export function createSourceCacheRepo(db: Db, clock: Clock): SourceCacheRepo {
  return {
    get(key, maxAgeMs) {
      const row = db.prepare('SELECT json, fetched_at FROM source_cache WHERE key = ?').get(key) as
        { json: string; fetched_at: string } | undefined;
      if (row === undefined) return null;
      const fetchedAt = Date.parse(row.fetched_at);
      if (Number.isNaN(fetchedAt)) return null;
      if (clock.now().getTime() - fetchedAt > maxAgeMs) return null;
      return JSON.parse(row.json) as Source[];
    },

    put(key, sources) {
      db.prepare(
        `INSERT INTO source_cache (key, json, fetched_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET json = excluded.json, fetched_at = excluded.fetched_at`,
      ).run(key, JSON.stringify(sources), clock.now().toISOString());
    },
  };
}
