import { ipcMain } from 'electron';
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

export interface RegisteredIpc {
  dispose(): void;
}

export function registerIpc(dataDir?: string): RegisteredIpc {
  const dir = dataDir ?? defaultDataDir();
  const services = compose({ dataDir: dir });
  const dialogs = new ElectronDialogs();

  const roadmap = makeRoadmapHandlers(services.core);
  const tasks = makeTaskHandlers(services.core);
  const journal = makeJournalHandlers(services.core);
  const progress = makeProgressHandlers(services.core);
  const reports = makeReportHandlers(services.core, dialogs);
  const mentor = makeMentorHandlers(services.core, services.mentor);
  const { memory, ...mentorFlat } = mentor;
  const settings = makeSettingsHandlers(services.core, services.secretStore, services.registry);
  const system = makeSystemHandlers(dialogs, () => services.secretStore.available());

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
  ipcMain.handle('mentor:memory:save', (_event, input: unknown) => memory.save(input));

  for (const [group, handlers] of Object.entries(groups)) {
    for (const [method, handler] of Object.entries(handlers)) {
      const channel = `${group}:${method}` as string;
      ipcMain.handle(channel, (_event, ...args: unknown[]) => handler(...args));
    }
  }

  return {
    dispose() {
      services.close();
    },
  };
}
