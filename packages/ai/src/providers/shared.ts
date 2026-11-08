import type { AppError, Result, SecretStore } from '@rm/contracts';

export const CLOUD_TIMEOUT_MS = 60_000;
export const OLLAMA_TIMEOUT_MS = 120_000;
export const OLLAMA_PROBE_TIMEOUT_MS = 5_000;

export async function fetchWithTimeout(
  fetchFn: typeof globalThis.fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  const external = init.signal ?? undefined;
  const onAbort = (): void => controller.abort();

  if (external) external.addEventListener('abort', onAbort, { once: true });

  try {
    return await fetchFn(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
    if (external) external.removeEventListener('abort', onAbort);
  }
}

export function mapHttpError(status: number, statusText: string, label: string): AppError {
  const code =
    status === 401 || status === 403
      ? 'PROVIDER_AUTH'
      : status === 429
        ? 'RATE_LIMITED'
        : 'PROVIDER_UNAVAILABLE';

  return {
    code,
    message: `${label} error: ${status} ${statusText}`.trim(),
  };
}

export function mapThrownError(error: unknown, label: string): AppError {
  const typed = error as {
    name?: string;
    message?: string;
    cause?: { code?: string };
  };

  if (typed.name === 'AbortError') {
    return { code: 'NETWORK', message: `${label} request timed out` };
  }

  const detail = typed.message ?? '';
  if (typed.cause?.code === 'ECONNREFUSED' || /ECONNREFUSED|connection refused/i.test(detail)) {
    return { code: 'PROVIDER_UNAVAILABLE', message: `${label} is not reachable` };
  }

  return {
    code: 'NETWORK',
    message: detail ? `${label} network error: ${detail}` : `${label} network error`,
  };
}

export async function readApiKey(
  secretStore: SecretStore,
  name: string,
  label: string,
): Promise<Result<string>> {
  if (!secretStore.available()) {
    return {
      ok: false,
      error: {
        code: 'SECRET_STORE_UNAVAILABLE',
        message: 'OS keyring is unavailable; API keys cannot be read.',
      },
    };
  }

  try {
    const key = await secretStore.get(name);
    if (!key?.trim()) {
      return {
        ok: false,
        error: { code: 'PROVIDER_AUTH', message: `${label} API key not configured` },
      };
    }
    return { ok: true, data: key.trim() };
  } catch {
    return {
      ok: false,
      error: {
        code: 'SECRET_STORE_UNAVAILABLE',
        message: 'Could not read the API key from the OS keyring.',
      },
    };
  }
}

export async function resolveModel(
  label: string,
  configured: string | undefined,
  listModels: () => Promise<string[]>,
): Promise<Result<string>> {
  const chosen = configured?.trim();
  if (chosen) return { ok: true, data: chosen };

  try {
    const models = await listModels();
    const first = models.map((model) => model.trim()).find(Boolean);
    if (first) return { ok: true, data: first };
  } catch {
    // The provider error below covers unreachable model listings.
  }

  return {
    ok: false,
    error: {
      code: 'PROVIDER_UNAVAILABLE',
      message: `No ${label} model configured. Choose one from listModels().`,
    },
  };
}
