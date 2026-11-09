import type { AppApi } from '@rm/contracts';

declare global {
  interface Window {
    /** Injected by the Electron preload script; absent in a plain browser. */
    api?: AppApi;
  }
}

export {};
