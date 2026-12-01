import type { ISODate, ISODateTime } from './common';

export type TaskStatus = 'pending' | 'done' | 'skipped';
export type TaskType = 'learning' | 'practical' | 'revision' | 'project' | 'other';

export interface RoadmapMeta {
  id: string; // slug, e.g. "fullstack-roadmap"
  title: string;
  description?: string;
  startDate: ISODate;
  durationDays: number;
  version: number;
  milestones: { day: number; title: string }[];
}

export interface TaskDef {
  key: string; // "D01-T01"
  dayNumber: number;
  order: number;
  title: string;
  estimateMin?: number;
  type: TaskType;
  outcome?: string;
}

export interface DayDef {
  number: number;
  title: string;
  objectives?: string;
  resources: string[];
  completionCriteria?: string;
  tasks: TaskDef[];
}

export interface ParsedRoadmap {
  meta: RoadmapMeta;
  days: DayDef[];
}

export interface ParseIssue {
  line: number; // 1-based
  severity: 'error' | 'warning';
  code: string; // e.g. "DUPLICATE_TASK_KEY"
  message: string;
}

export interface RoadmapParser {
  parse(markdown: string): { roadmap?: ParsedRoadmap; issues: ParseIssue[] };
  // roadmap is present only when there are zero errors
}

export interface RoadmapSummary {
  id: string;
  title: string;
  startDate: ISODate;
  durationDays: number;
  totalTasks: number;
  archived: boolean;
}

export interface ScheduleShift {
  fromDay: number;
  days: number;
  createdAt?: ISODateTime;
}
