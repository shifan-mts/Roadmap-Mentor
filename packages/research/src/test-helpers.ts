import type { AppSettings, Clock, SettingsRepo, Source, SourceCacheRepo } from '@rm/contracts';

export const baseSettings: AppSettings = {
  provider: 'ollama',
  models: {},
  ollamaUrl: 'http://127.0.0.1:11434',
  reminder: { enabled: false, time: '09:00', eveningCheck: false, eveningTime: '20:00' },
  research: { enabled: true, stackexchange: true, hackernews: true, reddit: false },
  theme: 'system',
  autostart: false,
  hideToTrayOnClose: false,
  confirmBeforeCloudSend: true,
};

export function makeSettings(research: Partial<AppSettings['research']> = {}): SettingsRepo {
  const settings: AppSettings = {
    ...baseSettings,
    research: { ...baseSettings.research, ...research },
  };
  return {
    get: () => settings,
    patch: (patch) => ({ ...settings, ...patch }),
  };
}

export function fixedClock(iso = '2026-11-08T12:00:00.000Z'): Clock {
  const now = new Date(iso);
  return {
    now: () => now,
    today: () => now.toISOString().slice(0, 10),
  };
}

export function jsonResponse(data: unknown): Response {
  return {
    ok: true,
    status: 200,
    statusText: 'OK',
    json: async () => data,
  } as Response;
}

export function makeSource(overrides: Partial<Source> = {}): Source {
  return {
    id: 'S1',
    url: 'https://example.com/question',
    title: 'Example question',
    site: 'stackoverflow',
    excerpt: 'A sufficiently detailed excerpt about the topic.',
    score: 10,
    answered: false,
    createdAt: '2026-10-01',
    ...overrides,
  };
}

export function makeCache(initial: Record<string, Source[]> = {}): SourceCacheRepo & {
  getCalls: number;
  putCalls: number;
} {
  const store = new Map(Object.entries(initial));
  const cache = {
    getCalls: 0,
    putCalls: 0,
    get: (key: string): Source[] | null => {
      cache.getCalls += 1;
      return store.get(key) ?? null;
    },
    put: (key: string, sources: Source[]): void => {
      cache.putCalls += 1;
      store.set(key, sources);
    },
  };
  return cache;
}
