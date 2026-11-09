import type { z } from 'zod';
import type { Result, AppError } from '@rm/contracts';

function isResult(v: unknown): v is { ok: boolean } {
  return v !== null && typeof v === 'object' && 'ok' in v;
}

export function wrapHandler<T extends unknown[], R>(
  fn: (...args: T) => Promise<Result<R> | R> | Result<R> | R,
): (...args: T) => Promise<Result<R>> {
  return async (...args: T): Promise<Result<R>> => {
    try {
      const data = await fn(...args);
      if (isResult(data)) return data as unknown as Result<R>;
      return { ok: true, data };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      return { ok: false, error: { code: 'INTERNAL', message } };
    }
  };
}

export function validateInput<T extends z.ZodTypeAny>(
  schema: T,
  input: unknown,
): { ok: true; data: z.infer<T> } | { ok: false; error: AppError } {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    return {
      ok: false,
      error: { code: 'VALIDATION', message: `Invalid input: ${issues}` },
    };
  }
  return { ok: true, data: parsed.data };
}
