import type {
  AppApi,
  DailyReport,
  DailyPoint,
  ExportFormat,
  ISODate,
  ProgressOverview,
  ProgressSeries,
  WeeklyPoint,
} from '@rm/contracts';

import { addDays, diffDays } from '../../lib/dates';
import { allTaskViews, dateForDay, dayForDate, isHidden, type MockState } from './state';
import { currentDayOf } from './roadmap-tasks';
import { fail, ok } from './util';

function visibleTasks(state: MockState) {
  return allTaskViews(state).filter((task) => !isHidden(state, task.key));
}

function streakOf(state: MockState): number {
  const days = new Set([...state.completedAt.values()].map((value) => value.slice(0, 10)));
  let cursor = state.today;
  if (!days.has(cursor)) {
    cursor = addDays(cursor, -1);
    if (!days.has(cursor)) return 0;
  }
  let streak = 0;
  while (days.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

function buildOverview(state: MockState): ProgressOverview {
  const tasks = visibleTasks(state);
  const done = tasks.filter((task) => task.status === 'done').length;
  const skipped = tasks.filter((task) => task.status === 'skipped').length;
  const pending = tasks.filter((task) => task.status === 'pending').length;
  const graded = tasks.length - skipped;
  const currentDay = currentDayOf(state);

  let behindByDays = 0;
  if (currentDay) {
    for (let day = 1; day < currentDay; day += 1) {
      const dayTasks = tasks.filter((task) => task.dayNumber === day);
      if (dayTasks.some((task) => task.status === 'pending')) behindByDays += 1;
    }
  }

  const nextMilestone = state.meta.milestones.find(
    (milestone) => currentDay === null || milestone.day > currentDay,
  );

  return {
    roadmapId: state.meta.id,
    totalTasks: tasks.length,
    done,
    skipped,
    pending,
    pctDone: graded <= 0 ? 0 : Math.round((done / graded) * 100),
    streakDays: streakOf(state),
    currentDay,
    behindByDays,
    overdueCount: tasks.filter((task) => task.overdue).length,
    nextMilestone: nextMilestone
      ? { ...nextMilestone, date: dateForDay(state, nextMilestone.day) }
      : undefined,
  };
}

function buildSeries(state: MockState): ProgressSeries {
  const daily: DailyPoint[] = [];
  for (let day = 1; day <= state.meta.durationDays; day += 1) {
    const date = dateForDay(state, day);
    const tasks = visibleTasks(state).filter((task) => task.scheduledDate === date);
    daily.push({
      date,
      planned: tasks.length,
      done: tasks.filter((task) => task.status === 'done').length,
    });
  }

  const weekly: WeeklyPoint[] = [];
  for (let index = 0; index < daily.length; index += 7) {
    const chunk = daily.slice(index, index + 7);
    const planned = chunk.reduce((sum, point) => sum + point.planned, 0);
    const done = chunk.reduce((sum, point) => sum + point.done, 0);
    weekly.push({
      week: weekly.length + 1,
      planned,
      done,
      pct: planned === 0 ? 0 : Math.round((done / planned) * 100),
    });
  }
  return { daily, weekly };
}

export function createProgressApi(state: MockState): AppApi['progress'] {
  return {
    async overview(roadmapId) {
      if (roadmapId !== state.meta.id) return fail('NOT_FOUND', `Unknown roadmap "${roadmapId}"`);
      return ok(buildOverview(state));
    },
    async series(roadmapId, range) {
      if (roadmapId !== state.meta.id) return fail('NOT_FOUND', `Unknown roadmap "${roadmapId}"`);
      const all = buildSeries(state);
      if (!range?.from && !range?.to) return ok(all);
      const within = (date: ISODate) =>
        (!range?.from || date >= range.from) && (!range?.to || date <= range.to);
      return ok({ daily: all.daily.filter((point) => within(point.date)), weekly: all.weekly });
    },
  };
}

function buildReport(state: MockState, date: ISODate): DailyReport | null {
  const day = dayForDate(state, date);
  const tasks = visibleTasks(state).filter((task) => task.scheduledDate === date);
  if (day === null && tasks.length === 0) return null;

  const doneTasks = tasks.filter((task) => task.status === 'done');
  const graded = tasks.filter((task) => task.status !== 'skipped');
  const journal = (key: string) => state.journals.get(key);
  const all = visibleTasks(state);
  const skipped = all.filter((task) => task.status === 'skipped').length;
  const done = all.filter((task) => task.status === 'done').length;

  const estimated = tasks.reduce((sum, task) => sum + (task.estimateMin ?? 0), 0);
  const actual = doneTasks.reduce((sum, task) => sum + (journal(task.key)?.actualMin ?? 0), 0);

  return {
    v: 1,
    roadmapId: state.meta.id,
    date,
    day,
    pctToday: graded.length === 0 ? 0 : Math.round((doneTasks.length / graded.length) * 100),
    pctTotal: all.length - skipped <= 0 ? 0 : Math.round((done / (all.length - skipped)) * 100),
    streak: streakOf(state),
    done: doneTasks.map((task) => ({
      key: task.key,
      title: task.title,
      how: journal(task.key)?.howDone,
      actualMin: journal(task.key)?.actualMin,
    })),
    missed: tasks
      .filter((task) => task.status === 'pending' && date < state.today)
      .map((task) => ({
        key: task.key,
        title: task.title,
        why: journal(task.key)?.blockers,
      })),
    skipped: tasks
      .filter((task) => task.status === 'skipped')
      .map((task) => ({ key: task.key, title: task.title })),
    minutes: { estimated, actual: actual || undefined },
  };
}

function renderReport(report: DailyReport, format: ExportFormat): string {
  if (format === 'json') return JSON.stringify(report, null, 2);
  if (format === 'compact') {
    return `Day ${report.day ?? '–'} · ${report.pctToday}% · ${report.done.length} done · ${report.missed.length} missed`;
  }
  const lines = [
    `# Day ${report.day ?? '–'} — ${report.date}`,
    '',
    `- Completion today: ${report.pctToday}%`,
    `- Completion overall: ${report.pctTotal}%`,
    `- Streak: ${report.streak} day(s)`,
    `- Time: ${report.minutes.estimated} min planned, ${report.minutes.actual ?? '–'} min actual`,
    '',
    '## Done',
    ...(report.done.length
      ? report.done.map((task) => `- [x] ${task.title}${task.how ? ` — ${task.how}` : ''}`)
      : ['- Nothing completed.']),
    '',
    '## Missed',
    ...(report.missed.length
      ? report.missed.map((task) => `- [ ] ${task.title}${task.why ? ` — ${task.why}` : ''}`)
      : ['- Nothing missed.']),
    '',
    '## Skipped',
    ...(report.skipped.length ? report.skipped.map((task) => `- [-] ${task.title}`) : ['- None.']),
  ];
  return lines.join('\n');
}

export function createReportsApi(state: MockState): AppApi['reports'] {
  const exportPath = (date: ISODate, format: ExportFormat) =>
    `Roadmap Mentor/exports/${date}.${format === 'markdown' ? 'md' : format}`;

  return {
    async build(roadmapId, date) {
      if (roadmapId !== state.meta.id) return fail('NOT_FOUND', `Unknown roadmap "${roadmapId}"`);
      const report = buildReport(state, date);
      if (!report) return fail('NOT_FOUND', `No tasks scheduled on ${date}`);
      return ok(report);
    },
    async render(roadmapId, date, format) {
      if (roadmapId !== state.meta.id) return fail('NOT_FOUND', `Unknown roadmap "${roadmapId}"`);
      const report = buildReport(state, date);
      if (!report) return fail('NOT_FOUND', `No tasks scheduled on ${date}`);
      return ok(renderReport(report, format));
    },
    async list(roadmapId) {
      if (roadmapId !== state.meta.id) return fail('NOT_FOUND', `Unknown roadmap "${roadmapId}"`);
      const entries: { date: ISODate; pctToday: number; hasFeedback: boolean }[] = [];
      const days = diffDays(state.meta.startDate, state.today);
      for (let offset = 0; offset <= days; offset += 1) {
        const date = addDays(state.meta.startDate, offset);
        const report = buildReport(state, date);
        if (!report || (report.pctToday === 0 && report.done.length === 0)) continue;
        entries.push({
          date,
          pctToday: report.pctToday,
          hasFeedback: state.feedback.some((item) => item.date === date),
        });
      }
      return ok(entries.sort((a, b) => b.date.localeCompare(a.date)));
    },
    async exportToFolder(roadmapId, date, format) {
      if (roadmapId !== state.meta.id) return fail('NOT_FOUND', `Unknown roadmap "${roadmapId}"`);
      return ok({ path: exportPath(date, format) });
    },
    async exportAll(roadmapId) {
      if (roadmapId !== state.meta.id) return fail('NOT_FOUND', `Unknown roadmap "${roadmapId}"`);
      return ok({ path: `Roadmap Mentor/exports/${roadmapId}`, files: state.meta.durationDays });
    },
    async backup() {
      return ok({ path: 'Roadmap Mentor/backups/roadmap-mentor.db' });
    },
  };
}
