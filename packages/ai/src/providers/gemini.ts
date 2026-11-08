import type {
  AiProvider,
  CompletionRequest,
  CompletionResult,
  ProviderId,
  Result,
  SecretStore,
  SettingsRepo,
} from '@rm/contracts';

export class GeminiProvider implements AiProvider {
  readonly id: ProviderId = 'gemini';

  constructor(
    private settings: SettingsRepo,
    private secretStore: SecretStore,
    private fetchFn: typeof globalThis.fetch,
  ) {}

  async isConfigured(): Promise<boolean> {
    const key = await this.secretStore.get('apikey:gemini');
    return Boolean(key && key.trim().length > 0);
  }

  async listModels(): Promise<string[]> {
    const key = await this.secretStore.get('apikey:gemini');
    if (!key) return [];
    try {
      const resp = await this.fetchFn(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${key}`,
      );
      if (!resp.ok) return [];
      const data = (await resp.json()) as { models?: Array<{ name?: string }> };
      return (data.models || [])
        .map((m) => m.name)
        .filter((name): name is string => typeof name === 'string')
        .map((name) => name.replace(/^models\//, ''));
    } catch {
      return [];
    }
  }

  async complete(req: CompletionRequest): Promise<Result<CompletionResult>> {
    const key = await this.secretStore.get('apikey:gemini');
    if (!key) {
      return {
        ok: false,
        error: { code: 'PROVIDER_AUTH', message: 'Gemini API key not configured' },
      };
    }

    const { models } = this.settings.get();
    const model = models.gemini || 'gemini-1.5-flash';

    let systemInstruction: { parts: { text: string }[] } | undefined = undefined;
    const contents: Array<{ role: string; parts: { text: string }[] }> = [];

    for (const msg of req.messages) {
      if (msg.role === 'system') {
        systemInstruction = {
          parts: [{ text: msg.content }],
        };
      } else {
        contents.push({
          role: msg.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: msg.content }],
        });
      }
    }

    const body: Record<string, unknown> = {
      contents,
    };

    if (systemInstruction) {
      body.systemInstruction = systemInstruction;
    }

    const generationConfig: Record<string, unknown> = {};
    if (req.temperature !== undefined) {
      generationConfig.temperature = req.temperature;
    }
    if (req.maxTokens !== undefined) {
      generationConfig.maxOutputTokens = req.maxTokens;
    }
    if (req.json) {
      generationConfig.responseMimeType = 'application/json';
    }
    if (Object.keys(generationConfig).length > 0) {
      body.generationConfig = generationConfig;
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 60000);
      if (req.signal) {
        req.signal.addEventListener('abort', () => controller.abort());
      }

      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
      const resp = await this.fetchFn(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': key,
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
            message: `Gemini error: ${resp.status} ${resp.statusText}`,
          },
        };
      }

      const data = (await resp.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
        usageMetadata?: {
          promptTokenCount?: number;
          candidatesTokenCount?: number;
        };
      };

      const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';

      return {
        ok: true,
        data: {
          text,
          model,
          usage: {
            inputTokens: data.usageMetadata?.promptTokenCount,
            outputTokens: data.usageMetadata?.candidatesTokenCount,
          },
        },
      };
    } catch (err: unknown) {
      const errorObj = err as { name?: string; message?: string };
      if (errorObj.name === 'AbortError') {
        return {
          ok: false,
          error: { code: 'NETWORK', message: 'Gemini request timed out' },
        };
      }
      return {
        ok: false,
        error: { code: 'NETWORK', message: errorObj.message || 'Unknown network error' },
      };
    }
  }
}
