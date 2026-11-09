import { app, shell } from 'electron';
import { wrapHandler, validateInput } from './handlers';
import type { Dialogs } from '../dialogs';
import { isAllowedExternalUrl } from '../security';
import { z } from 'zod';

const UrlSchema = z
  .string()
  .url()
  .refine((u) => isAllowedExternalUrl(u), {
    message: 'Only https URLs are allowed',
  });
const PathSchema = z.string().min(1);

export function makeSystemHandlers(dialogs: Dialogs, secretStoreAvailable: () => boolean) {
  return {
    pickMarkdownFile: wrapHandler(async () => dialogs.pickMarkdownFile()),
    openExternal: wrapHandler(async (url: unknown) => {
      const parsed = validateInput(UrlSchema, url);
      if (!parsed.ok) return parsed;
      await shell.openExternal(parsed.data);
      return { ok: true, data: undefined };
    }),
    revealInFolder: wrapHandler(async (path: unknown) => {
      const parsed = validateInput(PathSchema, path);
      if (!parsed.ok) return parsed;
      await shell.showItemInFolder(parsed.data);
      return { ok: true, data: undefined };
    }),
    appInfo: wrapHandler(async () => ({
      version: app.getVersion(),
      dataDir: app.getPath('userData'),
      secretStoreAvailable: secretStoreAvailable(),
    })),
  };
}

export type SystemHandlers = ReturnType<typeof makeSystemHandlers>;
