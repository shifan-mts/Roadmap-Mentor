import type {
  AppSettings,
  DayDef,
  ISODate,
  JournalEntry,
  MemorySummary,
  MentorFeedback,
  ProviderId,
  RoadmapMeta,
  ScheduleShift,
  TaskDef,
  TaskOverride,
  TaskStatus,
  TaskView,
} from '@rm/contracts';

import { addDays, diffDays, netShiftForDay } from '../../lib/dates';
import {
  createDays,
  createFeedbackSeed,
  createJournalSeed,
  createMeta,
  createSettings,
  ROADMAP_ID,
} from './data';

export interface MockState {
  today: ISODate;
  meta: RoadmapMeta;
  days: DayDef[];
  defs: Map<string, TaskDef>;
  statuses: Map<string, TaskStatus>;
  completedAt: Map<string, string>;
  overrides: Map<string, TaskOverride>;
  custom: TaskView[];
  journals: Map<string, JournalEntry>;
  feedback: MentorFeedback[];
  memory: MemorySummary | null;
  settings: AppSettings;
  apiKeys: Set<Exclude<ProviderId, 'ollama'>>;
  nextCustomId: number;
  currentDay: number | null;
  archived: boolean;
  deleted: boolean;
  shifts: ScheduleShift[];
}

const SEED_STATUS: Record<string, TaskStatus> = {
  'D06-T02': 'pending',
  'D08-T03': 'skipped',
  'D09-T02': 'pending',
};

export function createState(today: ISODate): MockState {
  const meta = createMeta(today);
  const days = createDays();
  const defs = new Map<string, TaskDef>();
  for (const day of days) for (const task of day.tasks) defs.set(task.key, task);

  const statuses = new Map<string, TaskStatus>();
  const completedAt = new Map<string, string>();
  const rawDay = diffDays(meta.startDate, today) + 1;
  const currentDay = Math.min(Math.max(rawDay, 1), meta.durationDays);

  for (const [key, def] of defs) {
    const status: TaskStatus =
      def.dayNumber < currentDay
        ? (SEED_STATUS[key] ?? 'done')
        : def.dayNumber === currentDay && def.order === 1
          ? 'done'
          : 'pending';
    statuses.set(key, status);
    if (status === 'done') {
      const date = addDays(meta.startDate, def.dayNumber - 1);
      completedAt.set(key, `${date}T19:30:00.000Z`);
    }
  }

  const journals = new Map<string, JournalEntry>();
  for (const entry of createJournalSeed(today)) journals.set(entry.taskKey, entry);

  return {
    today,
    meta,
    days,
    defs,
    statuses,
    completedAt,
    overrides: new Map(),
    custom: [
      {
        key: 'C-1',
        origin: 'custom',
        dayNumber: null,
        scheduledDate: today,
        title: 'Write retro notes',
        estimateMin: 20,
        type: 'other',
        status: 'pending',
        overdue: false,
      },
    ],
    journals,
    feedback: [createFeedbackSeed(today)],
    memory: {
      roadmapId: ROADMAP_ID,
      version: 1,
      asOfDate: addDays(today, -2),
      summaryMd:
        'Prefers building small projects over reading docs. CORS and async error handling are the recurring weak spots; estimates for fetch tasks run long.',
      createdAt: `${addDays(today, -2)}T21:10:00.000Z`,
    },
    settings: createSettings(today),
    apiKeys: new Set(),
    nextCustomId: 2,
    currentDay,
    archived: false,
    deleted: false,
    shifts: [],
  };
}

export function dateForDay(state: MockState, dayNumber: number): ISODate {
  return addDays(state.meta.startDate, dayNumber - 1 + netShiftForDay(state.shifts, dayNumber));
}

export function dayForDate(state: MockState, date: ISODate): number | null {
  for (let day = 1; day <= state.meta.durationDays; day += 1) {
    if (dateForDay(state, day) === date) return day;
  }
  return null;
}

export function taskView(state: MockState, key: string): TaskView | null {
  const custom = state.custom.find((task) => task.key === key);
  if (custom) return { ...custom, journal: state.journals.get(key) };

  const def = state.defs.get(key);
  if (!def) return null;

  const override = state.overrides.get(key);
  const status = state.statuses.get(key) ?? 'pending';
  const scheduledDate = dateForDay(state, def.dayNumber);

  return {
    key,
    origin: 'roadmap',
    dayNumber: def.dayNumber,
    scheduledDate,
    title: override?.title ?? def.title,
    estimateMin: override?.estimateMin ?? def.estimateMin,
    type: def.type,
    outcome: def.outcome,
    status,
    completedAt: state.completedAt.get(key),
    overdue: status === 'pending' && scheduledDate < state.today,
    journal: state.journals.get(key),
  };
}

export function isHidden(state: MockState, key: string): boolean {
  return state.overrides.get(key)?.hidden === true;
}

export function allTaskKeys(state: MockState): string[] {
  return [...state.defs.keys(), ...state.custom.map((task) => task.key)];
}

export function allTaskViews(state: MockState): TaskView[] {
  return allTaskKeys(state)
    .map((key) => taskView(state, key))
    .filter((task): task is TaskView => task !== null);
}
