import { expect, it, vi } from 'vitest'
import { DemoEngine } from '@/lib/services/mock/engine'
import { incidentSchema, telemetrySchema } from '@/lib/schemas'
import type { LiveEvent, Metric, Scenario } from '@/types'
import { metricNames } from '@/lib/sensors'

it('generates seven days of bounded telemetry and correlated live evidence', () => {
  const engine = new DemoEngine()
  const machines = engine.machines()
  expect(machines).toHaveLength(12)
  const history = engine.history(machines[0].id, '7d')
  expect(history.length).toBeGreaterThan(200)
  expect(history.length).toBeLessThanOrEqual(300)
  expect(
    Date.parse(history.at(-1)!.ts) - Date.parse(history[0].ts),
  ).toBeGreaterThanOrEqual(7 * 86400_000 - 1000)
  expect(telemetrySchema.array().safeParse(history).success).toBe(true)
  for (const metric of metricNames) {
    expect(
      history.every((frame) => typeof frame.metrics[metric] === 'number'),
    ).toBe(true)
    expect(
      new Set(history.map((frame) => frame.metrics[metric])).size,
    ).toBeGreaterThan(1)
  }
  const events: LiveEvent[] = []
  const stop = engine.subscribe((event) => events.push(event))
  try {
    const incident = engine.inject(machines[0].id, 'bearing_wear')
    expect(incidentSchema.safeParse(incident).success).toBe(true)
    expect(new Set(events.map(({ type }) => type))).toEqual(
      new Set(['telemetry', 'logs', 'alerts', 'anomalies', 'incidents']),
    )
    expect(
      engine.anomalies().find((item) => item.machine_id === machines[0].id)
        ?.fault,
    ).toBe('bearing_wear')
    expect(
      engine.predictions().find((item) => item.machine_id === machines[0].id)
        ?.probability,
    ).toBeGreaterThan(0.6)
  } finally {
    stop()
  }
})
it('persists work orders and rule edits', () => {
  const engine = new DemoEngine()
  const order = engine.createOrder({
    machine_id: engine.machines()[0].id,
    title: 'Inspect bearing',
    notes: '',
  })
  expect(new DemoEngine().completeOrder(order.id).status).toBe('completed')
  const rule = engine.saveRule({
    name: 'Heat limit',
    threshold: 80,
    metric: 'temperature_c',
    severity: 'critical',
    enabled: true,
  })
  const reloaded = new DemoEngine()
  expect(reloaded.rules()).toContainEqual(rule)
  reloaded.deleteRule(rule.id)
  expect(new DemoEngine().rules()).not.toContainEqual(rule)
})

it('correlates the four additional sensor faults and applies the proximity minimum', () => {
  vi.useFakeTimers()
  const engine = new DemoEngine()
  const stop = engine.subscribe(() => undefined)
  try {
    const checks: Array<[Scenario, Metric, string]> = [
      ['abnormal_noise', 'acoustic_db', 'robot-01'],
      ['pressure_surge', 'pressure_kpa', 'press-05'],
      ['proximity_obstruction', 'proximity_mm', 'press-04'],
      ['excessive_strain', 'strain_ue', 'robot-06'],
    ]
    for (const [scenario, metric, machine] of checks) {
      const incident = engine.inject(machine, scenario)
      expect(incident.evidence).toHaveLength(2)
      expect(engine.anomalies()).toContainEqual(
        expect.objectContaining({
          machine_id: machine,
          metric,
          fault: scenario,
        }),
      )
      expect(engine.alerts()).toContainEqual(
        expect.objectContaining({ incident_id: incident.id }),
      )
    }
    expect(
      engine.alerts().some((alert) => alert.rule_id === 'rule-proximity_mm'),
    ).toBe(false)
    vi.advanceTimersByTime(20_000)
    expect(engine.machine('press-04').last.metrics.proximity_mm).toBeLessThan(8)
    expect(engine.alerts()).toContainEqual(
      expect.objectContaining({
        rule_id: 'rule-proximity_mm',
        machine_id: 'press-04',
      }),
    )
  } finally {
    stop()
    vi.useRealTimers()
  }
})

it('upgrades saved thresholds and default rules while preserving existing settings', () => {
  const engine = new DemoEngine()
  const settings = engine.settings()
  const key = 'aiops:plant:v1'
  const previous: Record<string, unknown> = JSON.parse(
    localStorage.getItem(key)!,
  )
  delete previous.sensorRulesVersion
  localStorage.setItem(
    key,
    JSON.stringify({
      ...previous,
      settings: {
        ...settings,
        thresholds: {
          temperature_c: 76,
          vibration_rms_mm_s: 4.5,
          current_a: 25,
        },
      },
      rules: engine.rules().filter((rule) => rule.metric === 'temperature_c'),
    }),
  )

  const migrated = new DemoEngine()
  expect(migrated.settings().thresholds).toMatchObject({
    temperature_c: 76,
    proximity_mm: 8,
  })
  expect(migrated.rules().map((rule) => rule.metric)).toEqual([
    'temperature_c',
    'acoustic_db',
    'pressure_kpa',
    'proximity_mm',
    'strain_ue',
  ])
  migrated.deleteRule('rule-proximity_mm')
  expect(
    new DemoEngine().rules().some((rule) => rule.metric === 'proximity_mm'),
  ).toBe(false)
})
