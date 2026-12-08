import { ApiError, validate } from '@/lib/errors'
import { rangeSchema, scenarioSchema } from '@/lib/schemas'
import type { Services } from '../contracts'
import { mockAuth } from './auth'
import { DemoEngine } from './engine'
import { requireConnection } from './storage'

let engine: DemoEngine | undefined
function demo() { return engine ??= new DemoEngine() }
async function run<T>(fn: (source: DemoEngine) => T, allowError = true) {
  requireConnection()
  const source = demo()
  if (allowError) source.checkError()
  return fn(source)
}
export const mockServices: Services = {
  auth: mockAuth,
  machines: { list: () => run((s) => s.machines()), get: (id) => run((s) => s.machine(id)) },
  telemetry: { history: (id, range) => run((s) => s.history(id, validate(rangeSchema, range))) },
  logs: { list: () => run((s) => s.logList()) },
  anomalies: { list: () => run((s) => s.anomalies()), setStatus: (id, status) => run((s) => s.setAnomalyStatus(id, status)) },
  incidents: { list: () => run((s) => s.incidents()), get: (id) => run((s) => s.incident(id)) },
  maintenance: {
    predictions: () => run((s) => s.predictions()), orders: () => run((s) => s.orders()),
    create: (input) => run((s) => s.createOrder(input)), complete: (id) => run((s) => s.completeOrder(id)),
  },
  alerts: {
    list: () => run((s) => s.alerts()), setStatus: (id, status) => run((s) => s.setAlertStatus(id, status)),
    rules: () => run((s) => s.rules()), saveRule: (input, id) => run((s) => s.saveRule(input, id)), deleteRule: (id) => run((s) => s.deleteRule(id)),
  },
  system: { status: () => run((s) => s.status()), inject: (id, scenario) => run((s) => s.inject(id, validate(scenarioSchema, scenario))) },
  settings: {
    get: () => run((s) => s.settings(), false), update: (input) => run((s) => s.updateSettings(input), false),
    saveProviderKey: async () => { throw new ApiError('DEMO_KEY_DISABLED') },
  },
  live: { subscribe: (listener, connection) => demo().subscribe(listener, connection) },
}

