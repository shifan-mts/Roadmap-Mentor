import type { AppSettings, SettingsRepo } from '@rm/contracts';

import type { Db } from '../db';

const DEFAULTS: AppSettings = {
  provider: 'ollama',
  models: {},
  ollamaUrl: 'http://127.0.0.1:11434',
  reminder: { enabled: true, time: '09:00', eveningCheck: true, eveningTime: '20:00' },
  research: { enabled: true, stackexchange: true, hackernews: true, reddit: false },
  theme: 'system',
  autostart: false,
  hideToTrayOnClose: false,
  confirmBeforeCloudSend: true,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function merge(base: unknown, patch: unknown): unknown {
  if (!isRecord(base) || !isRecord(patch)) return patch === undefined ? base : patch;
  const result: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(patch)) {
    result[key] = merge(base[key], value);
  }
  return result;
}

export function createSettingsRepo(db: Db): SettingsRepo {
  function read(): AppSettings {
    const row = db.prepare("SELECT value_json FROM settings WHERE key = 'app'").get() as
      { value_json: string } | undefined;
    return row === undefined
      ? structuredClone(DEFAULTS)
      : (merge(DEFAULTS, JSON.parse(row.value_json)) as AppSettings);
  }

  function write(settings: AppSettings): void {
    db.prepare(
      `INSERT INTO settings (key, value_json) VALUES ('app', ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json`,
    ).run(JSON.stringify(settings));
  }

  return {
    get: read,

    patch(partial) {
      const next = merge(read(), partial) as AppSettings;
      write(next);
      return next;
    },
  };
}
