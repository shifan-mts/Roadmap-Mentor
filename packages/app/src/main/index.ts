import { app, BrowserWindow, Menu, Notification, shell, Tray } from 'electron';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { compose, defaultDataDir, type AppServices } from './composition';
import { registerIpc } from './ipc/register';
import { setAutostart } from './autostart';
import { createTray } from './reminders/tray';
import { createReminderDaemon } from './reminders/daemon';
import { createNotifier } from './reminders/notifications';

const isDev = !!process.env.VITE_DEV_SERVER_URL;

let mainWindow: BrowserWindow | null = null;
let services: AppServices | null = null;
let quitting = false;
let tray = createTray(
  {
    newTray: () => ({ setToolTip() {}, on() {}, destroy() {} }),
    newMenu: () => [] as unknown as Electron.Menu,
  },
  { hideToTrayOnClose: false },
);

function shouldHideToTray(): boolean {
  if (quitting) return false;
  return services?.core.repos.settings.get().hideToTrayOnClose ?? false;
}

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      preload: join(__dirname, '../preload/index.cjs'),
    },
  });

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());

  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    void win.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'));
  }

  win.on('close', (event) => {
    tray.handleClose(event as unknown as Event, shouldHideToTray());
  });

  return win;
}

function focusOrCreateWindow(): void {
  const wins = BrowserWindow.getAllWindows();
  if (wins.length) {
    wins[0].show();
    wins[0].focus();
  } else {
    mainWindow = createWindow();
    tray.setWindow(mainWindow);
  }
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', focusOrCreateWindow);

  app.whenReady().then(async () => {
    const svc = compose({ dataDir: defaultDataDir() });
    services = svc;
    const settingsRepo = svc.core.repos.settings;

    const notifier = createNotifier({
      newNotification: (opts) =>
        new Notification(opts) as unknown as { show: () => void; on: () => void },
    });

    const daemon = createReminderDaemon({
      getSettings: () => settingsRepo.get(),
      clock: svc.clock,
      notifier,
      getToday: async () => {
        const active = settingsRepo.get().activeRoadmapId ?? '';
        const result = await svc.core.tasks.today(active);
        return result.ok ? result.data : { date: '', tasks: [] };
      },
      getUnfinishedToday: async () => {
        const active = settingsRepo.get().activeRoadmapId ?? '';
        const result = await svc.core.tasks.today(active);
        const tasks = result.ok ? (result.data.tasks as { status: string }[]) : [];
        return tasks.filter((t) => t.status !== 'done').length;
      },
    });

    // Reminder edits in Settings must re-arm the scheduler immediately.
    registerIpc(svc, undefined, { onSettingsChange: () => daemon.reschedule() });

    tray = createTray(
      {
        newTray: (image) =>
          new Tray(image) as unknown as {
            setToolTip: () => void;
            setContextMenu?: (menu: Electron.Menu) => void;
            on: () => void;
            destroy: () => void;
          },
        newMenu: (template) => Menu.buildFromTemplate(template),
      },
      settingsRepo.get(),
    );

    if (settingsRepo.get().autostart) {
      try {
        setAutostart(homedir(), true);
      } catch {
        // best-effort
      }
    }

    mainWindow = createWindow();
    tray.setWindow(mainWindow);

    app.on('activate', focusOrCreateWindow);
  });

  app.on('before-quit', () => {
    quitting = true;
    tray.destroyTray();
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

export { shell, createWindow };
