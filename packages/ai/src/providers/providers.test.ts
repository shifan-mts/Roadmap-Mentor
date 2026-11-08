import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AiProvider, CompletionRequest } from '@rm/contracts';
import { OllamaProvider } from './ollama';
import { GeminiProvider } from './gemini';
import { OpenAIProvider } from './openai';
import { ClaudeProvider } from './claude';
import { CLOUD_TIMEOUT_MS, OLLAMA_TIMEOUT_MS, resolveModel } from './shared';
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

const request: CompletionRequest = {
  messages: [
    { role: 'system', content: 'System instruction' },
    { role: 'user', content: 'Hello' },
  ],
  json: true,
  temperature: 0.2,
  maxTokens: 123,
};

interface ProviderCase {
  name: string;
  timeoutMs: number;
  make: (fetchFn: FetchMock) => AiProvider;
}

const cases: ProviderCase[] = [
  {
    name: 'Ollama',
    timeoutMs: OLLAMA_TIMEOUT_MS,
    make: (fetchFn) =>
      new OllamaProvider(makeSettingsRepo({}, { ollama: 'test-model' }), asFetch(fetchFn)),
  },
  {
    name: 'Gemini',
    timeoutMs: CLOUD_TIMEOUT_MS,
    make: (fetchFn) =>
      new GeminiProvider(
        makeSettingsRepo({}, { gemini: 'test-model' }),
        makeSecretStore(allApiKeys()),
        asFetch(fetchFn),
      ),
  },
  {
    name: 'OpenAI',
    timeoutMs: CLOUD_TIMEOUT_MS,
    make: (fetchFn) =>
      new OpenAIProvider(
        makeSettingsRepo({}, { openai: 'test-model' }),
        makeSecretStore(allApiKeys()),
        asFetch(fetchFn),
      ),
  },
  {
    name: 'Claude',
    timeoutMs: CLOUD_TIMEOUT_MS,
    make: (fetchFn) =>
      new ClaudeProvider(
        makeSettingsRepo({}, { claude: 'test-model' }),
        makeSecretStore(allApiKeys()),
        asFetch(fetchFn),
      ),
  },
];

afterEach(() => {
  vi.useRealTimers();
});

describe.each(cases)('$name provider failures', ({ timeoutMs, make }) => {
  it.each([
    [401, 'Unauthorized', 'PROVIDER_AUTH'],
    [403, 'Forbidden', 'PROVIDER_AUTH'],
    [429, 'Too Many Requests', 'RATE_LIMITED'],
    [500, 'Server Error', 'PROVIDER_UNAVAILABLE'],
  ] as const)('maps HTTP %i to %s', async (status, statusText, code) => {
    const fetchFn = vi.fn().mockResolvedValue(response(status, statusText));
    const result = await make(fetchFn).complete(request);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe(code);
  });

  it('maps malformed JSON bodies to NETWORK', async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
      json: async () => {
        throw new SyntaxError('bad json');
      },
    } satisfies Partial<Response>);
    const result = await make(fetchFn).complete(request);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('NETWORK');
  });

  it('times out through the injected fetch signal', async () => {
    vi.useFakeTimers();
    const fetchFn = vi.fn((_url: string, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const error = new Error('aborted');
          error.name = 'AbortError';
          reject(error);
        });
      });
    });

    const pending = make(fetchFn).complete(request);
    await vi.advanceTimersByTimeAsync(timeoutMs);
    const result = await pending;

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.message).toContain('timed out');
  });

  it('maps connection refused to PROVIDER_UNAVAILABLE', async () => {
    const error = Object.assign(new TypeError('fetch failed'), {
      cause: { code: 'ECONNREFUSED' },
    });
    const fetchFn = vi.fn().mockRejectedValue(error);
    const result = await make(fetchFn).complete(request);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('PROVIDER_UNAVAILABLE');
  });
});

describe('provider request shapes', () => {
  it('Ollama sends the configured model, JSON format and messages', async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      jsonResponse({
        message: { content: '{"result":"ok"}' },
        prompt_eval_count: 10,
        eval_count: 5,
      }),
    );
    const provider = new OllamaProvider(
      makeSettingsRepo({}, { ollama: 'configured-ollama' }),
      asFetch(fetchFn),
    );

    const result = await provider.complete(request);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.text).toBe('{"result":"ok"}');
      expect(result.data.model).toBe('configured-ollama');
      expect(result.data.usage).toEqual({ inputTokens: 10, outputTokens: 5 });
    }

    const [url, init] = fetchFn.mock.calls[0];
    const body = JSON.parse(init.body as string);
    expect(url).toBe('http://127.0.0.1:11434/api/chat');
    expect(init.method).toBe('POST');
    expect(body.model).toBe('configured-ollama');
    expect(body.stream).toBe(false);
    expect(body.format).toBe('json');
    expect(body.messages).toEqual(request.messages);
    expect(body.options.temperature).toBe(0.2);
  });

  it('Gemini uses the header key, system instruction and JSON mime type', async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      jsonResponse({
        candidates: [{ content: { parts: [{ text: 'Gemini reply' }] } }],
        usageMetadata: { promptTokenCount: 15, candidatesTokenCount: 8 },
      }),
    );
    const provider = new GeminiProvider(
      makeSettingsRepo({}, { gemini: 'gemini-test' }),
      makeSecretStore(allApiKeys()),
      asFetch(fetchFn),
    );

    const result = await provider.complete(request);

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.text).toBe('Gemini reply');

    const [url, init] = fetchFn.mock.calls[0];
    const body = JSON.parse(init.body as string);
    expect(url).toContain('/models/gemini-test:generateContent');
    expect(init.headers['x-goog-api-key']).toBe('fake-gemini-key');
    expect(body.systemInstruction.parts[0].text).toBe('System instruction');
    expect(body.contents).toEqual([{ role: 'user', parts: [{ text: 'Hello' }] }]);
    expect(body.generationConfig.responseMimeType).toBe('application/json');
    expect(body.generationConfig.maxOutputTokens).toBe(123);
  });

  it('OpenAI sets bearer auth, JSON response format and max tokens', async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      jsonResponse({
        choices: [{ message: { content: 'OpenAI reply' } }],
        usage: { prompt_tokens: 20, completion_tokens: 4 },
      }),
    );
    const provider = new OpenAIProvider(
      makeSettingsRepo({}, { openai: 'openai-test' }),
      makeSecretStore(allApiKeys()),
      asFetch(fetchFn),
    );

    const result = await provider.complete(request);

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.text).toBe('OpenAI reply');

    const [url, init] = fetchFn.mock.calls[0];
    const body = JSON.parse(init.body as string);
    expect(url).toBe('https://api.openai.com/v1/chat/completions');
    expect(init.headers.Authorization).toBe('Bearer fake-openai-key');
    expect(body.model).toBe('openai-test');
    expect(body.messages).toEqual(request.messages);
    expect(body.response_format).toEqual({ type: 'json_object' });
    expect(body.max_tokens).toBe(123);
  });

  it('Claude extracts the system prompt and asks for JSON as an instruction', async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      jsonResponse({
        content: [{ type: 'text', text: 'Claude reply' }],
        usage: { input_tokens: 30, output_tokens: 6 },
      }),
    );
    const provider = new ClaudeProvider(
      makeSettingsRepo({}, { claude: 'claude-test' }),
      makeSecretStore(allApiKeys()),
      asFetch(fetchFn),
    );

    const result = await provider.complete(request);

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.text).toBe('Claude reply');

    const [url, init] = fetchFn.mock.calls[0];
    const body = JSON.parse(init.body as string);
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect(init.headers['x-api-key']).toBe('fake-claude-key');
    expect(init.headers['anthropic-version']).toBe('2023-06-01');
    expect(body.model).toBe('claude-test');
    expect(body.system).toContain('System instruction');
    expect(body.system).toContain('valid JSON');
    expect(body.messages).toEqual([{ role: 'user', content: 'Hello' }]);
    expect(body.max_tokens).toBe(123);
  });
});

describe('model selection and secrets', () => {
  it('uses the first listed model when settings has no model', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ models: [{ name: 'llama-auto' }] }))
      .mockResolvedValueOnce(jsonResponse({ message: { content: 'ok' } }));
    const provider = new OllamaProvider(makeSettingsRepo(), asFetch(fetchFn));

    const result = await provider.complete(request);

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.model).toBe('llama-auto');
    expect(fetchFn.mock.calls[0][0]).toContain('/api/tags');
  });

  it('fails clearly without a configured or listed model', async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse({ models: [] }));
    const provider = new OllamaProvider(makeSettingsRepo(), asFetch(fetchFn));

    const result = await provider.complete(request);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('PROVIDER_UNAVAILABLE');
      expect(result.error.message).toContain('listModels');
    }
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('resolveModel prefers settings and otherwise accepts a listed model', async () => {
    expect(await resolveModel('Test', 'manual', async () => ['auto'])).toEqual({
      ok: true,
      data: 'manual',
    });
    expect(await resolveModel('Test', undefined, async () => ['auto'])).toEqual({
      ok: true,
      data: 'auto',
    });
  });

  it('cloud providers reject calls when the keyring is unavailable', async () => {
    const fetchFn = vi.fn();
    const provider = new OpenAIProvider(
      makeSettingsRepo({}, { openai: 'test-model' }),
      makeSecretStore(allApiKeys(), false),
      asFetch(fetchFn),
    );

    expect(await provider.isConfigured()).toBe(false);
    const result = await provider.complete(request);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('SECRET_STORE_UNAVAILABLE');
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('reports missing API keys as PROVIDER_AUTH', async () => {
    const fetchFn = vi.fn();
    const provider = new ClaudeProvider(
      makeSettingsRepo({}, { claude: 'test-model' }),
      makeSecretStore({}),
      asFetch(fetchFn),
    );

    expect(await provider.isConfigured()).toBe(false);
    const result = await provider.complete(request);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('PROVIDER_AUTH');
  });
});
