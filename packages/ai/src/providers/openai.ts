import type {
  AiProvider,
  CompletionRequest,
  CompletionResult,
  ProviderId,
  Result,
  SecretStore,
  SettingsRepo,
} from '@rm/contracts';
import {
  CLOUD_TIMEOUT_MS,
  fetchWithTimeout,
  mapHttpError,
  mapThrownError,
  readApiKey,
  resolveModel,
} from './shared';

export class OpenAIProvider implements AiProvider {
  readonly id: ProviderId = 'openai';

  constructor(
    private settings: SettingsRepo,
    private secretStore: SecretStore,
    private fetchFn: typeof globalThis.fetch,
  ) {}

  async isConfigured(): Promise<boolean> {
    return (await readApiKey(this.secretStore, 'apikey:openai', 'OpenAI')).ok;
  }

  async listModels(): Promise<string[]> {
    const key = await readApiKey(this.secretStore, 'apikey:openai', 'OpenAI');
    if (!key.ok) return [];

    try {
      const resp = await fetchWithTimeout(
        this.fetchFn,
        'https://api.openai.com/v1/models',
        { headers: { Authorization: `Bearer ${key.data}` } },
        CLOUD_TIMEOUT_MS,
      );
      if (!resp.ok) return [];
      const data = (await resp.json()) as { data?: Array<{ id?: string }> };
      return (data.data ?? [])
        .map((model) => model.id)
        .filter((id): id is string => typeof id === 'string');
    } catch {
      return [];
    }
  }

  async complete(req: CompletionRequest): Promise<Result<CompletionResult>> {
    const key = await readApiKey(this.secretStore, 'apikey:openai', 'OpenAI');
    if (!key.ok) return { ok: false, error: key.error };

    const { models } = this.settings.get();
    const modelResult = await resolveModel('OpenAI', models.openai, () => this.listModels());
    if (!modelResult.ok) return { ok: false, error: modelResult.error };

    const body: Record<string, unknown> = {
      model: modelResult.data,
      messages: req.messages,
    };

    if (req.temperature !== undefined) body.temperature = req.temperature;
    if (req.maxTokens !== undefined) body.max_tokens = req.maxTokens;
    if (req.json) body.response_format = { type: 'json_object' };

    try {
      const resp = await fetchWithTimeout(
        this.fetchFn,
        'https://api.openai.com/v1/chat/completions',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${key.data}`,
          },
          body: JSON.stringify(body),
          signal: req.signal,
        },
        CLOUD_TIMEOUT_MS,
      );

      if (!resp.ok) {
        return { ok: false, error: mapHttpError(resp.status, resp.statusText, 'OpenAI') };
      }

      const data = (await resp.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };

      return {
        ok: true,
        data: {
          text: data.choices?.[0]?.message?.content ?? '',
          model: modelResult.data,
          usage: {
            inputTokens: data.usage?.prompt_tokens,
            outputTokens: data.usage?.completion_tokens,
          },
        },
      };
    } catch (err: unknown) {
      return { ok: false, error: mapThrownError(err, 'OpenAI') };
    }
  }
}
