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

let cachedBridge: AppApi | null = null;
let bridgeChecked = false;

function getBridge(): AppApi | null {
  if (bridgeChecked) return cachedBridge;
  bridgeChecked = true;
  cachedBridge = readBridge();
  return cachedBridge;
}

/** True when the UI runs in a browser without the Electron preload bridge. */
export const usingMockApi = getBridge() === null;

// Lazy proxy that forwards to the real bridge or mock
const mockApi = createMockApi({ latencyMs: 120 });

export const api = new Proxy({} as AppApi, {
  get(_target, prop: string) {
    const bridge = getBridge();
    const target = bridge ?? mockApi;
    const value = target[prop as keyof AppApi];
    if (typeof value === 'function') {
      return (value as (...args: unknown[]) => unknown).bind(target);
    }
    return value;
  },
}) as AppApi;
