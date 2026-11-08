# @rm/research

Stack Exchange and Hacker News adapters, normalization, ranking and a 24h cache.
Reddit is a post-release backlog item.

## Public API

- `StackExchangeAdapter`, `HackerNewsAdapter`.
- `createResearchService({ adapters, cache, clock })` with per-adapter timeouts.
- `StandardResearchService`.

## Test

`pnpm --filter @rm/research test`
