import type { ResearchQuery, Source } from '@rm/contracts';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_AGE_DAYS = 3650;
const OLD_BUT_VALUABLE_SCORE = 50;
const MIN_SCORE = -5;

function normalizedUrl(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.hash = '';
    return `${parsed.protocol.toLowerCase()}//${parsed.host.toLowerCase()}${parsed.pathname.replace(/\/$/, '')}`;
  } catch {
    return url.trim();
  }
}

function ageInDays(createdAt: string | undefined, now: Date): number {
  if (!createdAt) return Number.POSITIVE_INFINITY;
  const created = Date.parse(createdAt);
  if (!Number.isFinite(created)) return Number.POSITIVE_INFINITY;
  return Math.max(0, (now.getTime() - created) / DAY_MS);
}

function recencyBonus(ageDays: number): number {
  if (ageDays <= 365) return 20;
  if (ageDays <= 1095) return 10;
  if (ageDays <= MAX_AGE_DAYS) return 5;
  return 0;
}

export function rankAndFilterSources(
  sources: Source[],
  q: ResearchQuery,
  maxResults: number,
  now: Date,
): Source[] {
  const unique = new Map<string, Source>();

  for (const source of sources) {
    if (!source.url) continue;
    const key = normalizedUrl(source.url);
    const existing = unique.get(key);
    if (!existing) {
      unique.set(key, source);
      continue;
    }

    const sourceScore = source.score ?? 0;
    const existingScore = existing.score ?? 0;
    if (
      sourceScore > existingScore ||
      (sourceScore === existingScore && source.answered && !existing.answered)
    ) {
      unique.set(key, source);
    }
  }

  const filtered = [...unique.values()].filter((source) => {
    if (!source.excerpt || source.excerpt.length < 10) return false;
    if ((source.score ?? 0) < MIN_SCORE) return false;

    const age = ageInDays(source.createdAt, now);
    if (age > MAX_AGE_DAYS && (source.score ?? 0) < OLD_BUT_VALUABLE_SCORE) return false;
    return true;
  });

  const keywords = q.keywords.map((keyword) => keyword.toLowerCase()).filter(Boolean);
  const topic = q.topic.toLowerCase();

  const scored = filtered.map((source) => {
    const title = source.title.toLowerCase();
    const excerpt = source.excerpt.toLowerCase();
    let rankScore = Math.min(source.score ?? 0, 100);
    if (source.answered) rankScore += 50;
    rankScore += recencyBonus(ageInDays(source.createdAt, now));

    for (const keyword of keywords) {
      if (title.includes(keyword)) rankScore += 20;
      if (excerpt.includes(keyword)) rankScore += 10;
    }
    if (topic && (title.includes(topic) || excerpt.includes(topic))) rankScore += 30;

    return { source, rankScore };
  });

  scored.sort((a, b) => b.rankScore - a.rankScore || a.source.url.localeCompare(b.source.url));

  return scored
    .slice(0, Math.max(0, maxResults))
    .map(({ source }, index) => ({ ...source, id: `S${index + 1}` }));
}
