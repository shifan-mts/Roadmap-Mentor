import { app, Menu, Tray } from 'electron';
import type { BrowserWindow } from 'electron';
import { join } from 'node:path';

export interface TrayLike {
  setToolTip(title: string): void;
  setContextMenu?(menu: Electron.Menu): void;
  on(event: string, listener: (...args: unknown[]) => void): void;
  destroy(): void;
}

export interface TrayDeps {
  newTray: (image: string) => TrayLike;
  newMenu: (template: Electron.MenuItemConstructorOptions[]) => Electron.Menu;
}

export function createTray(deps: TrayDeps, settings: { hideToTrayOnClose: boolean }) {
  const { newTray, newMenu } = deps;
  let tray: TrayLike | null = null;
  let win: BrowserWindow | null = null;

  function setWindow(window: BrowserWindow | null): void {
    win = window;
  }

  function ensureTray(): void {
    if (tray) return;
    const image = join(__dirname, '../assets/icon.png');
    tray = newTray(image);
    const menu = newMenu([
      { label: 'Open', click: () => void win?.show() },
      { label: "Today's tasks", enabled: false },
      { type: 'separator' },
      { label: 'Quit', click: () => void app.quit() },
    ]);
    tray.setToolTip('Roadmap Mentor');
    tray.setContextMenu?.(menu);
    tray.on('click', () => void win?.show());
  }

  function destroyTray(): void {
    tray?.destroy();
    tray = null;
  }

  function handleClose(event: Event, hideToTray: boolean = settings.hideToTrayOnClose): void {
    if (!hideToTray) return;
    event.preventDefault();
    if (win) {
      void win.destroy();
      win = null;
    }
    ensureTray();
  }

  return { setWindow, ensureTray, destroyTray, handleClose };
}

export const electronTray = createTray(
  {
    newTray: (image) => new Tray(image) as TrayLike,
    newMenu: (template) => Menu.buildFromTemplate(template),
  },
  { hideToTrayOnClose: false },
);
