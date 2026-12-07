import { expect, it } from 'vitest'
import { DemoEngine } from '@/lib/services/mock/engine'
import { incidentSchema, telemetrySchema } from '@/lib/schemas'
import type { LiveEvent } from '@/types'

it('generates seven days of bounded telemetry and correlated live evidence', () => {
  const engine = new DemoEngine()
  const machines = engine.machines()
  expect(machines).toHaveLength(12)
  const history = engine.history(machines[0].id, '7d')
  expect(history.length).toBeGreaterThan(200)
  expect(history.length).toBeLessThanOrEqual(300)
  expect(Date.parse(history.at(-1)!.ts) - Date.parse(history[0].ts)).toBeGreaterThanOrEqual(7 * 86400_000 - 1000)
  expect(telemetrySchema.array().safeParse(history).success).toBe(true)
  const events: LiveEvent[] = []
  const stop = engine.subscribe((event) => events.push(event))
  try {
    const incident = engine.inject(machines[0].id, 'bearing_wear')
    expect(incidentSchema.safeParse(incident).success).toBe(true)
    expect(new Set(events.map(({ type }) => type))).toEqual(new Set(['telemetry', 'logs', 'alerts', 'anomalies', 'incidents']))
    expect(engine.anomalies().find((item) => item.machine_id === machines[0].id)?.fault).toBe('bearing_wear')
    expect(engine.predictions().find((item) => item.machine_id === machines[0].id)?.probability).toBeGreaterThan(0.6)
  } finally { stop() }
})
it('persists work orders and rule edits', () => {
  const engine = new DemoEngine()
  const order = engine.createOrder({ machine_id: engine.machines()[0].id, title: 'Inspect bearing', notes: '' })
  expect(new DemoEngine().completeOrder(order.id).status).toBe('completed')
  const rule = engine.saveRule({ name: 'Heat limit', threshold: 80, metric: 'temperature_c', severity: 'critical', enabled: true })
  const reloaded = new DemoEngine()
  expect(reloaded.rules()).toContainEqual(rule)
  reloaded.deleteRule(rule.id)
  expect(new DemoEngine().rules()).not.toContainEqual(rule)
})

