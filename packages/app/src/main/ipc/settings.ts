import type { Core } from '@rm/core';
import type { AppSettings, ProviderRegistry } from '@rm/contracts';
import { wrapHandler, validateInput } from './handlers';
import { z } from 'zod';

const ProviderSchema = z.enum(['ollama', 'gemini', 'openai', 'claude']);
const NonOllamaProviderSchema = z.enum(['gemini', 'openai', 'claude']);
const PatchSchema = z.object({
  activeRoadmapId: z.string().optional(),
  provider: ProviderSchema.optional(),
  models: z.record(z.string()).optional(),
  ollamaUrl: z.string().optional(),
  reminder: z
    .object({
      enabled: z.boolean().optional(),
      time: z.string().optional(),
      eveningCheck: z.boolean().optional(),
      eveningTime: z.string().optional(),
    })
    .optional(),
  research: z
    .object({
      enabled: z.boolean().optional(),
      stackexchange: z.boolean().optional(),
      hackernews: z.boolean().optional(),
      reddit: z.boolean().optional(),
    })
    .optional(),
  theme: z.enum(['system', 'light', 'dark']).optional(),
  autostart: z.boolean().optional(),
  hideToTrayOnClose: z.boolean().optional(),
  confirmBeforeCloudSend: z.boolean().optional(),
});

export function makeSettingsHandlers(
  core: Core,
  secretStore: {
    available: () => boolean;
    set: (n: string, v: string) => Promise<void>;
    delete: (n: string) => Promise<void>;
  },
  registry: ProviderRegistry,
  onSettingsChange?: (settings: AppSettings) => void,
) {
  return {
    get: wrapHandler(async () => core.repos.settings.get()),
    patch: wrapHandler(async (p: unknown) => {
      const parsed = validateInput(PatchSchema, p);
      if (!parsed.ok) return parsed;
      const existing = core.repos.settings.get();
      const merged: Partial<AppSettings> = { ...parsed.data } as Partial<AppSettings>;
      if (parsed.data.reminder) {
        merged.reminder = {
          ...existing.reminder,
          ...parsed.data.reminder,
        } as AppSettings['reminder'];
      }
      if (parsed.data.research) {
        merged.research = {
          ...existing.research,
          ...parsed.data.research,
        } as AppSettings['research'];
      }
      const next = core.repos.settings.patch(merged);
      onSettingsChange?.(next);
      return next;
    }),
    setApiKey: wrapHandler(async (provider: unknown, key: unknown) => {
      const p = validateInput(NonOllamaProviderSchema, provider);
      if (!p.ok) return p;
      const k = validateInput(z.string().min(1), key);
      if (!k.ok) return k;
      if (!secretStore.available()) {
        return {
          ok: false,
          error: {
            code: 'SECRET_STORE_UNAVAILABLE',
            message: 'OS keyring unavailable; API key cannot be stored.',
          },
        };
      }
      // Providers read keys from `apikey:<id>` (see packages/ai providers), so the
      // same lower-case name must be used when storing and deleting.
      await secretStore.set(`apikey:${p.data}`, k.data);
      return { ok: true, data: undefined };
    }),
    clearApiKey: wrapHandler(async (provider: unknown) => {
      const p = validateInput(NonOllamaProviderSchema, provider);
      if (!p.ok) return p;
      if (!secretStore.available()) {
        return {
          ok: false,
          error: { code: 'SECRET_STORE_UNAVAILABLE', message: 'OS keyring unavailable.' },
        };
      }
      await secretStore.delete(`apikey:${p.data}`);
      return { ok: true, data: undefined };
    }),
    providerStatus: wrapHandler(async () => registry.status()),
    listModels: wrapHandler(async (provider: unknown) => {
      const p = validateInput(ProviderSchema, provider);
      if (!p.ok) return p;
      return registry.get(p.data).listModels();
    }),
  };
}

export type SettingsHandlers = ReturnType<typeof makeSettingsHandlers>;
