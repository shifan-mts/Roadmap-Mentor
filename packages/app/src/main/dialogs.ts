import { dialog, shell } from 'electron';
import { readFileSync } from 'node:fs';

export interface Dialogs {
  pickMarkdownFile(): Promise<{ name: string; content: string } | null>;
  pickFolder(): Promise<{ path: string } | null>;
  saveFile(defaultPath?: string): Promise<{ path: string } | null>;
  revealInFolder(path: string): Promise<void>;
}

export class ElectronDialogs implements Dialogs {
  async pickMarkdownFile(): Promise<{ name: string; content: string } | null> {
    const result = await dialog.showOpenDialog({
      properties: ['openFile'],
      filters: [{ name: 'Markdown', extensions: ['md'] }],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    const file = result.filePaths[0];
    return { name: file.split('/').pop() ?? file, content: readFileSync(file, 'utf8') };
  }

  async pickFolder(): Promise<{ path: string } | null> {
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory'],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return { path: result.filePaths[0] };
  }

  async saveFile(defaultPath?: string): Promise<{ path: string } | null> {
    const result = await dialog.showSaveDialog({
      defaultPath,
    });
    if (result.canceled || !result.filePath) return null;
    return { path: result.filePath };
  }

  async revealInFolder(path: string): Promise<void> {
    await shell.showItemInFolder(path);
  }
}
