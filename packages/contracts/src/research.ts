import type { Source } from './mentor';

export interface ResearchQuery {
  topic: string; // roadmap title or day title
  keywords: string[]; // derived from missed/slow tasks
  struggle?: string; // short text from journal blockers
  maxResults?: number; // default 5
}
export interface SourceAdapter {
  readonly id: string;
  enabled(): boolean;
  search(q: ResearchQuery, signal?: AbortSignal): Promise<Source[]>; // may throw; the service catches
}
export interface SourceCacheRepo {
  get(key: string, maxAgeMs: number): Source[] | null;
  put(key: string, sources: Source[]): void;
}
export interface ResearchService {
  gather(q: ResearchQuery): Promise<{ sources: Source[]; warnings: string[] }>; // never rejects
}
