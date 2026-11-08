import type {
  AiProvider,
  CompletionRequest,
  CompletionResult,
  ProviderId,
  Result,
  SecretStore,
  SettingsRepo,
} from '@rm/contracts';

export class ClaudeProvider implements AiProvider {
  readonly id: ProviderId = 'claude';

  constructor(
    private settings: SettingsRepo,
    private secretStore: SecretStore,
    private fetchFn: typeof globalThis.fetch,
  ) {}

  async isConfigured(): Promise<boolean> {
    const key = await this.secretStore.get('apikey:claude');
    return Boolean(key && key.trim().length > 0);
  }

  async listModels(): Promise<string[]> {
    return ['claude-3-5-sonnet-20241022', 'claude-3-5-haiku-20241022'];
  }

  async complete(req: CompletionRequest): Promise<Result<CompletionResult>> {
    const key = await this.secretStore.get('apikey:claude');
    if (!key) {
      return {
        ok: false,
        error: { code: 'PROVIDER_AUTH', message: 'Claude API key not configured' },
      };
    }

    const { models } = this.settings.get();
    const model = models.claude || 'claude-3-5-sonnet-20241022';

    let systemPrompt: string | undefined = undefined;
    const messages: Array<{ role: 'user' | 'assistant'; content: string }> = [];

    for (const msg of req.messages) {
      if (msg.role === 'system') {
        systemPrompt = msg.content;
      } else {
        messages.push({
          role: msg.role,
          content: msg.content,
        });
      }
    }

    const body: Record<string, unknown> = {
      model,
      messages,
      max_tokens: req.maxTokens ?? 4096,
    };

    if (systemPrompt) {
      body.system = systemPrompt;
    }

    if (req.temperature !== undefined) {
      body.temperature = req.temperature;
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 60000);
      if (req.signal) {
        req.signal.addEventListener('abort', () => controller.abort());
      }

      const resp = await this.fetchFn('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': key,
          'anthropic-version': '2023-06-01',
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
            message: `Claude error: ${resp.status} ${resp.statusText}`,
          },
        };
      }

      const data = (await resp.json()) as {
        content?: Array<{ type: string; text?: string }>;
        usage?: { input_tokens?: number; output_tokens?: number };
      };

      const text = data.content?.find((c) => c.type === 'text')?.text || '';

      return {
        ok: true,
        data: {
          text,
          model,
          usage: {
            inputTokens: data.usage?.input_tokens,
            outputTokens: data.usage?.output_tokens,
          },
        },
      };
    } catch (err: unknown) {
      const errorObj = err as { name?: string; message?: string };
      if (errorObj.name === 'AbortError') {
        return {
          ok: false,
          error: { code: 'NETWORK', message: 'Claude request timed out' },
        };
      }
      return {
        ok: false,
        error: { code: 'NETWORK', message: errorObj.message || 'Unknown network error' },
      };
    }
  }
}
