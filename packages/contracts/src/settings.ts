import type { ProviderId } from './providers';

export interface AppSettings {
  activeRoadmapId?: string;
  provider: ProviderId; // default 'ollama'
  models: Partial<Record<ProviderId, string>>;
  ollamaUrl: string; // default "http://127.0.0.1:11434"
  reminder: { enabled: boolean; time: string; eveningCheck: boolean; eveningTime: string }; // "HH:mm"
  research: { enabled: boolean; stackexchange: boolean; hackernews: boolean; reddit: boolean };
  theme: 'system' | 'light' | 'dark';
  autostart: boolean;
  hideToTrayOnClose: boolean;
  confirmBeforeCloudSend: boolean; // default true
}
export interface SettingsRepo {
  get(): AppSettings;
  patch(p: Partial<AppSettings>): AppSettings;
}
