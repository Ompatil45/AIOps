import type { z } from 'zod'

const messages: Record<string, string> = {
  INVALID_CREDENTIALS: 'The email or password is incorrect.',
  EMAIL_EXISTS: 'An account already uses this email.',
  OWNER_EXISTS: 'This workspace already has an owner.',
  INVALID_CODE: 'That code is incorrect, expired, or already used.',
  CODE_EXPIRED: 'This code has expired. Request a new one.',
  TOO_MANY_ATTEMPTS: 'Too many attempts. Request a new code to continue.',
  RESET_EXPIRED: 'Your reset session expired. Request a new code.',
  SESSION_EXPIRED: 'Your session ended. Sign in to continue.',
  OFFLINE: 'You’re offline. Reconnect and try again.',
  TIMEOUT: 'The request timed out. Try again.',
  SERVER_ERROR: 'Something went wrong. Try again in a moment.',
  NOT_FOUND: 'This record could not be found.',
  MQTT_DEMO_ONLY: 'Switch to Demo mode to inject a fault.',
  DEMO_KEY_DISABLED: 'API keys can be saved when the backend is connected.',
}
export class ApiError extends Error {
  constructor(readonly code: string, message?: string, readonly fields?: Record<string, string>, readonly retryAfter?: number) {
    super(retryAfter ? `Try again in ${retryAfter} seconds.` : messages[code] ?? message ?? messages.SERVER_ERROR)
    this.name = 'ApiError'
  }
}
export function validate<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value)
  if (parsed.success) return parsed.data
  throw new ApiError('VALIDATION_ERROR', 'Check the highlighted fields.', Object.fromEntries(parsed.error.issues.map((issue) => [String(issue.path[0] ?? 'form'), issue.message])))
}
export function errorMessage(error: unknown) {
  return error instanceof ApiError ? error.message : messages.SERVER_ERROR
}

