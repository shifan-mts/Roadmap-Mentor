import type {
  AppApi,
  CustomTaskInput,
  JournalEntry,
  JournalInput,
  ParseIssue,
  RoadmapSummary,
  TaskOverride,
  TaskStatus,
  TaskView,
  TodayView,
} from '@rm/contracts';

import { diffDays } from '../../lib/dates';
import { allTaskViews, dateForDay, dayForDate, isHidden, taskView, type MockState } from './state';
import { fail, ok } from './util';

const CHECKLIST = /^\s*[-*]\s+\[[ xX]\]/;

function summaryOf(state: MockState): RoadmapSummary {
  const defs = [...state.defs.values()].filter((task) => !isHidden(state, task.key));
  return {
    id: state.meta.id,
    title: state.meta.title,
    startDate: state.meta.startDate,
    durationDays: state.meta.durationDays,
    totalTasks: defs.length + state.custom.length,
    archived: state.archived,
  };
}

function parseMarkdown(
  state: MockState,
  markdown: string,
): {
  issues: ParseIssue[];
  summary?: RoadmapSummary;
} {
  const lines = markdown.split(/\r?\n/);
  const issues: ParseIssue[] = [];
  if (!markdown.trim()) {
    issues.push({
      line: 1,
      severity: 'error',
      code: 'EMPTY_INPUT',
      message: 'Paste a roadmap first.',
    });
    return { issues };
  }

  const tasks = lines.filter((line) => CHECKLIST.test(line)).length;
  if (tasks === 0) {
    issues.push({
      line: 1,
      severity: 'error',
      code: 'NO_TASKS',
      message: 'No checklist items (`- [ ] task`) were found.',
    });
  }
  const days = lines.filter((line) => /^#{1,3}\s+day\s+\d+/i.test(line)).length;
  if (tasks > 0 && days === 0) {
    issues.push({
      line: 1,
      severity: 'warning',
      code: 'NO_DAY_HEADINGS',
      message: 'No "Day N" headings found; the whole file will be treated as one day.',
    });
  }
  if (issues.some((issue) => issue.severity === 'error')) return { issues };

  const title =
    lines
      .find((line) => line.startsWith('# '))
      ?.slice(2)
      .trim() ?? 'Imported roadmap';
  return {
    issues,
    summary: {
      id: 'imported-roadmap',
      title,
      startDate: state.today,
      durationDays: Math.max(1, days),
      totalTasks: tasks,
      archived: false,
    },
  };
}

export function createRoadmapApi(state: MockState): AppApi['roadmap'] {
  return {
    async validate(markdown) {
      return ok(parseMarkdown(state, markdown));
    },
    async import(markdown) {
      const parsed = parseMarkdown(state, markdown);
      if (!parsed.summary) {
        return fail(
          'VALIDATION',
          parsed.issues.find((issue) => issue.severity === 'error')?.message ?? 'Invalid roadmap',
        );
      }
      return ok({ ...parsed.summary, addedTasks: parsed.summary.totalTasks, archivedTasks: 0 });
    },
    async list() {
      return ok(state.deleted ? [] : [summaryOf(state)]);
    },
    async get(id) {
      if (state.deleted || id !== state.meta.id) {
        return fail('NOT_FOUND', `Unknown roadmap "${id}"`);
      }
      return ok({ meta: state.meta, days: state.days });
    },
    async archive(id) {
      if (state.deleted || id !== state.meta.id) {
        return fail('NOT_FOUND', `Unknown roadmap "${id}"`);
      }
      state.archived = true;
      if (state.settings.activeRoadmapId === id) state.settings.activeRoadmapId = undefined;
      return ok(undefined);
    },
    async delete(id) {
      if (state.deleted || id !== state.meta.id) {
        return fail('NOT_FOUND', `Unknown roadmap "${id}"`);
      }
      state.deleted = true;
      state.archived = true;
      if (state.settings.activeRoadmapId === id) state.settings.activeRoadmapId = undefined;
      return ok(undefined);
    },
    async shiftSchedule(id, fromDay, days) {
      if (id !== state.meta.id) return fail('NOT_FOUND', `Unknown roadmap "${id}"`);
      if (fromDay < 1 || fromDay > state.meta.durationDays) {
        return fail('VALIDATION', 'fromDay is outside the roadmap');
      }
      state.shifts.push({ fromDay, days, createdAt: `${state.today}T12:00:00.000Z` });
      return ok(undefined);
    },
    async shifts(id) {
      if (id !== state.meta.id) return fail('NOT_FOUND', `Unknown roadmap "${id}"`);
      return ok([...state.shifts]);
    },
    async clearShifts(id) {
      if (id !== state.meta.id) return fail('NOT_FOUND', `Unknown roadmap "${id}"`);
      state.shifts = [];
      return ok(undefined);
    },
  };
}

export function createTasksApi(state: MockState): AppApi['tasks'] {
  return {
    async today(roadmapId) {
      if (roadmapId !== state.meta.id) return fail('NOT_FOUND', `Unknown roadmap "${roadmapId}"`);
      const dayNumber = dayForDate(state, state.today);
      const day = dayNumber ? state.days[dayNumber - 1] : undefined;

      const todays = [
        ...(day
          ? day.tasks
              .filter((task) => !isHidden(state, task.key))
              .map((task) => taskView(state, task.key))
              .filter((task): task is TaskView => task !== null)
          : []),
        ...state.custom.filter((task) => task.scheduledDate === state.today),
      ];

      const overdue = allTaskViews(state).filter(
        (task) =>
          task.status === 'pending' &&
          task.scheduledDate < state.today &&
          !isHidden(state, task.key),
      );

      const next = dayNumber ? state.days[dayNumber] : undefined;
      const milestone = dayNumber
        ? state.meta.milestones.find((item) => item.day === dayNumber)?.title
        : undefined;

      const view: TodayView = {
        date: state.today,
        roadmapId,
        dayNumber,
        dayTitle: day?.title,
        objectives: day?.objectives,
        resources: day?.resources ?? [],
        completionCriteria: day?.completionCriteria,
        tasks: todays,
        overdue,
        nextDay: next
          ? {
              number: next.number,
              date: dateForDay(state, next.number),
              title: next.title,
              taskCount: next.tasks.length,
            }
          : undefined,
        milestone,
      };
      return ok(view);
    },

    async forDay(roadmapId, dayNumber) {
      if (roadmapId !== state.meta.id) return fail('NOT_FOUND', `Unknown roadmap "${roadmapId}"`);
      const day = state.days[dayNumber - 1];
      if (!day) return fail('NOT_FOUND', `Day ${dayNumber} does not exist`);
      const tasks = day.tasks
        .filter((task) => !isHidden(state, task.key))
        .map((task) => taskView(state, task.key))
        .filter((task): task is TaskView => task !== null);
      return ok(tasks);
    },

    async setStatus(roadmapId, taskKey, status: TaskStatus) {
      if (roadmapId !== state.meta.id) return fail('NOT_FOUND', `Unknown roadmap "${roadmapId}"`);
      const exists = taskView(state, taskKey);
      if (!exists) return fail('NOT_FOUND', `Unknown task "${taskKey}"`);

      state.statuses.set(taskKey, status);
      if (status === 'done') {
        state.completedAt.set(taskKey, new Date().toISOString());
      } else {
        state.completedAt.delete(taskKey);
      }
      const custom = state.custom.find((task) => task.key === taskKey);
      if (custom) {
        custom.status = status;
        custom.completedAt = status === 'done' ? new Date().toISOString() : undefined;
        custom.overdue = status === 'pending' && custom.scheduledDate < state.today;
        return ok(custom);
      }
      const updated = taskView(state, taskKey);
      return updated ? ok(updated) : fail('NOT_FOUND', `Unknown task "${taskKey}"`);
    },

    async override(roadmapId, taskKey, override: TaskOverride) {
      if (roadmapId !== state.meta.id) return fail('NOT_FOUND', `Unknown roadmap "${roadmapId}"`);
      if (!state.defs.has(taskKey)) return fail('NOT_FOUND', `Unknown task "${taskKey}"`);
      state.overrides.set(taskKey, { ...state.overrides.get(taskKey), ...override });
      return ok(undefined);
    },

    async addCustom(input: CustomTaskInput) {
      if (input.roadmapId !== state.meta.id) {
        return fail('NOT_FOUND', `Unknown roadmap "${input.roadmapId}"`);
      }
      if (!input.title.trim()) return fail('VALIDATION', 'Task title is required');
      const task: TaskView = {
        key: `C-${state.nextCustomId++}`,
        origin: 'custom',
        dayNumber: null,
        scheduledDate: input.date,
        title: input.title.trim(),
        estimateMin: input.estimateMin,
        type: 'other',
        status: 'pending',
        overdue: input.date < state.today,
      };
      state.custom.push(task);
      return ok(task);
    },
    async removeCustom(roadmapId: string, taskKey: string) {
      if (roadmapId !== state.meta.id) {
        return fail('NOT_FOUND', `Unknown roadmap "${roadmapId}"`);
      }
      const before = state.custom.length;
      state.custom = state.custom.filter((task) => task.key !== taskKey);
      if (state.custom.length === before) {
        return fail('NOT_FOUND', `Unknown custom task "${taskKey}"`);
      }
      state.journals.delete(taskKey);
      return ok(undefined);
    },
  };
}

export function createJournalApi(state: MockState): AppApi['journal'] {
  const titleOf = (key: string): string => taskView(state, key)?.title ?? key;

  return {
    async save(_roadmapId, input: JournalInput) {
      const existing = state.journals.get(input.taskKey);
      const entry: JournalEntry = {
        ...existing,
        ...input,
        updatedAt: new Date().toISOString(),
      };
      state.journals.set(input.taskKey, entry);
      return ok(entry);
    },
    async get(_roadmapId, taskKey) {
      return ok(state.journals.get(taskKey) ?? null);
    },
    async list(_roadmapId, opts) {
      const entries = [...state.journals.values()]
        .map((entry) => {
          const task = taskView(state, entry.taskKey);
          return {
            ...entry,
            title: titleOf(entry.taskKey),
            date: task?.scheduledDate ?? state.today,
          };
        })
        .filter((entry) => {
          if (opts?.from && entry.date < opts.from) return false;
          if (opts?.to && entry.date > opts.to) return false;
          if (opts?.query) {
            const haystack = `${entry.howDone ?? ''} ${entry.blockers ?? ''}`.toLowerCase();
            if (!haystack.includes(opts.query.toLowerCase())) return false;
          }
          return true;
        })
        .sort((a, b) => b.date.localeCompare(a.date));
      return ok(entries);
    },
  };
}

/** Exposed for progress and reports, which need the current day number. */
export function currentDayOf(state: MockState): number | null {
  const index = diffDays(state.meta.startDate, state.today) + 1;
  return index >= 1 && index <= state.meta.durationDays ? index : null;
}
