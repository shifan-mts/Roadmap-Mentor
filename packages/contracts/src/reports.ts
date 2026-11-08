import type { ISODate, Result } from './common';

export interface DailyReport {
  v: 1;
  roadmapId: string;
  date: ISODate;
  day: number | null;
  pctToday: number;
  pctTotal: number;
  streak: number;
  done: { key: string; title: string; how?: string; actualMin?: number }[];
  missed: { key: string; title: string; why?: string }[];
  skipped: { key: string; title: string }[];
  minutes: { estimated: number; actual?: number };
  userNote?: string;
}

export type ExportFormat = 'markdown' | 'json' | 'compact';

export interface ReportRepo {
  get(roadmapId: string, date: ISODate): DailyReport | null;
  save(report: DailyReport): void; // overwrites same date only; past dates -> IMMUTABLE error
  recent(roadmapId: string, n: number, before?: ISODate): DailyReport[];
}

export interface ReportService {
  build(roadmapId: string, date: ISODate): Result<DailyReport>;
  render(report: DailyReport, format: ExportFormat): string;
  exportToFile(
    roadmapId: string,
    date: ISODate,
    format: ExportFormat,
    dir: string,
  ): Result<{ path: string }>;
  exportAll(roadmapId: string, dir: string): Result<{ path: string; files: number }>;
  backup(destFile: string): Result<{ path: string }>; // SQLite online backup
}
