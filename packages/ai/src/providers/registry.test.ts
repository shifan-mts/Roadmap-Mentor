import { describe, expect, it, vi } from 'vitest';
import { StandardProviderRegistry } from './registry';
import {
  allApiKeys,
  jsonResponse,
  makeSecretStore,
  makeSettingsRepo,
  response,
} from './test-helpers';

type FetchMock = ReturnType<typeof vi.fn>;

const asFetch = (fetchFn: FetchMock): typeof globalThis.fetch =>
  fetchFn as unknown as typeof globalThis.fetch;

describe('StandardProviderRegistry', () => {
  it('reports Ollama reachability and configured cloud providers', async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse({ models: [{ name: 'llama3' }] }));
    const registry = new StandardProviderRegistry(
      makeSettingsRepo(),
      makeSecretStore(allApiKeys()),
      asFetch(fetchFn),
    );

    const status = await registry.status();

    expect(status.ollama).toEqual({ configured: true, reachable: true, message: undefined });
    expect(status.gemini).toEqual({ configured: true });
    expect(status.openai).toEqual({ configured: true });
    expect(status.claude).toEqual({ configured: true });
    expect(fetchFn.mock.calls[0][0]).toBe('http://127.0.0.1:11434/api/tags');
  });

  it('keeps Ollama reachable but warns when no models are installed', async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse({ models: [] }));
    const registry = new StandardProviderRegistry(
      makeSettingsRepo(),
      makeSecretStore(allApiKeys()),
      asFetch(fetchFn),
    );

    const status = await registry.status();

    expect(status.ollama.reachable).toBe(true);
    expect(status.ollama.message).toContain('no models');
  });

  it('reports Ollama unreachable without blocking cloud providers', async () => {
    const fetchFn = vi.fn().mockRejectedValue(new TypeError('fetch failed'));
    const registry = new StandardProviderRegistry(
      makeSettingsRepo(),
      makeSecretStore(allApiKeys()),
      asFetch(fetchFn),
    );

    const status = await registry.status();

    expect(status.ollama).toEqual({
      configured: true,
      reachable: false,
      message: 'Ollama is not reachable',
    });
    expect(status.gemini.configured).toBe(true);
  });

  it('reports missing keys as not configured', async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse({ models: [{ name: 'llama3' }] }));
    const registry = new StandardProviderRegistry(
      makeSettingsRepo(),
      makeSecretStore({ 'apikey:gemini': 'only-gemini' }),
      asFetch(fetchFn),
    );

    const status = await registry.status();

    expect(status.gemini.configured).toBe(true);
    expect(status.openai.configured).toBe(false);
    expect(status.claude.configured).toBe(false);
  });

  it('refuses to report cloud providers when the keyring is unavailable', async () => {
    const fetchFn = vi.fn().mockResolvedValue(response(500));
    const registry = new StandardProviderRegistry(
      makeSettingsRepo(),
      makeSecretStore(allApiKeys(), false),
      asFetch(fetchFn),
    );

    const status = await registry.status();

    expect(status.gemini.configured).toBe(false);
    expect(status.openai.configured).toBe(false);
    expect(status.claude.configured).toBe(false);
    expect(status.gemini.message).toContain('keyring');
  });

  it('returns each provider by id', () => {
    const fetchFn = vi.fn();
    const registry = new StandardProviderRegistry(
      makeSettingsRepo(),
      makeSecretStore(allApiKeys()),
      asFetch(fetchFn),
    );

    expect(registry.get('ollama').id).toBe('ollama');
    expect(registry.get('gemini').id).toBe('gemini');
    expect(registry.get('openai').id).toBe('openai');
    expect(registry.get('claude').id).toBe('claude');
  });
});
