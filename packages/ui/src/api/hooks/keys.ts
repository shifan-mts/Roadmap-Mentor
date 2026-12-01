import type { ISODate } from '@rm/contracts';

export interface JournalFilter {
  from?: ISODate;
  to?: ISODate;
  query?: string;
}

export const qk = {
  settings: ['settings'] as const,
  providerStatus: ['provider-status'] as const,
  models: (provider: string) => ['models', provider] as const,
  appInfo: ['app-info'] as const,
  roadmaps: ['roadmaps'] as const,
  roadmap: (id: string) => ['roadmaps', id] as const,
  roadmapShifts: (id: string) => ['roadmaps', id, 'shifts'] as const,
  today: (id: string) => ['today', id] as const,
  forDay: (id: string, day: number) => ['tasks', id, day] as const,
  journal: (id: string) => ['journal', id] as const,
  journalEntry: (id: string, key: string) => ['journal', id, 'entry', key] as const,
  overview: (id: string) => ['overview', id] as const,
  series: (id: string) => ['series', id] as const,
  reportList: (id: string) => ['reports', id] as const,
  report: (id: string, date: ISODate) => ['reports', id, date] as const,
  mentor: (id: string, date: ISODate) => ['mentor', id, date] as const,
  mentorHistory: (id: string) => ['mentor', id, 'history'] as const,
  memory: (id: string) => ['mentor', id, 'memory'] as const,
} as const;
