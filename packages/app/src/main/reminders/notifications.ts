import type { AppSettings, TodayView } from '@rm/contracts';
import { Notification } from 'electron';

export interface NotificationLike {
  show(): void;
  on(event: string, listener: (...args: unknown[]) => void): void;
}

export interface NotifierDeps {
  newNotification: (opts: Electron.NotificationConstructorOptions) => NotificationLike;
}

export function createNotifier(deps: NotifierDeps) {
  const { newNotification } = deps;

  function formatTasks(tasks: TodayView['tasks']): string {
    const titles = tasks.slice(0, 3).map((t) => t.title);
    const rest = tasks.length - 3;
    return rest > 0 ? `${titles.join(', ')} and ${rest} more` : titles.join(', ');
  }

  function showMorningNotification(settings: AppSettings, today: TodayView): void {
    if (!settings.reminder.enabled) return;
    const taskList = today.tasks.length > 0 ? formatTasks(today.tasks) : 'no tasks';
    const n = newNotification({
      title: `Today's plan (${today.date})`,
      body: taskList,
      silent: false,
    });
    void n.show();
  }

  function showEveningNudge(settings: AppSettings, unfinished: number): void {
    if (!settings.reminder.enabled || !settings.reminder.eveningCheck) return;
    if (unfinished <= 0) return;
    const n = newNotification({
      title: 'Evening nudge',
      body: `${unfinished} task(s) still unfinished today`,
      silent: false,
    });
    void n.show();
  }

  return { showMorningNotification, showEveningNudge };
}

export const electronNotifier = createNotifier({
  newNotification: (opts) => new Notification(opts) as NotificationLike,
});

export type Notifier = ReturnType<typeof createNotifier>;
