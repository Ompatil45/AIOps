import { z } from 'zod'
import { ApiError } from '@/lib/errors'
import * as s from '@/lib/schemas'
import type { Services } from '../contracts'

const base = process.env.NEXT_PUBLIC_API_BASE ?? '/api/v1'
function csrfToken() {
  return document.cookie.split('; ').find((part) => part.startsWith('aiops_csrf='))?.slice('aiops_csrf='.length) ?? ''
}
async function request<T>(path: string, schema: z.ZodType<T>, method = 'GET', body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(base + path, {
      method, credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(9000),
      headers: { Accept: 'application/json', ...(method !== 'GET' ? { 'X-CSRF-Token': csrfToken() } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch (error) {
    if (!navigator.onLine) throw new ApiError('OFFLINE')
    if (error instanceof DOMException && error.name === 'TimeoutError') throw new ApiError('TIMEOUT')
    throw new ApiError('SERVER_ERROR')
  }
  const payload: unknown = response.status === 204 ? undefined : await response.json().catch(() => undefined)
  if (!response.ok) {
    const parsed = s.errorSchema.safeParse(payload)
    if (parsed.success) {
      const { code, message, fields, retry_after } = parsed.data.error
      throw new ApiError(code, response.status >= 500 ? undefined : message, fields, retry_after)
    }
    throw new ApiError(response.status === 401 ? 'SESSION_EXPIRED' : 'SERVER_ERROR')
  }
  const result = schema.safeParse(payload)
  if (!result.success) throw new ApiError('SERVER_ERROR')
  return result.data
}
const post = <T>(path: string, schema: z.ZodType<T>, body?: unknown) => request(path, schema, 'POST', body)
const idPath = (path: string, id: string) => path + '/' + encodeURIComponent(id)
const empty = z.unknown().transform(() => undefined)

export const apiServices: Services = {
  auth: {
    login: (input) => post('/auth/login', s.sessionSchema, input),
    signup: (input) => post('/auth/signup', s.signupResultSchema, input),
    logout: () => post('/auth/logout', empty),
    refresh: () => post('/auth/refresh', s.sessionSchema),
    async me() {
      try { return await request('/auth/me', s.sessionSchema) } catch (error) {
        if (error instanceof ApiError && error.code === 'SESSION_EXPIRED') {
          try { return await this.refresh() } catch (refreshError) {
            if (refreshError instanceof ApiError && refreshError.code === 'SESSION_EXPIRED') return null
            throw refreshError
          }
        }
        throw error
      }
    },
    forgot: (email) => post('/auth/forgot-password', s.challengeSchema, { email }),
    verify: (input) => post('/auth/verify-code', s.verifiedSchema, input),
    reset: (token, input) => post('/auth/reset-password', empty, { ...input, token }),
    verifyEmail: (input) => post('/auth/verify-email', s.sessionSchema, input),
    resendVerification: (email) => post('/auth/resend-verification', s.challengeSchema, { email }),
    changePassword: (input) => post('/auth/change-password', empty, input),
    mailbox: () => null,
  },
  machines: { list: () => request('/machines', s.machineSchema.array()), get: (id) => request(idPath('/machines', id), s.machineSchema) },
  telemetry: { history: (id, range) => request(idPath('/machines', id) + '/telemetry?range=' + range, s.telemetrySchema.array()) },
  logs: { list: () => request('/logs', s.logSchema.array()) },
  anomalies: {
    list: () => request('/anomalies', s.anomalySchema.array()),
    setStatus: (id, status) => request(idPath('/anomalies', id), s.anomalySchema, 'PATCH', { status }),
  },
  incidents: { list: () => request('/incidents', s.incidentSchema.array()), get: (id) => request(idPath('/incidents', id), s.incidentSchema) },
  maintenance: {
    predictions: () => request('/predictions', s.predictionSchema.array()), orders: () => request('/workorders', s.workOrderSchema.array()),
    create: (input) => post('/workorders', s.workOrderSchema, input),
    complete: (id) => request(idPath('/workorders', id), s.workOrderSchema, 'PATCH', { status: 'completed' }),
  },
  alerts: {
    list: () => request('/alerts', s.alertSchema.array()),
    setStatus: (id, status) => request(idPath('/alerts', id), s.alertSchema, 'PATCH', { status }),
    rules: () => request('/alert-rules', s.ruleSchema.array()),
    saveRule: (input, id) => id ? request(idPath('/alert-rules', id), s.ruleSchema, 'PATCH', input) : post('/alert-rules', s.ruleSchema, input),
    deleteRule: (id) => request(idPath('/alert-rules', id), empty, 'DELETE'),
  },
  system: {
    status: () => request('/system/status', s.systemSchema),
    inject: (machineId, scenario) => post('/simulator/scenario', s.incidentSchema, { machine_id: machineId, scenario }),
  },
  settings: {
    get: () => request('/settings', s.settingsSchema),
    update: (input) => request('/settings', s.settingsSchema, 'PUT', input),
    saveProviderKey: (key) => request('/settings/provider-key', empty, 'PUT', { key }),
  },
  live: {
    subscribe(listener, connection) {
      let socket: WebSocket | undefined
      let reconnect: ReturnType<typeof setTimeout>
     let retries = 0
      let stopped = false
      let lastSeen = Date.now()
      const url = process.env.NEXT_PUBLIC_WS_URL || new URL('/ws/live', location.origin.replace(/^http/, 'ws')).href
      const connect = () => {
        if (stopped) return
        socket = new WebSocket(url)
        socket.onopen = () => { retries = 0; lastSeen = Date.now(); connection?.(true) }
        socket.onmessage = (message: MessageEvent<string>) => {
          try {
            const payload: unknown = JSON.parse(message.data)
            const event = s.streamSchema.safeParse(payload)
            if (event.success) { lastSeen = Date.now(); listener(event.data) }
          } catch { /* Ignore malformed messages. */ }
        }
        socket.onclose = () => {
          connection?.(false)
          if (!stopped) reconnect = setTimeout(connect, Math.min(30_000, 750 * 2 ** retries++))
        }
      }
      connect()
      const watch = setInterval(() => {
        if (socket?.readyState === WebSocket.OPEN) {
          if (Date.now() - lastSeen > 45_000) socket.close()
          else socket.send(JSON.stringify({ type: 'ping' }))
        }
      }, 15_000)
      return () => { stopped = true; clearTimeout(reconnect); clearInterval(watch); socket?.close() }
    },
  },
}

