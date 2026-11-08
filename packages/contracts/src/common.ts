export type ISODate = string; // "2026-11-09"
export type ISODateTime = string; // "2026-11-09T14:03:00.000Z"

export type ErrorCode =
  | 'VALIDATION'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'PROVIDER_UNAVAILABLE'
  | 'PROVIDER_AUTH'
  | 'RATE_LIMITED'
  | 'NETWORK'
  | 'SECRET_STORE_UNAVAILABLE'
  | 'IMMUTABLE'
  | 'INTERNAL';

export interface AppError {
  code: ErrorCode;
  message: string;
  details?: unknown;
}

export type Result<T, E = AppError> = { ok: true; data: T } | { ok: false; error: E };

export interface Clock {
  now(): Date;
  today(): ISODate;
} // injected everywhere; tests use a fake
