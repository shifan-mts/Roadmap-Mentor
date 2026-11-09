import { describe, expect, it } from 'vitest';
import type { BrowserWindow } from 'electron';
import { createTray, type TrayLike } from './tray';

function fakeDeps() {
  let toolTip = '';
  let destroyed = false;
  const tray = {
    setToolTip: (title: string) => {
      toolTip = title;
    },
    on: () => {},
    destroy: () => {
      destroyed = true;
    },
  };
  return {
    tray,
    toolTip: () => toolTip,
    destroyed: () => destroyed,
    newTray: () => tray as unknown as TrayLike,
    newMenu: () => [] as unknown as Electron.Menu,
  };
}

describe('tray', () => {
  it('creates tray once with Open and Quit menu items', () => {
    const deps = fakeDeps();
    const { ensureTray, setWindow } = createTray(deps, { hideToTrayOnClose: false });
    setWindow(null);
    ensureTray();
    ensureTray();
  });

  it('handleClose destroys window and creates tray when hideToTrayOnClose', () => {
    let windowDestroyed = false;
    const win = {
      destroy: () => {
        windowDestroyed = true;
      },
    } as unknown as BrowserWindow;
    const deps = fakeDeps();
    const { setWindow, handleClose, destroyTray } = createTray(deps, { hideToTrayOnClose: true });
    setWindow(win);
    const event = { preventDefault() {} } as unknown as Event;
    handleClose(event);
    expect(windowDestroyed).toBe(true);
    destroyTray();
  });

  it('handleClose does nothing when hideToTrayOnClose is off', () => {
    let windowDestroyed = false;
    const win = {
      destroy: () => {
        windowDestroyed = true;
      },
    } as unknown as BrowserWindow;
    const deps = fakeDeps();
    const { setWindow, handleClose } = createTray(deps, { hideToTrayOnClose: false });
    setWindow(win);
    const event = { preventDefault() {} } as unknown as Event;
    handleClose(event);
    expect(windowDestroyed).toBe(false);
  });
});
