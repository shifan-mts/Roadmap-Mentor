# @rm/ai

Provider adapters, token-budgeted context builder and `MentorService`.
No Electron, no direct database access, no AI SDKs.

## Public API

- `StandardProviderRegistry` and the Ollama/Gemini/OpenAI/Claude providers.
- `createMentorService(deps)` for preview, run, repair and fallback.
- `PROMPT_VERSION` for report/export metadata.

## Test

`pnpm --filter @rm/ai test`
