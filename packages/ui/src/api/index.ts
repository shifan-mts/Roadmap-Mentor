import type { AppApi } from '@rm/contracts';

import { createMockApi } from './mock';

export { createMockApi } from './mock';

const NAMESPACES = [
  'roadmap',
  'tasks',
  'journal',
  'progress',
  'reports',
  'mentor',
  'settings',
  'system',
] as const;

function readBridge(): AppApi | null {
  if (typeof window === 'undefined') return null;
  const candidate = window.api;
  if (!candidate) return null;
  const missing = NAMESPACES.filter(
    (key) => typeof candidate[key] !== 'object' || candidate[key] === null,
  );
  if (missing.length > 0) {
    console.warn(`Preload bridge is missing ${missing.join(', ')}; using demo data.`);
    return null;
  }
  return candidate;
}

const bridge = readBridge();

/** True when the UI runs in a browser without the Electron preload bridge. */
export const usingMockApi = bridge === null;

export const api: AppApi = bridge ?? createMockApi({ latencyMs: 120 });
