import type { Result } from '@rm/contracts';

/** Turn a Result into a value or a thrown Error that TanStack Query can surface. */
export function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(result.error.message);
  return result.data;
}
