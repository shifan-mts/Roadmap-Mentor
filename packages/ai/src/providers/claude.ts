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

const BASE_URL = 'https://api.anthropic.com/v1';
const JSON_INSTRUCTION = 'Return only a valid JSON object. Do not wrap it in markdown.';

export class ClaudeProvider implements AiProvider {
  readonly id: ProviderId = 'claude';

  constructor(
    private settings: SettingsRepo,
    private secretStore: SecretStore,
    private fetchFn: typeof globalThis.fetch,
  ) {}

  async isConfigured(): Promise<boolean> {
    return (await readApiKey(this.secretStore, 'apikey:claude', 'Claude')).ok;
  }

  async listModels(): Promise<string[]> {
    const key = await readApiKey(this.secretStore, 'apikey:claude', 'Claude');
    if (!key.ok) return [];

    try {
      const resp = await fetchWithTimeout(
        this.fetchFn,
        `${BASE_URL}/models`,
        {
          headers: {
            'x-api-key': key.data,
            'anthropic-version': '2023-06-01',
          },
        },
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
    const key = await readApiKey(this.secretStore, 'apikey:claude', 'Claude');
    if (!key.ok) return { ok: false, error: key.error };

    const { models } = this.settings.get();
    const modelResult = await resolveModel('Claude', models.claude, () => this.listModels());
    if (!modelResult.ok) return { ok: false, error: modelResult.error };

    const systemParts: string[] = [];
    const messages: Array<{ role: 'user' | 'assistant'; content: string }> = [];

    for (const msg of req.messages) {
      if (msg.role === 'system') {
        systemParts.push(msg.content);
      } else {
        messages.push({ role: msg.role, content: msg.content });
      }
    }

    if (req.json) systemParts.push(JSON_INSTRUCTION);

    const body: Record<string, unknown> = {
      model: modelResult.data,
      messages,
      max_tokens: req.maxTokens ?? 4096,
    };

    if (systemParts.length > 0) body.system = systemParts.join('\n\n');
    if (req.temperature !== undefined) body.temperature = req.temperature;

    try {
      const resp = await fetchWithTimeout(
        this.fetchFn,
        `${BASE_URL}/messages`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': key.data,
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify(body),
          signal: req.signal,
        },
        CLOUD_TIMEOUT_MS,
      );

      if (!resp.ok) {
        return { ok: false, error: mapHttpError(resp.status, resp.statusText, 'Claude') };
      }

      const data = (await resp.json()) as {
        content?: Array<{ type: string; text?: string }>;
        usage?: { input_tokens?: number; output_tokens?: number };
      };

      return {
        ok: true,
        data: {
          text: data.content?.find((part) => part.type === 'text')?.text ?? '',
          model: modelResult.data,
          usage: {
            inputTokens: data.usage?.input_tokens,
            outputTokens: data.usage?.output_tokens,
          },
        },
      };
    } catch (err: unknown) {
      return { ok: false, error: mapThrownError(err, 'Claude') };
    }
  }
}
