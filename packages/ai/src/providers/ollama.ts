import type {
  AiProvider,
  CompletionRequest,
  CompletionResult,
  ProviderId,
  Result,
  SettingsRepo,
} from '@rm/contracts';
import {
  OLLAMA_PROBE_TIMEOUT_MS,
  OLLAMA_TIMEOUT_MS,
  fetchWithTimeout,
  mapHttpError,
  mapThrownError,
  resolveModel,
} from './shared';

interface OllamaModelsResponse {
  models?: Array<{ name?: string }>;
}

export class OllamaProvider implements AiProvider {
  readonly id: ProviderId = 'ollama';

  constructor(
    private settings: SettingsRepo,
    private fetchFn: typeof globalThis.fetch,
  ) {}

  async isConfigured(): Promise<boolean> {
    return true;
  }

  async probe(): Promise<{ reachable: boolean; models: string[] }> {
    const { ollamaUrl } = this.settings.get();
    try {
      const resp = await fetchWithTimeout(
        this.fetchFn,
        `${ollamaUrl}/api/tags`,
        {},
        OLLAMA_PROBE_TIMEOUT_MS,
      );
      if (!resp.ok) return { reachable: false, models: [] };
      const data = (await resp.json()) as OllamaModelsResponse;
      const models = (data.models ?? [])
        .map((model) => model.name)
        .filter((name): name is string => typeof name === 'string');
      return { reachable: true, models };
    } catch {
      return { reachable: false, models: [] };
    }
  }

  async listModels(): Promise<string[]> {
    return (await this.probe()).models;
  }

  async complete(req: CompletionRequest): Promise<Result<CompletionResult>> {
    const { ollamaUrl, models } = this.settings.get();
    const modelResult = await resolveModel('Ollama', models.ollama, () => this.listModels());
    if (!modelResult.ok) return { ok: false, error: modelResult.error };
    const model = modelResult.data;

    const body: Record<string, unknown> = {
      model,
      messages: req.messages,
      stream: false,
      options: {
        temperature: req.temperature ?? 0.7,
      },
    };

    if (req.json) body.format = 'json';

    try {
      const resp = await fetchWithTimeout(
        this.fetchFn,
        `${ollamaUrl}/api/chat`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: req.signal,
        },
        OLLAMA_TIMEOUT_MS,
      );

      if (!resp.ok) {
        return { ok: false, error: mapHttpError(resp.status, resp.statusText, 'Ollama') };
      }

      const data = (await resp.json()) as {
        message?: { content?: string };
        prompt_eval_count?: number;
        eval_count?: number;
      };

      return {
        ok: true,
        data: {
          text: data.message?.content ?? '',
          model,
          usage: {
            inputTokens: data.prompt_eval_count,
            outputTokens: data.eval_count,
          },
        },
      };
    } catch (err: unknown) {
      return { ok: false, error: mapThrownError(err, 'Ollama') };
    }
  }
}
