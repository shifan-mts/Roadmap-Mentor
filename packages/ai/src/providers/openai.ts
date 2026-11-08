import type {
  AiProvider,
  CompletionRequest,
  CompletionResult,
  ProviderId,
  Result,
  SecretStore,
  SettingsRepo,
} from '@rm/contracts';

export class OpenAIProvider implements AiProvider {
  readonly id: ProviderId = 'openai';

  constructor(
    private settings: SettingsRepo,
    private secretStore: SecretStore,
    private fetchFn: typeof globalThis.fetch,
  ) {}

  async isConfigured(): Promise<boolean> {
    const key = await this.secretStore.get('apikey:openai');
    return Boolean(key && key.trim().length > 0);
  }

  async listModels(): Promise<string[]> {
    const key = await this.secretStore.get('apikey:openai');
    if (!key) return [];
    try {
      const resp = await this.fetchFn('https://api.openai.com/v1/models', {
        headers: { Authorization: `Bearer ${key}` },
      });
      if (!resp.ok) return [];
      const data = (await resp.json()) as { data?: Array<{ id?: string }> };
      return (data.data || [])
        .map((m) => m.id)
        .filter((id): id is string => typeof id === 'string');
    } catch {
      return [];
    }
  }

  async complete(req: CompletionRequest): Promise<Result<CompletionResult>> {
    const key = await this.secretStore.get('apikey:openai');
    if (!key) {
      return {
        ok: false,
        error: { code: 'PROVIDER_AUTH', message: 'OpenAI API key not configured' },
      };
    }

    const { models } = this.settings.get();
    const model = models.openai || 'gpt-4o';

    const body: Record<string, unknown> = {
      model,
      messages: req.messages,
    };

    if (req.temperature !== undefined) {
      body.temperature = req.temperature;
    }

    if (req.maxTokens !== undefined) {
      body.max_tokens = req.maxTokens;
    }

    if (req.json) {
      body.response_format = { type: 'json_object' };
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 60000);
      if (req.signal) {
        req.signal.addEventListener('abort', () => controller.abort());
      }

      const resp = await this.fetchFn('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!resp.ok) {
        let code: 'PROVIDER_AUTH' | 'RATE_LIMITED' | 'PROVIDER_UNAVAILABLE' =
          'PROVIDER_UNAVAILABLE';
        if (resp.status === 401 || resp.status === 403) code = 'PROVIDER_AUTH';
        else if (resp.status === 429) code = 'RATE_LIMITED';
        return {
          ok: false,
          error: {
            code,
            message: `OpenAI error: ${resp.status} ${resp.statusText}`,
          },
        };
      }

      const data = (await resp.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };

      const text = data.choices?.[0]?.message?.content || '';

      return {
        ok: true,
        data: {
          text,
          model,
          usage: {
            inputTokens: data.usage?.prompt_tokens,
            outputTokens: data.usage?.completion_tokens,
          },
        },
      };
    } catch (err: unknown) {
      const errorObj = err as { name?: string; message?: string };
      if (errorObj.name === 'AbortError') {
        return {
          ok: false,
          error: { code: 'NETWORK', message: 'OpenAI request timed out' },
        };
      }
      return {
        ok: false,
        error: { code: 'NETWORK', message: errorObj.message || 'Unknown network error' },
      };
    }
  }
}
