import type { ISODate, ISODateTime } from './common';
import type { TaskStatus, TaskType } from './roadmap';

export interface JournalEntry {
  taskKey: string;
  howDone?: string;
  blockers?: string;
  difficulty?: 1 | 2 | 3 | 4 | 5;
  actualMin?: number;
  updatedAt: ISODateTime;
}
export type JournalInput = Omit<JournalEntry, 'updatedAt'>;

export interface TaskView {
  key: string;
  origin: 'roadmap' | 'custom';
  dayNumber: number | null; // null for custom tasks
  scheduledDate: ISODate;
  title: string;
  estimateMin?: number;
  type: TaskType;
  outcome?: string;
  status: TaskStatus;
  completedAt?: ISODateTime;
  overdue: boolean; // scheduledDate < today && status === 'pending'
  journal?: JournalEntry;
}

export interface TodayView {
  date: ISODate;
  roadmapId: string;
  dayNumber: number | null; // null before start / after end
  dayTitle?: string;
  objectives?: string;
  resources: string[];
  completionCriteria?: string;
  tasks: TaskView[]; // today's tasks incl. custom ones
  overdue: TaskView[]; // pending tasks from earlier days
  nextDay?: { number: number; date: ISODate; title: string; taskCount: number };
  milestone?: string;
}

export interface TaskOverride {
  title?: string;
  estimateMin?: number;
  hidden?: boolean;
}
export interface CustomTaskInput {
  roadmapId: string;
  date: ISODate;
  title: string;
  estimateMin?: number;
  fromFeedbackId?: number;
}
