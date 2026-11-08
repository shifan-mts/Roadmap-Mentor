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

type Status = Record<ProviderId, { configured: boolean; reachable?: boolean; message?: string }>;

const KEYRING_UNAVAILABLE = 'OS keyring is unavailable; API keys cannot be read.';

export class StandardProviderRegistry implements ProviderRegistry {
  private providers: Record<ProviderId, AiProvider>;
  private ollama: OllamaProvider;

  constructor(
    settings: SettingsRepo,
    private secretStore: SecretStore,
    fetchFn: typeof globalThis.fetch,
  ) {
    this.ollama = new OllamaProvider(settings, fetchFn);
    this.providers = {
      ollama: this.ollama,
      gemini: new GeminiProvider(settings, secretStore, fetchFn),
      openai: new OpenAIProvider(settings, secretStore, fetchFn),
      claude: new ClaudeProvider(settings, secretStore, fetchFn),
    };
  }

  get(id: ProviderId): AiProvider {
    return this.providers[id];
  }

  async status(): Promise<Status> {
    const result: Status = {
      ollama: { configured: true, reachable: false },
      gemini: { configured: false },
      openai: { configured: false },
      claude: { configured: false },
    };

    const probe = await this.ollama.probe();
    result.ollama = {
      configured: true,
      reachable: probe.reachable,
      message: !probe.reachable
        ? 'Ollama is not reachable'
        : probe.models.length === 0
          ? 'Ollama is reachable but has no models installed'
          : undefined,
    };

    let keyringAvailable = false;
    try {
      keyringAvailable = this.secretStore.available();
    } catch {
      keyringAvailable = false;
    }

    if (!keyringAvailable) {
      result.gemini = { configured: false, message: KEYRING_UNAVAILABLE };
      result.openai = { configured: false, message: KEYRING_UNAVAILABLE };
      result.claude = { configured: false, message: KEYRING_UNAVAILABLE };
      return result;
    }

    result.gemini = { configured: await this.providers.gemini.isConfigured() };
    result.openai = { configured: await this.providers.openai.isConfigured() };
    result.claude = { configured: await this.providers.claude.isConfigured() };
    return result;
  }
}
