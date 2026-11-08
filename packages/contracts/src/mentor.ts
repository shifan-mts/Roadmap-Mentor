import type { ISODate, ISODateTime, Result } from './common';
import type { ProviderId } from './providers';

export interface Source {
  id: string; // "S1", "S2" ... assigned per run
  url: string;
  title: string;
  site: 'stackoverflow' | 'stackexchange' | 'hackernews' | 'reddit' | 'other';
  excerpt: string; // <= 600 chars, plain text, HTML stripped
  score?: number;
  answered?: boolean;
  createdAt?: ISODate;
}

export interface MentorAdvice {
  text: string;
  basis: 'source' | 'interpretation'; // 'source' requires >= 1 valid sourceIds entry
  sourceIds: string[];
}

export interface MentorAdjustment {
  id: string;
  text: string;
  kind: 'add_task' | 'reduce_scope' | 'move_task' | 'focus';
  status: 'proposed' | 'accepted' | 'rejected';
}

export interface MentorFeedback {
  v: 1;
  id?: number; // set after persistence
  roadmapId: string;
  date: ISODate;
  summary: string;
  wins: string[];
  gaps: string[];
  advice: MentorAdvice[]; // max 4
  tomorrow: { focus: string; adjustments: MentorAdjustment[] };
  memoryUpdate: string; // <= 150 words, replaces the rolling summary
  sources: Source[];
  provider: ProviderId;
  model: string;
  promptVersion: string;
  degraded?: 'plain_text' | 'no_sources'; // set when fallbacks were used
  createdAt: ISODateTime;
}

export interface MemorySummary {
  roadmapId: string;
  version: number;
  asOfDate: ISODate;
  summaryMd: string;
  createdAt: ISODateTime;
}

export interface MentorRepo {
  saveFeedback(f: MentorFeedback): number; // returns id
  getForDate(roadmapId: string, date: ISODate): MentorFeedback | null;
  recent(roadmapId: string, n: number, before?: ISODate): MentorFeedback[];
  setAdjustmentStatus(adjustmentId: string, status: 'accepted' | 'rejected'): void;
  latestMemory(roadmapId: string): MemorySummary | null;
  saveMemory(m: Omit<MemorySummary, 'version' | 'createdAt'>): MemorySummary; // auto-increments version
}

export interface MentorRunInput {
  roadmapId: string;
  date: ISODate;
  providerId?: ProviderId;
  withResearch?: boolean;
}
export interface MentorPreview {
  promptText: string;
  approxTokens: number;
  sources: Source[];
  providerId: ProviderId;
}

export interface MentorService {
  preview(input: MentorRunInput): Promise<Result<MentorPreview>>; // what WILL be sent. UI shows this before any cloud call.
  run(input: MentorRunInput): Promise<Result<MentorFeedback>>;
}

export interface MentorModelOutput {
  summary: string;
  wins: string[];
  gaps: string[];
  advice: { text: string; basis: 'source' | 'interpretation'; sourceIds: string[] }[];
  tomorrow: { focus: string; adjustments: { text: string; kind: MentorAdjustment['kind'] }[] };
  memoryUpdate: string;
}
