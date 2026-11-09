import type { ISODate } from '@rm/contracts';

/** Local-date helpers. All arithmetic uses noon to avoid DST edge cases. */
export function parseIso(iso: ISODate): Date {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1, 12);
}

export function toIso(date: Date): ISODate {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function todayIso(): ISODate {
  return toIso(new Date());
}

export function addDays(iso: ISODate, days: number): ISODate {
  const date = parseIso(iso);
  date.setDate(date.getDate() + days);
  return toIso(date);
}

/** Whole days from `from` to `to`; positive when `to` is later. */
export function diffDays(from: ISODate, to: ISODate): number {
  const ms = parseIso(to).getTime() - parseIso(from).getTime();
  return Math.round(ms / 86_400_000);
}

export function weekdayShort(iso: ISODate): string {
  return parseIso(iso).toLocaleDateString(undefined, { weekday: 'short' });
}

export function formatDate(iso: ISODate): string {
  return parseIso(iso).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

export function formatDateLong(iso: ISODate): string {
  return parseIso(iso).toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

/** "HH:mm" that truncates to minutes, for reminder previews. */
export function formatTime(date: Date): string {
  return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}
