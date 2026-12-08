import type { z } from 'zod'
import { ApiError } from '@/lib/errors'

export function read<T>(
  key: string,
  schema: z.ZodType<T>,
  storage: 'localStorage' | 'sessionStorage' = 'localStorage',
): T | undefined {
  try {
    const item = window[storage].getItem(key)
    if (!item) return
    const parsed = schema.safeParse(JSON.parse(item))
    return parsed.success ? parsed.data : undefined
  } catch {
    return undefined
  }
}
export function write(
  key: string,
  value: unknown,
  storage: 'localStorage' | 'sessionStorage' = 'localStorage',
) {
  window[storage].setItem(key, JSON.stringify(value))
}
export function requireConnection() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false)
    throw new ApiError('OFFLINE')
}
