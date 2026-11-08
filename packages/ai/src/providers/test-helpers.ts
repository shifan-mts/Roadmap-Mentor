import type { AppSettings, ProviderId, SecretStore, SettingsRepo } from '@rm/contracts';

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

export function makeSettingsRepo(
  overrides: Partial<AppSettings> = {},
  models: Partial<Record<ProviderId, string>> = {},
): SettingsRepo {
  let current: AppSettings = {
    ...baseSettings,
    ...overrides,
    models: { ...baseSettings.models, ...models },
  };

  return {
    get: () => current,
    patch: (patch) => {
      current = { ...current, ...patch };
      return current;
    },
  };
}

export function makeSecretStore(keys: Record<string, string> = {}, available = true): SecretStore {
  return {
    available: () => available,
    get: async (name) => keys[name] ?? null,
    set: async (name, value) => {
      keys[name] = value;
    },
    delete: async (name) => {
      delete keys[name];
    },
  };
}

export function allApiKeys(): Record<string, string> {
  return {
    'apikey:gemini': 'fake-gemini-key',
    'apikey:openai': 'fake-openai-key',
    'apikey:claude': 'fake-claude-key',
  };
}

export function response(status: number, statusText = ''): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText,
    json: async () => ({}),
  } as Response;
}

export function jsonResponse(data: unknown): Response {
  return {
    ok: true,
    status: 200,
    statusText: 'OK',
    json: async () => data,
  } as Response;
}
