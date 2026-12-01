import { powerMonitor } from 'electron';
import type { AppSettings, TodayView } from '@rm/contracts';
import type { Clock } from '@rm/contracts';
import { nextFireTime } from './scheduler';
import type { Notifier } from './notifications';

function slotTime(s: string, base: Date): number {
  const [h, m] = s.split(':').map((x) => Number(x));
  const d = new Date(base);
  d.setHours(h, m, 0, 0);
  return d.getTime();
}

export interface ReminderDaemonDeps {
  getSettings: () => AppSettings;
  clock: Clock;
  notifier: Notifier;
  getToday: () => Promise<{ date: string; tasks: { title: string }[] }>;
  getUnfinishedToday: () => Promise<number>;
}

export function createReminderDaemon(deps: ReminderDaemonDeps) {
  const { getSettings, clock, notifier, getToday, getUnfinishedToday } = deps;
  let timer: ReturnType<typeof setTimeout> | null = null;

  function schedule(): void {
    if (timer) clearTimeout(timer);
    const settings = getSettings();
    if (!settings.reminder.enabled) return;
    const fired = new Set<string>();
    const now = clock.now().getTime();
    const t = nextFireTime(settings.reminder, now, fired);
    if (t === null) return;
    timer = setTimeout(async () => {
      const today = new Date(now);
      const morning = slotTime(settings.reminder.time, today);
      const evening = slotTime(settings.reminder.eveningTime, today);
      const isEvening = Math.abs(t - evening) < Math.abs(t - morning);
      if (isEvening) {
        const unfinished = await getUnfinishedToday();
        notifier.showEveningNudge(settings, unfinished);
      } else {
        const view = await getToday();
        notifier.showMorningNotification(settings, view as unknown as TodayView);
      }
      schedule();
    }, t - now);
  }

  function reschedule(): void {
    schedule();
  }

  function stop(): void {
    if (timer) clearTimeout(timer);
    timer = null;
  }

  powerMonitor.on('resume', reschedule);
  schedule();

  return { stop, reschedule };
}
