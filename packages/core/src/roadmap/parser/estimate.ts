const ESTIMATE_PATTERN = /^(?:(\d+)h)?(?:(\d+)m)?$/;

export function parseEstimateMinutes(raw: string): number | null {
  const value = raw.trim().toLowerCase().replace(/\s+/g, '');
  const match = ESTIMATE_PATTERN.exec(value);
  if (!match) return null;

  const hours = match[1];
  const minutes = match[2];
  if (hours === undefined && minutes === undefined) return null;

  return Number(hours ?? 0) * 60 + Number(minutes ?? 0);
}
