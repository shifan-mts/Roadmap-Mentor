import type {
  AiProvider,
  CompletionRequest,
  CompletionResult,
  ProviderId,
  Result,
  SettingsRepo,
} from '@rm/contracts';

export class OllamaProvider implements AiProvider {
  readonly id: ProviderId = 'ollama';

  constructor(
    private settings: SettingsRepo,
    private fetchFn: typeof globalThis.fetch,
  ) {}

  async isConfigured(): Promise<boolean> {
    return true;
  }

  async listModels(): Promise<string[]> {
    const { ollamaUrl } = this.settings.get();
    try {
      const resp = await this.fetchFn(`${ollamaUrl}/api/tags`);
      if (!resp.ok) return [];
      const data = (await resp.json()) as { models?: Array<{ name?: string }> };
      return (data.models ?? [])
        .map((m) => m.name)
        .filter((name): name is string => typeof name === 'string');
    } catch {
      return [];
    }
  }

  async complete(req: CompletionRequest): Promise<Result<CompletionResult>> {
    const { ollamaUrl, models } = this.settings.get();
    const model = models.ollama || 'llama3';

    const body: Record<string, unknown> = {
      model,
      messages: req.messages,
      stream: false,
      options: {
        temperature: req.temperature ?? 0.7,
      },
    };

    if (req.json) {
      body.format = 'json';
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 120000); // Ollama 120s
      if (req.signal) {
        req.signal.addEventListener('abort', () => controller.abort());
      }

      const resp = await this.fetchFn(`${ollamaUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!resp.ok) {
        return {
          ok: false,
          error: {
            code: resp.status === 429 ? 'RATE_LIMITED' : 'PROVIDER_UNAVAILABLE',
            message: `Ollama error: ${resp.status} ${resp.statusText}`,
          },
        };
      }

      const data = (await resp.json()) as {
        message?: { content?: string };
        prompt_eval_count?: number;
        eval_count?: number;
      };

      const text = data.message?.content ?? '';

      return {
        ok: true,
        data: {
          text,
          model,
          usage: {
            inputTokens: data.prompt_eval_count,
            outputTokens: data.eval_count,
          },
        },
      };
    } catch (err: unknown) {
      const errorObj = err as { name?: string; message?: string };
      if (errorObj.name === 'AbortError') {
        return {
          ok: false,
          error: { code: 'NETWORK', message: 'Ollama request timed out' },
        };
      }
      return {
        ok: false,
        error: { code: 'NETWORK', message: errorObj.message || 'Unknown network error' },
      };
    }
  }
}
