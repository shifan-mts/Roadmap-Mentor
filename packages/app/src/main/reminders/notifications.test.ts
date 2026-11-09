import { describe, expect, it } from 'vitest';
import { createNotifier } from './notifications';
import type { AppSettings, TodayView } from '@rm/contracts';

function fakeNotifier() {
  const created: Electron.NotificationConstructorOptions[] = [];
  const shown: string[] = [];
  const n = {
    show() {
      shown.push('show');
    },
    on() {},
  };
  return {
    created,
    shown,
    newNotification: (opts: Electron.NotificationConstructorOptions) => {
      created.push(opts);
      return n;
    },
  };
}

describe('notifier', () => {
  it('shows morning notification with tasks when enabled', () => {
    const { created, shown, newNotification } = fakeNotifier();
    const { showMorningNotification } = createNotifier({ newNotification });
    const settings = {
      reminder: { enabled: true, time: '09:00', eveningCheck: false, eveningTime: '20:00' },
    } as unknown as AppSettings;
    const today = {
      date: '2026-11-09',
      tasks: [{ title: 'Task A' }, { title: 'Task B' }],
    } as unknown as TodayView;
    showMorningNotification(settings, today);
    expect(created.length).toBe(1);
    expect(created[0].title).toContain("Today's plan");
    expect(shown.length).toBe(1);
  });

  it('does not show morning notification when disabled', () => {
    const { created, newNotification } = fakeNotifier();
    const { showMorningNotification } = createNotifier({ newNotification });
    const settings = {
      reminder: { enabled: false, time: '09:00', eveningCheck: false, eveningTime: '20:00' },
    } as unknown as AppSettings;
    const today = { date: '2026-11-09', tasks: [] } as unknown as TodayView;
    showMorningNotification(settings, today);
    expect(created.length).toBe(0);
  });

  it('shows evening nudge when unfinished tasks remain', () => {
    const { created, newNotification } = fakeNotifier();
    const { showEveningNudge } = createNotifier({ newNotification });
    const settings = {
      reminder: { enabled: true, time: '09:00', eveningCheck: true, eveningTime: '20:00' },
    } as unknown as AppSettings;
    showEveningNudge(settings, 3);
    expect(created.length).toBe(1);
    expect(created[0].title).toBe('Evening nudge');
  });

  it('does not show evening nudge when nothing unfinished', () => {
    const { created, newNotification } = fakeNotifier();
    const { showEveningNudge } = createNotifier({ newNotification });
    const settings = {
      reminder: { enabled: true, time: '09:00', eveningCheck: true, eveningTime: '20:00' },
    } as unknown as AppSettings;
    showEveningNudge(settings, 0);
    expect(created.length).toBe(0);
  });
});
