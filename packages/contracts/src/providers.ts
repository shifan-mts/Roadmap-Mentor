import type { Result } from './common';

export type ProviderId = 'ollama' | 'gemini' | 'openai' | 'claude';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}
export interface CompletionRequest {
  messages: ChatMessage[];
  json?: boolean;
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}
export interface CompletionResult {
  text: string;
  model: string;
  usage?: { inputTokens?: number; outputTokens?: number };
}

export interface AiProvider {
  readonly id: ProviderId;
  isConfigured(): Promise<boolean>;
  listModels(): Promise<string[]>; // [] if the API cannot list
  complete(req: CompletionRequest): Promise<Result<CompletionResult>>;
}

export interface SecretStore {
  available(): boolean; // false when no OS keyring (never fall back to plaintext)
  get(name: string): Promise<string | null>;
  set(name: string, value: string): Promise<void>;
  delete(name: string): Promise<void>;
}

export interface ProviderRegistry {
  get(id: ProviderId): AiProvider;
  status(): Promise<
    Record<ProviderId, { configured: boolean; reachable?: boolean; message?: string }>
  >;
}
