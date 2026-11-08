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

const BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';

export class GeminiProvider implements AiProvider {
  readonly id: ProviderId = 'gemini';

  constructor(
    private settings: SettingsRepo,
    private secretStore: SecretStore,
    private fetchFn: typeof globalThis.fetch,
  ) {}

  async isConfigured(): Promise<boolean> {
    return (await readApiKey(this.secretStore, 'apikey:gemini', 'Gemini')).ok;
  }

  async listModels(): Promise<string[]> {
    const key = await readApiKey(this.secretStore, 'apikey:gemini', 'Gemini');
    if (!key.ok) return [];

    try {
      const resp = await fetchWithTimeout(
        this.fetchFn,
        `${BASE_URL}/models`,
        { headers: { 'x-goog-api-key': key.data } },
        CLOUD_TIMEOUT_MS,
      );
      if (!resp.ok) return [];
      const data = (await resp.json()) as { models?: Array<{ name?: string }> };
      return (data.models ?? [])
        .map((model) => model.name)
        .filter((name): name is string => typeof name === 'string')
        .map((name) => name.replace(/^models\//, ''));
    } catch {
      return [];
    }
  }

  async complete(req: CompletionRequest): Promise<Result<CompletionResult>> {
    const key = await readApiKey(this.secretStore, 'apikey:gemini', 'Gemini');
    if (!key.ok) return { ok: false, error: key.error };

    const { models } = this.settings.get();
    const modelResult = await resolveModel('Gemini', models.gemini, () => this.listModels());
    if (!modelResult.ok) return { ok: false, error: modelResult.error };

    let systemInstruction: { parts: { text: string }[] } | undefined;
    const contents: Array<{ role: string; parts: { text: string }[] }> = [];

    for (const msg of req.messages) {
      if (msg.role === 'system') {
        systemInstruction = { parts: [{ text: msg.content }] };
      } else {
        contents.push({
          role: msg.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: msg.content }],
        });
      }
    }

    const generationConfig: Record<string, unknown> = {};
    if (req.temperature !== undefined) generationConfig.temperature = req.temperature;
    if (req.maxTokens !== undefined) generationConfig.maxOutputTokens = req.maxTokens;
    if (req.json) generationConfig.responseMimeType = 'application/json';

    const body: Record<string, unknown> = { contents };
    if (systemInstruction) body.systemInstruction = systemInstruction;
    if (Object.keys(generationConfig).length > 0) body.generationConfig = generationConfig;

    try {
      const resp = await fetchWithTimeout(
        this.fetchFn,
        `${BASE_URL}/models/${modelResult.data}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': key.data,
          },
          body: JSON.stringify(body),
          signal: req.signal,
        },
        CLOUD_TIMEOUT_MS,
      );

      if (!resp.ok) {
        return { ok: false, error: mapHttpError(resp.status, resp.statusText, 'Gemini') };
      }

      const data = (await resp.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
      };

      return {
        ok: true,
        data: {
          text: data.candidates?.[0]?.content?.parts?.[0]?.text ?? '',
          model: modelResult.data,
          usage: {
            inputTokens: data.usageMetadata?.promptTokenCount,
            outputTokens: data.usageMetadata?.candidatesTokenCount,
          },
        },
      };
    } catch (err: unknown) {
      return { ok: false, error: mapThrownError(err, 'Gemini') };
    }
  }
}
