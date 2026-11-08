import { describe, expect, it, vi } from 'vitest';
import { OllamaProvider } from './ollama';
import { GeminiProvider } from './gemini';
import { OpenAIProvider } from './openai';
import { ClaudeProvider } from './claude';
import { StandardProviderRegistry } from './registry';
import type { SettingsRepo, SecretStore } from '@rm/contracts';

const mockSettings: SettingsRepo = {
  get: () => ({
    provider: 'ollama',
    models: {},
    ollamaUrl: 'http://127.0.0.1:11434',
    reminder: { enabled: false, time: '09:00', eveningCheck: false, eveningTime: '20:00' },
    research: { enabled: true, stackexchange: true, hackernews: true, reddit: false },
    theme: 'system',
    autostart: false,
    hideToTrayOnClose: false,
    confirmBeforeCloudSend: true,
  }),
  patch: (p) => ({ ...mockSettings.get(), ...p }),
};

const mockSecretStore: SecretStore = {
  available: () => true,
  get: async (name) => {
    if (name === 'apikey:gemini') return 'fake-gemini-key';
    if (name === 'apikey:openai') return 'fake-openai-key';
    if (name === 'apikey:claude') return 'fake-claude-key';
    return null;
  },
  set: async () => {},
  delete: async () => {},
};

describe('AI Providers & Registry', () => {
  it('OllamaProvider success and json mode', async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        message: { content: '{"result":"ok"}' },
        prompt_eval_count: 10,
        eval_count: 5,
      }),
    });

    const provider = new OllamaProvider(mockSettings, fetchFn);
    const res = await provider.complete({
      messages: [
        { role: 'system', content: 'You are helpful' },
        { role: 'user', content: 'Hi' },
      ],
      json: true,
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.text).toBe('{"result":"ok"}');
      expect(res.data.usage?.inputTokens).toBe(10);
    }

    const calledBody = JSON.parse(fetchFn.mock.calls[0][1].body);
    expect(calledBody.format).toBe('json');
    expect(calledBody.messages.length).toBe(2);
  });

  it('GeminiProvider success with auth and system instruction', async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'Gemini reply' }] } }],
        usageMetadata: { promptTokenCount: 15, candidatesTokenCount: 8 },
      }),
    });

    const provider = new GeminiProvider(mockSettings, mockSecretStore, fetchFn);
    const res = await provider.complete({
      messages: [
        { role: 'system', content: 'System instruction' },
        { role: 'user', content: 'Hello' },
      ],
      json: true,
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.text).toBe('Gemini reply');
    }

    const [url, opts] = fetchFn.mock.calls[0];
    expect(url).not.toContain('x-goog-api-key=undefined');
    expect(opts.headers['x-goog-api-key']).toBe('fake-gemini-key');
    const body = JSON.parse(opts.body);
    expect(body.systemInstruction.parts[0].text).toBe('System instruction');
    expect(body.generationConfig.responseMimeType).toBe('application/json');
  });

  it('OpenAIProvider 401 error mapping to PROVIDER_AUTH', async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      statusText: 'Unauthorized',
    });

    const provider = new OpenAIProvider(mockSettings, mockSecretStore, fetchFn);
    const res = await provider.complete({
      messages: [{ role: 'user', content: 'Test' }],
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe('PROVIDER_AUTH');
    }
  });

  it('ClaudeProvider 429 error mapping to RATE_LIMITED', async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      statusText: 'Too Many Requests',
    });

    const provider = new ClaudeProvider(mockSettings, mockSecretStore, fetchFn);
    const res = await provider.complete({
      messages: [{ role: 'user', content: 'Test' }],
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe('RATE_LIMITED');
    }
  });

  it('StandardProviderRegistry status check', async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ models: [{ name: 'llama3' }] }),
    });

    const registry = new StandardProviderRegistry(mockSettings, mockSecretStore, fetchFn);
    const status = await registry.status();

    expect(status.ollama.configured).toBe(true);
    expect(status.gemini.configured).toBe(true);
    expect(status.openai.configured).toBe(true);
    expect(status.claude.configured).toBe(true);
  });
});
