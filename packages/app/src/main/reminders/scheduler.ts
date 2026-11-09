export interface ClockLike {
  now(): number;
}

export interface ReminderSettings {
  enabled: boolean;
  time: string; // HH:mm
  eveningCheck: boolean;
  eveningTime: string;
}

function parseTime(s: string, base: Date): number {
  const [h, m] = s.split(':').map((x) => Number(x));
  const d = new Date(base);
  d.setHours(h, m, 0, 0);
  return d.getTime();
}

export function nextFireTime(
  settings: ReminderSettings,
  now: number,
  firedToday: Set<string>,
): number | null {
  if (!settings.enabled) return null;
  const base = new Date(now);
  const morning = parseTime(settings.time, base);
  const evening = parseTime(settings.eveningTime, base);
  const candidates: { key: string; t: number }[] = [];
  if (!firedToday.has(settings.time))
    candidates.push({ key: settings.time, t: morning <= now ? morning + 86400000 : morning });
  if (settings.eveningCheck && !firedToday.has(settings.eveningTime))
    candidates.push({
      key: settings.eveningTime,
      t: evening <= now ? evening + 86400000 : evening,
    });
  if (candidates.length === 0) return null;
  return Math.min(...candidates.map((c) => c.t));
}
