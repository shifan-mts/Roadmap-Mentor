import type { AppApi, AppSettings, ProviderId } from '@rm/contracts';

import type { MockState } from './state';
import { fail, ok } from './util';

const MODELS: Record<ProviderId, string[]> = {
  ollama: ['llama3.1:8b', 'qwen2.5:7b', 'mistral:7b'],
  gemini: ['gemini-2.0-flash', 'gemini-2.5-pro'],
  openai: ['gpt-4o-mini', 'gpt-4.1-mini'],
  claude: ['claude-3-5-haiku-latest', 'claude-sonnet-4-5'],
};

function mergeSettings(current: AppSettings, patch: Partial<AppSettings>): AppSettings {
  return {
    ...current,
    ...patch,
    reminder: patch.reminder ? { ...current.reminder, ...patch.reminder } : current.reminder,
    research: patch.research ? { ...current.research, ...patch.research } : current.research,
    models: patch.models ? { ...current.models, ...patch.models } : current.models,
  };
}

export function createSettingsApi(state: MockState): AppApi['settings'] {
  return {
    async get() {
      return ok(state.settings);
    },
    async patch(patch) {
      state.settings = mergeSettings(state.settings, patch);
      return ok(state.settings);
    },
    async setApiKey(provider, key) {
      if (!key.trim()) return fail('VALIDATION', 'API key is empty');
      state.apiKeys.add(provider);
      return ok(undefined);
    },
    async clearApiKey(provider) {
      state.apiKeys.delete(provider);
      return ok(undefined);
    },
    async providerStatus() {
      return ok({
        ollama: { configured: true, reachable: true, message: 'Local runtime detected' },
        gemini: { configured: state.apiKeys.has('gemini') },
        openai: { configured: state.apiKeys.has('openai') },
        claude: { configured: state.apiKeys.has('claude') },
      });
    },
    async listModels(provider) {
      return ok(MODELS[provider]);
    },
  };
}

export function createSystemApi(): AppApi['system'] {
  return {
    async pickMarkdownFile() {
      // A browser has no native file dialog; pages also accept pasted Markdown.
      return ok(null);
    },
    async openExternal(url) {
      let parsed: URL;
      try {
        parsed = new URL(url);
      } catch {
        return fail('VALIDATION', 'Not a valid URL');
      }
      if (parsed.protocol !== 'https:') return fail('VALIDATION', 'Only https links can be opened');
      if (typeof window !== 'undefined') window.open(parsed.toString(), '_blank', 'noopener');
      return ok(undefined);
    },
    async revealInFolder() {
      return ok(undefined);
    },
    async appInfo() {
      return ok({
        version: '0.1.0-mock',
        dataDir: 'Roadmap Mentor',
        secretStoreAvailable: true,
      });
    },
  };
}

export { MODELS };
