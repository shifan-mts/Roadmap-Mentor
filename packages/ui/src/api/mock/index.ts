import type { AppApi, ISODate } from '@rm/contracts';

import { todayIso } from '../../lib/dates';
import { createMentorApi } from './mentor';
import { createProgressApi, createReportsApi } from './progress-reports';
import { createJournalApi, createRoadmapApi, createTasksApi } from './roadmap-tasks';
import { createSettingsApi, createSystemApi } from './settings-system';
import { createState } from './state';
import { sleep } from './util';

export interface MockOptions {
  /** Artificial latency so loading states are visible; 0 in tests. */
  latencyMs?: number;
  today?: ISODate;
}

function delayNamespace<T extends object>(namespace: T, ms: number): T {
  if (ms <= 0) return namespace;
  const wrapped: Record<string, unknown> = {};
  for (const [name, member] of Object.entries(namespace)) {
    if (typeof member !== 'function') {
      wrapped[name] = member;
      continue;
    }
    const fn = member as (...args: unknown[]) => unknown;
    wrapped[name] = (...args: unknown[]) => sleep(ms).then(() => fn(...args));
  }
  return wrapped as T;
}

export function createMockApi(options: MockOptions = {}): AppApi {
  const state = createState(options.today ?? todayIso());
  const ms = options.latencyMs ?? 150;
  const { memory: mentorMemory, ...mentorMethods } = createMentorApi(state);
  return {
    roadmap: delayNamespace(createRoadmapApi(state), ms),
    tasks: delayNamespace(createTasksApi(state), ms),
    journal: delayNamespace(createJournalApi(state), ms),
    progress: delayNamespace(createProgressApi(state), ms),
    reports: delayNamespace(createReportsApi(state), ms),
    mentor: {
      ...delayNamespace(mentorMethods, ms),
      memory: delayNamespace(mentorMemory, ms),
    },
    settings: delayNamespace(createSettingsApi(state), ms),
    system: delayNamespace(createSystemApi(), ms),
  };
}
