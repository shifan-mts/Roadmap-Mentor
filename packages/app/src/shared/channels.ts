// Single source of truth for IPC channel names shared by preload and tests.
export const CHANNELS = {
  roadmap: [
    'validate',
    'import',
    'list',
    'get',
    'archive',
    'delete',
    'shiftSchedule',
    'shifts',
    'clearShifts',
  ],
  tasks: ['today', 'forDay', 'setStatus', 'override', 'addCustom', 'removeCustom'],
  journal: ['save', 'get', 'list'],
  progress: ['overview', 'series'],
  reports: ['build', 'render', 'list', 'exportToFolder', 'exportAll', 'backup'],
  mentor: ['preview', 'run', 'get', 'history', 'decide'],
  'mentor:memory': ['get', 'save'],
  settings: ['get', 'patch', 'setApiKey', 'clearApiKey', 'providerStatus', 'listModels'],
  system: ['pickMarkdownFile', 'openExternal', 'revealInFolder', 'appInfo'],
} as const;

export type Channel =
  `${keyof typeof CHANNELS}:${(typeof CHANNELS)[keyof typeof CHANNELS][number]}`;
