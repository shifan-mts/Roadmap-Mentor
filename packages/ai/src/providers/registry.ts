import type {
  AiProvider,
  ProviderId,
  ProviderRegistry,
  SecretStore,
  SettingsRepo,
} from '@rm/contracts';
import { OllamaProvider } from './ollama';
import { GeminiProvider } from './gemini';
import { OpenAIProvider } from './openai';
import { ClaudeProvider } from './claude';

export class StandardProviderRegistry implements ProviderRegistry {
  private providers: Record<ProviderId, AiProvider>;

  constructor(settings: SettingsRepo, secretStore: SecretStore, fetchFn: typeof globalThis.fetch) {
    this.providers = {
      ollama: new OllamaProvider(settings, fetchFn),
      gemini: new GeminiProvider(settings, secretStore, fetchFn),
      openai: new OpenAIProvider(settings, secretStore, fetchFn),
      claude: new ClaudeProvider(settings, secretStore, fetchFn),
    };
  }

  get(id: ProviderId): AiProvider {
    const provider = this.providers[id];
    if (!provider) {
      throw new Error(`Unknown provider id: ${id}`);
    }
    return provider;
  }

  async status(): Promise<
    Record<ProviderId, { configured: boolean; reachable?: boolean; message?: string }>
  > {
    const result: Record<
      ProviderId,
      { configured: boolean; reachable?: boolean; message?: string }
    > = {
      ollama: { configured: false, reachable: false },
      gemini: { configured: false },
      openai: { configured: false },
      claude: { configured: false },
    };

    // Check Ollama
    try {
      const ollama = this.providers.ollama as OllamaProvider;
      const configured = await ollama.isConfigured();
      const models = await ollama.listModels();
      result.ollama = {
        configured,
        reachable: models.length > 0 || true,
        message:
          models.length === 0 ? 'Ollama running but no models found or unreachable' : undefined,
      };
    } catch (err: unknown) {
      const errorObj = err as { message?: string };
      result.ollama = {
        configured: true,
        reachable: false,
        message: errorObj.message || 'Ollama unreachable',
      };
    }

    // Check Gemini
    try {
      const gemini = this.providers.gemini;
      const configured = await gemini.isConfigured();
      result.gemini = { configured };
    } catch (err: unknown) {
      const errorObj = err as { message?: string };
      result.gemini = { configured: false, message: errorObj.message };
    }

    // Check OpenAI
    try {
      const openai = this.providers.openai;
      const configured = await openai.isConfigured();
      result.openai = { configured };
    } catch (err: unknown) {
      const errorObj = err as { message?: string };
      result.openai = { configured: false, message: errorObj.message };
    }

    // Check Claude
    try {
      const claude = this.providers.claude;
      const configured = await claude.isConfigured();
      result.claude = { configured };
    } catch (err: unknown) {
      const errorObj = err as { message?: string };
      result.claude = { configured: false, message: errorObj.message };
    }

    return result;
  }
}
