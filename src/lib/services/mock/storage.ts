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
export async function delay() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false)
    throw new ApiError('OFFLINE')
  const duration =
    process.env.NODE_ENV === 'test' ? 0 : 150 + Math.random() * 450
  await new Promise((resolve) => setTimeout(resolve, duration))
  if (typeof navigator !== 'undefined' && navigator.onLine === false)
    throw new ApiError('OFFLINE')
}
