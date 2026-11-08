import type { Source, ResearchQuery } from '@rm/contracts';

export function rankAndFilterSources(
  sources: Source[],
  q: ResearchQuery,
  maxResults = 5,
): Source[] {
  // 1. Deduplicate by URL
  const uniqueMap = new Map<string, Source>();
  for (const src of sources) {
    if (!src.url) continue;
    if (!uniqueMap.has(src.url)) {
      uniqueMap.set(src.url, src);
    } else {
      // Keep higher score or answered one if duplicate
      const existing = uniqueMap.get(src.url)!;
      if ((src.score || 0) > (existing.score || 0) || (src.answered && !existing.answered)) {
        uniqueMap.set(src.url, src);
      }
    }
  }

  const cleaned = Array.from(uniqueMap.values());

  // 2. Filter out empty or very short excerpts (< 10 chars)
  const filtered = cleaned.filter((src) => {
    if (!src.excerpt || src.excerpt.length < 10) return false;
    return true;
  });

  // 3. Score and rank
  const keywords = new Set(q.keywords.map((k) => k.toLowerCase()));
  const topicLower = q.topic.toLowerCase();

  const scored = filtered.map((src) => {
    let rankScore = 0;
    if (src.answered) rankScore += 50;
    rankScore += Math.min(src.score || 0, 100);

    // Keyword overlap
    const titleLower = src.title.toLowerCase();
    const excerptLower = src.excerpt.toLowerCase();
    for (const kw of keywords) {
      if (titleLower.includes(kw)) rankScore += 20;
      if (excerptLower.includes(kw)) rankScore += 10;
    }
    if (titleLower.includes(topicLower) || excerptLower.includes(topicLower)) {
      rankScore += 30;
    }

    return { src, rankScore };
  });

  scored.sort((a, b) => b.rankScore - a.rankScore);

  // 4. Take maxResults and assign S1..Sn IDs
  const top = scored.slice(0, maxResults).map((item, index) => ({
    ...item.src,
    id: `S${index + 1}`,
  }));

  return top;
}
