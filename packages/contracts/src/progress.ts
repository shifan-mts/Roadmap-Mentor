import type { ISODate } from './common';

export interface ProgressOverview {
  roadmapId: string;
  totalTasks: number;
  done: number;
  skipped: number;
  pending: number;
  pctDone: number; // 0..100, done / (total - skipped), rounded to int
  streakDays: number; // consecutive calendar days (ending today or yesterday) with >= 1 task done
  currentDay: number | null;
  behindByDays: number; // 0 if on schedule
  overdueCount: number;
  nextMilestone?: { day: number; title: string; date: ISODate };
}
export interface DailyPoint {
  date: ISODate;
  planned: number;
  done: number;
}
export interface WeeklyPoint {
  week: number;
  planned: number;
  done: number;
  pct: number;
}
export interface ProgressSeries {
  daily: DailyPoint[];
  weekly: WeeklyPoint[];
}
