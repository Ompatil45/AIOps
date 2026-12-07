import { afterEach, describe, expect, it, vi } from 'vitest'
import { passwordSchema, signupSchema, verifySchema } from '@/lib/schemas'
import { demoCredentials, mockAuth } from '@/lib/services/mock/auth'

afterEach(() => vi.useRealTimers())

describe('owner validation', () => {
  it('enforces length, letter and digit rules', () => {
    for (const password of ['Pass123', 'abcdefgh', '12345678', '1' + 'a'.repeat(128)]) expect(passwordSchema.safeParse(password).success).toBe(false)
    expect(passwordSchema.safeParse('Secure123').success).toBe(true)
  })
  it('validates confirmation and normalizes email', () => {
    const form = { name: 'Plant Owner', email: '  OWNER@DEMO.LOCAL ', password: 'Valid5678', confirm: 'Mismatch5', terms: true }
    expect(signupSchema.safeParse(form).success).toBe(false)
    expect(signupSchema.parse({ ...form, confirm: form.password }).email).toBe('owner@demo.local')
    expect(verifySchema.safeParse({ email: form.email, code: '2ab456' }).success).toBe(false)
  })
})
describe('mock account recovery', () => {
  it('locks login after five failed attempts and expires the lockout', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    for (let i = 0; i < 4; i++) await expect(mockAuth.login({ ...demoCredentials, password: 'Wrong123', remember: false })).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' })
    await expect(mockAuth.login({ ...demoCredentials, password: 'Wrong123', remember: false })).rejects.toMatchObject({ code: 'RATE_LIMITED', retryAfter: 900 })
    vi.setSystemTime(Date.now() + 15 * 60_000)
    await expect(mockAuth.login({ ...demoCredentials, remember: false })).resolves.toMatchObject({ user: { email: demoCredentials.email } })
  })
  it('returns the same challenge shape for unknown accounts and has no delivery', async () => {
    const result = await mockAuth.forgot('missing@demo.local')
    expect(result.expires_at).toEqual(expect.any(String))
    expect(mockAuth.mailbox('missing@demo.local', 'reset')).toBeNull()
    await expect(mockAuth.forgot('missing@demo.local')).rejects.toMatchObject({ code: 'RATE_LIMITED' })
  })
  it('invalidates codes after expiry and after five wrong attempts', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    await mockAuth.forgot(demoCredentials.email)
    const code = mockAuth.mailbox(demoCredentials.email, 'reset')!
    const wrong = code === '123456' ? '654321' : '123456'
    for (let i = 0; i < 4; i++) await expect(mockAuth.verify({ email: demoCredentials.email, code: wrong })).rejects.toMatchObject({ code: 'INVALID_CODE' })
    await expect(mockAuth.verify({ email: demoCredentials.email, code: wrong })).rejects.toMatchObject({ code: 'TOO_MANY_ATTEMPTS' })
    vi.setSystemTime(Date.now() + 600_001)
    await expect(mockAuth.verify({ email: demoCredentials.email, code })).rejects.toMatchObject({ code: 'CODE_EXPIRED' })
  })
  it('exchanges a valid code for a single-use reset token', async () => {
    await mockAuth.forgot(demoCredentials.email)
    const code = mockAuth.mailbox(demoCredentials.email, 'reset')!
    const { token } = await mockAuth.verify({ email: demoCredentials.email, code })
    await expect(mockAuth.verify({ email: demoCredentials.email, code })).rejects.toMatchObject({ code: 'INVALID_CODE' })
    const password = 'NewDemo123!'
    await mockAuth.reset(token, { password, confirm: password })
    await expect(mockAuth.reset(token, { password, confirm: password })).rejects.toMatchObject({ code: 'RESET_EXPIRED' })
    await expect(mockAuth.login({ ...demoCredentials, remember: false })).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' })
    await expect(mockAuth.login({ ...demoCredentials, password, remember: false })).resolves.toMatchObject({ user: { role: 'owner' } })
  })
})

