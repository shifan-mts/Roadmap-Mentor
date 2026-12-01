import { ipcMain } from 'electron';
import type { AppSettings } from '@rm/contracts';
import { compose, defaultDataDir } from '../composition';
import { ElectronDialogs } from '../dialogs';
import { makeRoadmapHandlers } from './roadmap';
import { makeTaskHandlers } from './tasks';
import { makeJournalHandlers } from './journal';
import { makeProgressHandlers } from './progress';
import { makeReportHandlers } from './reports';
import { makeMentorHandlers } from './mentor';
import { makeSettingsHandlers } from './settings';
import { makeSystemHandlers } from './system';
import type { AppServices } from '../composition';

export interface RegisteredIpc {
  dispose(): void;
}

export interface RegisterIpcOptions {
  onSettingsChange?: (settings: AppSettings) => void;
}

export function registerIpc(
  services?: AppServices,
  dataDir?: string,
  options: RegisterIpcOptions = {},
): RegisteredIpc {
  const svc = services ?? compose({ dataDir: dataDir ?? defaultDataDir() });
  const dialogs = new ElectronDialogs();

  const roadmap = makeRoadmapHandlers(svc.core);
  const tasks = makeTaskHandlers(svc.core);
  const journal = makeJournalHandlers(svc.core);
  const progress = makeProgressHandlers(svc.core);
  const reports = makeReportHandlers(svc.core, dialogs);
  const mentor = makeMentorHandlers(svc.core, svc.mentor, () => svc.clock.today());
  const { memory, ...mentorFlat } = mentor;
  const settings = makeSettingsHandlers(
    svc.core,
    svc.secretStore,
    svc.registry,
    options.onSettingsChange,
  );
  const system = makeSystemHandlers(dialogs, () => svc.secretStore.available());

  const groups: Record<string, Record<string, (...args: unknown[]) => unknown>> = {
    roadmap,
    tasks,
    journal,
    progress,
    reports,
    mentor: mentorFlat,
    settings,
    system,
  };

  // mentor.memory is nested; register its methods under mentor:memory:*
  ipcMain.handle('mentor:memory:get', (_event, roadmapId: unknown) => memory.get(roadmapId));
  ipcMain.handle('mentor:memory:save', (_event, roadmapId: unknown, summaryMd: unknown) =>
    memory.save(roadmapId, summaryMd),
  );

  for (const [group, handlers] of Object.entries(groups)) {
    for (const [method, handler] of Object.entries(handlers)) {
      const channel = `${group}:${method}` as string;
      ipcMain.handle(channel, (_event, ...args: unknown[]) => handler(...args));
    }
  }

  return {
    dispose() {
      svc.close();
    },
  };
}
