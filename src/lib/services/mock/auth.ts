import { z } from 'zod'
import { ApiError, validate } from '@/lib/errors'
import { iso } from '@/lib/format'
import { changePasswordSchema, emailSchema, loginSchema, normalizeEmail, resetSchema, sessionSchema, signupSchema, userSchema, verifySchema } from '@/lib/schemas'
import type { AuthSession, Challenge, ChangePasswordInput, LoginInput, ResetInput, SignupInput, SignupResult, User, VerifyInput } from '@/types'
import type { AuthService, EmailSender } from '../contracts'
import { requireConnection, read, write } from './storage'

export const demoCredentials = { email: 'owner@demo.local', password: 'Demo@12345' }
export const requiresEmailVerification = process.env.NEXT_PUBLIC_REQUIRE_EMAIL_VERIFICATION_ON_SIGNUP === 'true'
const minute = 60_000
const accountKey = 'aiops:owner:v1'
const sessionKey = 'aiops:session:v1'
const user: User = { id: 'owner', name: 'Demo Owner', email: demoCredentials.email, role: 'owner' }
const accountSchema = z.object({ user: userSchema, salt: z.string(), hash: z.string() })
const rateSchema = z.object({ count: z.number(), until: z.number() })
const codeRecordSchema = z.object({ email: z.string(), hash: z.string(), salt: z.string(), expires: z.number(), resend: z.number(), attempts: z.number(), eligible: z.boolean() })
const tokenSchema = z.object({ hash: z.string(), email: z.string(), expires: z.number() })
const challengeKey = (purpose: Purpose, email: string) => 'aiops:challenge:' + purpose + ':' + email
type Purpose = 'reset' | 'signup'
type Account = z.infer<typeof accountSchema>
const storageTypes = ['localStorage', 'sessionStorage'] as const
const hex = (data: ArrayBuffer | Uint8Array) => Array.from(new Uint8Array(data instanceof Uint8Array ? data.buffer : data), (byte) => byte.toString(16).padStart(2, '0')).join('')
const entropy = () => hex(crypto.getRandomValues(new Uint8Array(16)))
const encoder = new TextEncoder()
const digest = async (text: string) => hex(await crypto.subtle.digest('SHA-256', encoder.encode(text)))
async function passwordHash(password: string, salt: string) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits'])
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: encoder.encode(salt), iterations: 120_000, hash: 'SHA-256' }, key, 256))
}
function equal(first: string, second: string) {
  let diff = first.length ^ second.length
  for (let i = 0; i < first.length; i++) diff |= first.charCodeAt(i) ^ (second.charCodeAt(i) || 0)
  return diff === 0
}
class DemoEmailSender implements EmailSender {
  private readonly messages = new Map<string, { code: string; expires: number }>()
  send(email: string, code: string, purpose: Purpose, expires: number) {
    this.messages.set(purpose + ':' + email, { code, expires })
    console.info('[AIOps dev mailbox]', purpose, code)
  }
  latest(email: string, purpose: Purpose) {
    const entry = this.messages.get(purpose + ':' + email)
    return entry && entry.expires > Date.now() ? entry.code : null
  }
  remove(email: string, purpose: Purpose) { this.messages.delete(purpose + ':' + email) }
}
const sender = new DemoEmailSender()
const activeUser = () => read(accountKey, accountSchema)?.user ?? user
const rateKey = (action: string, key: string) => 'aiops:rate:' + action + ':' + key
function requireBudget(action: string, key: string, max: number) {
  const current = read(rateKey(action, key), rateSchema)
  if (current && current.until > Date.now() && current.count >= max) {
    throw new ApiError('RATE_LIMITED', undefined, undefined, Math.ceil((current.until - Date.now()) / 1000))
  }
}
function count(action: string, key: string, duration: number) {
  const storageKey = rateKey(action, key)
  const current = read(storageKey, rateSchema)
  const now = Date.now()
  write(storageKey, current && current.until > now ? { ...current, count: current.count + 1 } : { count: 1, until: now + duration })
}
function clearSession() {
  storageTypes.forEach((type) => window[type].removeItem(sessionKey))
  document.cookie = 'aiops_demo=; Path=/; SameSite=Lax; Max-Age=0'
}
function session(current: User, remember: boolean) {
  clearSession()
  const lifetime = remember ? 7 * 24 * 60 * minute : 8 * 60 * minute
  const result = { user: current, expires_at: iso(Date.now() + lifetime) }
  write(sessionKey, result, remember ? 'localStorage' : 'sessionStorage')
  document.cookie = 'aiops_demo=1; Path=/; SameSite=Lax' + (remember ? '; Max-Age=' + lifetime / 1000 : '') + (location.protocol === 'https:' ? '; Secure' : '')
  return result
}
async function testPassword(password: string, account?: Account) {
  if (!account) return equal(await digest(password), await digest(demoCredentials.password))
  return equal(await passwordHash(password, account.salt), account.hash)
}
async function makeAccount(current: User, password: string) {
  const salt = entropy()
  return { user: current, salt, hash: await passwordHash(password, salt) }
}
async function issueCode(email: string, purpose: Purpose, eligible: boolean): Promise<Challenge> {
  const key = challengeKey(purpose, email)
  const previous = read(key, codeRecordSchema)
  const now = Date.now()
  if (previous && previous.resend > now) {
    throw new ApiError('RATE_LIMITED', undefined, undefined, Math.ceil((previous.resend - now) / 1000))
  }
  requireBudget('send-' + purpose, email, 5)
  count('send-' + purpose, email, 15 * minute)
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0')
  const salt = entropy()
  const expires = now + 10 * minute
  const resend = now + 30_000
  if (purpose === 'reset') localStorage.removeItem('aiops:reset:' + email)
  write(key, { email, hash: await digest(salt + code), salt, expires, resend, attempts: 0, eligible })
  if (eligible) sender.send(email, code, purpose, expires)
  return { expires_at: iso(expires), resend_at: iso(resend) }
}
async function checkCode(input: VerifyInput, purpose: Purpose) {
  const { email, code } = validate(verifySchema, input)
  const key = challengeKey(purpose, email)
  const record = read(key, codeRecordSchema)
  if (!record) throw new ApiError('INVALID_CODE')
  if (record.expires <= Date.now()) throw new ApiError('CODE_EXPIRED')
  if (record.attempts >= 5) throw new ApiError('TOO_MANY_ATTEMPTS')
  requireBudget('verify-' + purpose, email, 15)
  count('verify-' + purpose, email, 15 * minute)
  write(key, { ...record, attempts: record.attempts + 1 })
  const candidate = await digest(record.salt + code)
  if (read(key, codeRecordSchema)?.hash !== record.hash || !record.eligible || !equal(candidate, record.hash)) {
    throw new ApiError(record.attempts >= 4 ? 'TOO_MANY_ATTEMPTS' : 'INVALID_CODE')
  }
  localStorage.removeItem(key)
  sender.remove(email, purpose)
  return email
}
function currentSession(): AuthSession | null {
  const current = storageTypes.map((type) => read(sessionKey, sessionSchema, type)).find(Boolean)
  if (current && Date.parse(current.expires_at) > Date.now() && current.user.email === activeUser().email) return current
  clearSession()
  return null
}

export const mockAuth: AuthService = {
  async login(input: LoginInput) {
    requireConnection()
    const { email, password, remember } = validate(loginSchema, input)
    requireBudget('login', 'device', 5)
    const account = read(accountKey, accountSchema)
    const current = account?.user ?? user
    if (!(await testPassword(password, account)) || email !== current.email) {
      count('login', 'device', 15 * minute)
      requireBudget('login', 'device', 5)
      throw new ApiError('INVALID_CREDENTIALS')
    }
    localStorage.removeItem(rateKey('login', 'device'))
    return session(current, remember)
  },
  async signup(input: SignupInput): Promise<SignupResult> {
    requireConnection()
    const values = validate(signupSchema, input)
    requireBudget('signup', 'device', 5)
    count('signup', 'device', 15 * minute)
    if (values.email === activeUser().email) throw new ApiError('EMAIL_EXISTS', undefined, { email: 'An account already uses this email.' })
    if (read(accountKey, accountSchema)) throw new ApiError('OWNER_EXISTS')
    const next = await makeAccount({ ...user, name: values.name, email: values.email }, values.password)
    if (read(accountKey, accountSchema)) throw new ApiError('OWNER_EXISTS')
    if (requiresEmailVerification) {
      const challenge = await issueCode(values.email, 'signup', true)
      write('aiops:pending-owner', next, 'sessionStorage')
      return { email: values.email, challenge }
    }
    write(accountKey, next)
    return { session: session(next.user, false) }
  },
  async logout() { clearSession() },
  async me() { return currentSession() },
  async refresh() {
    const current = currentSession()
    if (!current) throw new ApiError('SESSION_EXPIRED')
    return session(current.user, Boolean(read(sessionKey, sessionSchema)))
  },
  async forgot(value: string) {
    requireConnection()
    const email = validate(emailSchema, value)
    return issueCode(email, 'reset', email === activeUser().email)
  },
  async verify(input: VerifyInput) {
    requireConnection()
    const email = await checkCode(input, 'reset')
    const token = entropy()
    const expires = Date.now() + 5 * minute
    write('aiops:reset:' + email, { email, hash: await digest(token), expires })
    return { token, expires_at: iso(expires) }
  },
  async reset(token: string, input: ResetInput) {
    requireConnection()
    const { password } = validate(resetSchema, input)
    const current = activeUser()
    const key = 'aiops:reset:' + current.email
    const record = read(key, tokenSchema)
    if (!record || record.expires <= Date.now() || !equal(record.hash, await digest(token))) throw new ApiError('RESET_EXPIRED')
    const account = await makeAccount(current, password)
    if (read(key, tokenSchema)?.hash !== record.hash || record.expires <= Date.now() || activeUser().email !== current.email) throw new ApiError('RESET_EXPIRED')
    localStorage.removeItem(key)
    write(accountKey, account)
    clearSession()
  },
  async verifyEmail(input: VerifyInput) {
    requireConnection()
    const pending = read('aiops:pending-owner', accountSchema, 'sessionStorage')
    if (!pending || pending.user.email !== normalizeEmail(input.email)) throw new ApiError('INVALID_CODE')
    const email = await checkCode(input, 'signup')
    if (email !== pending.user.email || read(accountKey, accountSchema)) throw new ApiError('OWNER_EXISTS')
    write(accountKey, pending)
    sessionStorage.removeItem('aiops:pending-owner')
    return session(pending.user, false)
  },
  async resendVerification(value: string) {
    requireConnection()
    const email = validate(emailSchema, value)
    const pending = read('aiops:pending-owner', accountSchema, 'sessionStorage')
    return issueCode(email, 'signup', pending?.user.email === email)
  },
  async changePassword(input: ChangePasswordInput) {
    requireConnection()
    const current = currentSession()
    if (!current) throw new ApiError('SESSION_EXPIRED')
    const values = validate(changePasswordSchema, input)
    requireBudget('change', current.user.email, 5)
    if (!(await testPassword(values.current, read(accountKey, accountSchema)))) {
      count('change', current.user.email, 15 * minute)
      throw new ApiError('INVALID_CREDENTIALS', undefined, { current: 'The current password is incorrect.' })
    }
    write(accountKey, await makeAccount(current.user, values.password))
    localStorage.removeItem('aiops:reset:' + current.user.email)
  },
  mailbox(email, purpose) { return sender.latest(normalizeEmail(email), purpose) },
}

