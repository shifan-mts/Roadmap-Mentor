import { contextBridge, ipcRenderer } from 'electron';
import type { AppApi } from '@rm/contracts';

const _CHANNELS = {
  roadmap: ['validate', 'import', 'list', 'get', 'archive', 'shiftSchedule'],
  tasks: ['today', 'forDay', 'setStatus', 'override', 'addCustom'],
  journal: ['save', 'get', 'list'],
  progress: ['overview', 'series'],
  reports: ['build', 'render', 'list', 'exportToFolder', 'exportAll', 'backup'],
  mentor: ['preview', 'run', 'get', 'history', 'decide'],
  'mentor:memory': ['get', 'save'],
  settings: ['get', 'patch', 'setApiKey', 'clearApiKey', 'providerStatus', 'listModels'],
  system: ['pickMarkdownFile', 'openExternal', 'revealInFolder', 'appInfo'],
} as const;

type Channel = `${keyof typeof _CHANNELS}:${(typeof _CHANNELS)[keyof typeof _CHANNELS][number]}`;

function invoke<Args extends unknown[]>(channel: Channel, ...args: Args): Promise<unknown> {
  return ipcRenderer.invoke(channel, ...args);
}

const api = {
  roadmap: {
    validate: (markdown: string) => invoke('roadmap:validate', markdown),
    import: (markdown: string) => invoke('roadmap:import', markdown),
    list: () => invoke('roadmap:list'),
    get: (id: string) => invoke('roadmap:get', id),
    archive: (id: string) => invoke('roadmap:archive', id),
    shiftSchedule: (id: string, fromDay: number, days: number) =>
      invoke('roadmap:shiftSchedule', id, fromDay, days),
  },
  tasks: {
    today: (roadmapId: string) => invoke('tasks:today', roadmapId),
    forDay: (roadmapId: string, dayNumber: number) => invoke('tasks:forDay', roadmapId, dayNumber),
    setStatus: (roadmapId: string, taskKey: string, status: string) =>
      invoke('tasks:setStatus', roadmapId, taskKey, status),
    override: (roadmapId: string, taskKey: string, o: unknown) =>
      invoke('tasks:override', roadmapId, taskKey, o),
    addCustom: (input: unknown) => invoke('tasks:addCustom', input),
  },
  journal: {
    save: (roadmapId: string, input: unknown) => invoke('journal:save', roadmapId, input),
    get: (roadmapId: string, taskKey: string) => invoke('journal:get', roadmapId, taskKey),
    list: (roadmapId: string, opts?: unknown) => invoke('journal:list', roadmapId, opts ?? {}),
  },
  progress: {
    overview: (roadmapId: string) => invoke('progress:overview', roadmapId),
    series: (roadmapId: string, range?: unknown) =>
      invoke('progress:series', roadmapId, range ?? {}),
  },
  reports: {
    build: (roadmapId: string, date: string) => invoke('reports:build', roadmapId, date),
    render: (roadmapId: string, date: string, format: string) =>
      invoke('reports:render', roadmapId, date, format),
    list: (roadmapId: string) => invoke('reports:list', roadmapId),
    exportToFolder: (roadmapId: string, date: string, format: string) =>
      invoke('reports:exportToFolder', roadmapId, date, format),
    exportAll: (roadmapId: string) => invoke('reports:exportAll', roadmapId),
    backup: () => invoke('reports:backup'),
  },
  mentor: {
    preview: (input: unknown) => invoke('mentor:preview', input),
    run: (input: unknown) => invoke('mentor:run', input),
    get: (roadmapId: string, date: string) => invoke('mentor:get', roadmapId, date),
    history: (roadmapId: string, n?: number) => invoke('mentor:history', roadmapId, n ?? 10),
    decide: (adjustmentId: string, decision: string) =>
      invoke('mentor:decide', adjustmentId, decision),
    memory: {
      get: (roadmapId: string) => invoke('mentor:memory:get' as Channel, roadmapId),
      save: (input: unknown) => invoke('mentor:memory:save' as Channel, input),
    },
  },
  settings: {
    get: () => invoke('settings:get'),
    patch: (p: unknown) => invoke('settings:patch', p),
    setApiKey: (provider: string, key: string) => invoke('settings:setApiKey', provider, key),
    clearApiKey: (provider: string) => invoke('settings:clearApiKey', provider),
    providerStatus: () => invoke('settings:providerStatus'),
    listModels: (provider: string) => invoke('settings:listModels', provider),
  },
  system: {
    pickMarkdownFile: () => invoke('system:pickMarkdownFile'),
    openExternal: (url: string) => invoke('system:openExternal', url),
    revealInFolder: (path: string) => invoke('system:revealInFolder', path),
    appInfo: () => invoke('system:appInfo'),
  },
} as unknown as AppApi;

contextBridge.exposeInMainWorld('api', api);
