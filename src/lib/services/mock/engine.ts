import { z } from 'zod'
import { ApiError, validate } from '@/lib/errors'
import { iso, metricInfo } from '@/lib/format'
import {
  crossesThreshold,
  defaultThresholds,
  isMinimumThreshold,
} from '@/lib/sensors'
import {
  alertSchema,
  anomalySchema,
  incidentSchema,
  logSchema,
  metricNames,
  ruleInputSchema,
  ruleSchema,
  settingsSchema,
  statusSchema,
  workOrderInputSchema,
  workOrderSchema,
} from '@/lib/schemas'
import type {
  Alert,
  AlertRule,
  Anomaly,
  Incident,
  LiveEvent,
  Log,
  Machine,
  Metric,
  Prediction,
  Range,
  RuleInput,
  Scenario,
  Settings,
  Status,
  SystemStatus,
  Telemetry,
  WorkOrder,
  WorkOrderInput,
} from '@/types'
import { scenarios } from './scenarios'
import { read, write } from './storage'

export const focusMachineId = 'press-04'
const engine = 'rule_based' as const
const second = 1000
const day = 86_400_000
const span: Record<Range, number> = {
  live: 120_000,
  '15m': 900_000,
  '1h': 3_600_000,
  '24h': day,
  '7d': 7 * day,
}
const seedMachines = [
  ['press-04', 'Press-4', 'Hydraulic press'],
  ['robot-01', 'Weld Robot-1', 'Welding robot'],
  ['cnc-02', 'CNC Mill-2', 'CNC mill'],
  ['conveyor-03', 'Conveyor-3', 'Conveyor'],
  ['press-05', 'Press-5', 'Hydraulic press'],
  ['robot-06', 'Weld Robot-6', 'Welding robot'],
  ['cnc-07', 'CNC Mill-7', 'CNC mill'],
  ['conveyor-08', 'Conveyor-8', 'Conveyor'],
  ['press-09', 'Press-9', 'Hydraulic press'],
  ['robot-10', 'Weld Robot-10', 'Welding robot'],
  ['cnc-11', 'CNC Mill-11', 'CNC mill'],
  ['conveyor-12', 'Conveyor-12', 'Conveyor'],
] as const
const logTemplates = [
  ['gateway', 'INFO', 'Telemetry batch forwarded'],
  ['network', 'DEBUG', 'Broker round-trip measurement recorded'],
  ['mes', 'INFO', 'Production cycle completed'],
  ['stm32', 'DEBUG', 'Sensor samples accepted'],
  ['mqtt', 'INFO', 'QoS 1 acknowledgement received'],
  ['scada', 'WARN', 'Poll cycle exceeded nominal latency'],
  ['plc', 'INFO', 'Drive running within operating range'],
  ['deployment', 'INFO', 'Controller profile validated'],
] as const
const defaultSettings: Settings = {
  mode: 'demo',
  speed: 1,
  paused: false,
  random_faults: true,
  simulate_error: false,
  provider: 'none',
  units: 'metric',
  thresholds: defaultThresholds,
  critical_toasts: true,
}
const defaultRules: AlertRule[] = metricNames.map((metric) => ({
  id: `rule-${metric}`,
  name: `${metricInfo[metric].label} threshold`,
  metric,
  threshold: defaultSettings.thresholds[metric],
  severity: metric === 'vibration_rms_mm_s' ? 'critical' : 'warning',
  enabled: true,
}))
const stateSchema = z.object({
  settings: settingsSchema,
  sensorRulesVersion: z.literal(1).optional(),
  rules: z.array(ruleSchema),
  orders: z.array(workOrderSchema),
  alerts: z.array(alertSchema),
  anomalies: z.array(anomalySchema),
  incidents: z.array(incidentSchema),
  evidenceLogs: z.array(logSchema),
})
type State = z.infer<typeof stateSchema>
type Asset = Pick<
  Machine,
  | 'id'
  | 'name'
  | 'kind'
  | 'plant'
  | 'line'
  | 'edge_id'
  | 'gateway_id'
  | 'firmware'
  | 'maintenance'
>
type Fault = { kind: Scenario; start: number; incident: string }
type Listener = (event: LiveEvent) => void
const storeKey = 'aiops:plant:v1'
const random = (seed: number) => {
  const mixed = Math.imul(seed ^ 0x16a09e6, 0x45d9f3b)
  return ((mixed ^ (mixed >>> 16)) >>> 0) / 0x100000000
}
const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value))
const rounded = (value: number) => Math.round(value * 100) / 100
const byNewest = <T extends { ts: string }>(a: T, b: T) =>
  b.ts.localeCompare(a.ts)

export class DemoEngine {
  private readonly started = Date.now()
  private now = this.started
  private sequence = 0
  private messages = 0
  private dropped = 0
  private nextRandomFault = this.now + 210_000
  private state: State
  private readonly assets: Asset[]
  private readonly logs: Log[] = []
  private readonly frames = new Map<string, Telemetry[]>()
  private readonly faults = new Map<string, Fault>()
  private readonly pastFaults = new Map<string, Fault[]>()
  private readonly riskHistory = new Map<string, Prediction['history']>()
  private readonly cooldowns = new Map<string, number>()
  private readonly listeners = new Set<Listener>()
  private timer: ReturnType<typeof setInterval> | undefined
  private rejected = false

  constructor() {
    this.assets = seedMachines.map(([id, name, kind], index) => ({
      id,
      name,
      kind,
      plant: index < 8 ? 'Plant 1' : 'Plant 2',
      line: index < 4 ? 'Line 3' : index < 8 ? 'Line 1' : 'Line 2',
      edge_id: `stm32-edge-${String(index + 1).padStart(2, '0')}`,
      gateway_id: index < 8 ? 'rpi-gw-01' : 'rpi-gw-02',
      firmware: '2.4.1',
      maintenance: [
        {
          ts: iso(this.now - day * (2 + (index % 5))),
          title: [
            'Routine lubrication',
            'Sensor calibration',
            'Drive inspection',
          ][index % 3],
        },
      ],
    }))
    const saved = read(storeKey, stateSchema)
    this.state = saved ?? {
      settings: defaultSettings,
      rules: defaultRules,
      orders: [],
      alerts: [],
      anomalies: [],
      incidents: [],
      evidenceLogs: [],
    }
    if (saved && !saved.sensorRulesVersion) {
      this.state.rules = [
        ...saved.rules,
        ...defaultRules.filter(
          (rule) =>
            !['temperature_c', 'vibration_rms_mm_s', 'current_a'].includes(
              rule.metric,
            ) && !saved.rules.some((existing) => existing.id === rule.id),
        ),
      ]
      this.persist()
    }
    if (saved?.incidents.length) {
      this.now = Math.max(
        this.now,
        ...saved.incidents.map((incident) => Date.parse(incident.ts)),
      )
    }
    for (const incident of this.state.incidents) {
      if (!incident.fault || incident.status === 'resolved') continue
      const start = Date.parse(incident.ts)
      if (!this.faults.has(incident.machine_id) && this.now - start < 65_000) {
        this.faults.set(incident.machine_id, {
          kind: incident.fault,
          start,
          incident: incident.id,
        })
      }
    }
    this.nextRandomFault = this.now + 210_000
    this.assets.forEach((asset, index) => {
      const fault = this.faults.get(asset.id)
      const frames = Array.from({ length: 120 }, (_, i) =>
        this.sample(asset, index, this.now - (119 - i) * second, fault),
      )
      this.frames.set(asset.id, frames)
    })
    for (let i = 0; i < 185; i++)
      this.logs.push(
        this.makeLog(i, this.now - i * (i < 25 ? 2600 : 3_000_000)),
      )
    if (!saved) {
      this.recordFault(
        this.assets[7],
        'network_degradation',
        this.now - day * 2,
        'resolved',
      )
      this.recordFault(
        this.assets[4],
        'motor_overload',
        this.now - day,
        'resolved',
      )
      this.state.orders.push({
        id: 'wo-1001',
        machine_id: this.assets[7].id,
        title: 'Verify gateway antenna and cabling',
        notes: 'Link stable after maintenance.',
        ts: iso(this.now - day * 2),
        status: 'completed',
      })
      this.beginFault(this.assets[2], 'bearing_wear', this.now - 8_000)
      this.persist()
    }
  }

  private persist() {
    write(storeKey, { ...this.state, sensorRulesVersion: 1 })
  }
  private findAsset(id: string) {
    const asset = this.assets.find((item) => item.id === id)
    if (!asset) throw new ApiError('NOT_FOUND')
    return asset
  }
  private emit(event: LiveEvent) {
    this.listeners.forEach((listener) => listener(event))
  }
  private identify(prefix: string) {
    return `${prefix}-${crypto.randomUUID()}`
  }

  private profile(fault: Fault | undefined, time: number) {
    if (!fault) return 0
    const age = (time - fault.start) / second
    if (age < 0 || age >= 65) return 0
    if (age < 2) return 0.24
    if (age < 15) return 0.24 + (age - 2) * 0.058
    if (age < 40) return 1
    return (65 - age) / 25
  }
  private sample(
    asset: Asset,
    index: number,
    time: number,
    fault?: Fault,
  ): Telemetry & { metrics: Record<Metric, number> } {
    const epoch = Math.floor(time / second)
    const noise = random(epoch + index * 8191) - 0.5
    const shift = (Math.sin((time / day) * Math.PI * 6 + index * 0.28) + 1) / 2
    const load = shift * 0.65 + 0.35 * ((Math.sin(epoch / 34 + index) + 1) / 2)
    const thermal =
      (Math.sin(((time - 45 * 60_000) / day) * Math.PI * 6 + index * 0.28) +
        1) /
      2
    const rareSpike =
      random(Math.floor(time / 20_000) + index * 523) > 0.994 ? 1 : 0
    const metrics: Record<Metric, number> = {
      temperature_c: 53 + index * 1.3 + thermal * 14 + noise + rareSpike * 4,
      vibration_rms_mm_s:
        1.1 + index * 0.06 + load * 1.4 + noise * 0.3 + rareSpike * 1.5,
      current_a: 9 + (index % 4) * 1.8 + load * 6 + noise * 0.8,
      acoustic_db: 59 + (index % 4) * 1.4 + load * 15 + noise * 2,
      pressure_kpa: 345 + (index % 4) * 10 + load * 90 + noise * 8,
      proximity_mm: 19 + (index % 4) * 1.5 - load * 2.5 + noise * 0.9,
      strain_ue: 82 + (index % 4) * 6 + load * 55 + noise * 5,
    }
    const amplitude = this.profile(fault, time)
    if (fault && amplitude > 0) {
      const spec = scenarios[fault.kind]
      metrics[spec.metric] = Math.max(
        0,
        metrics[spec.metric] + spec.magnitude * amplitude,
      )
      if (fault.kind === 'sensor_fault' && amplitude > 0.95)
        metrics.temperature_c = 143
    }
    for (const metric of metricNames) {
      metrics[metric] = rounded(metrics[metric])
    }
    return {
      machine_id: asset.id,
      edge_id: asset.edge_id,
      gateway_id: asset.gateway_id,
      ts: iso(time),
      seq: epoch,
      metrics,
      quality: {
        rssi_dbm: Math.round(
          -56 -
            index * 1.4 +
            noise * 6 -
            (fault?.kind === 'network_degradation' ? amplitude * 30 : 0),
        ),
        battery_pct: null,
        sample_rate_hz: 10,
      },
    }
  }
  private makeLog(index: number, time: number): Log {
    const [source, level, message] = logTemplates[index % logTemplates.length]
    const asset = this.assets[index % this.assets.length]
    return {
      id: `log-${time}-${index}`,
      ts: iso(time),
      source,
      level,
      machine_id: asset.id,
      message,
      fields: { gateway_id: asset.gateway_id, sequence: index },
    }
  }
  private recordFault(
    asset: Asset,
    kind: Scenario,
    time: number,
    status: Status,
  ): Incident {
    const spec = scenarios[kind]
    const incidentId = this.identify('incident')
    const softwareTime = time - (kind === 'bad_deployment' ? 7500 : 1500)
    const reading = this.sample(
      asset,
      this.assets.indexOf(asset),
      time + 15_000,
      { kind, start: time, incident: incidentId },
    )
    const log: Log = {
      id: this.identify('log'),
      ts: iso(softwareTime),
      source: spec.source,
      level: 'ERROR',
      machine_id: asset.id,
      message: spec.event,
      fields: { scenario: kind, gateway_id: asset.gateway_id },
    }
    const anomaly: Anomaly = {
      id: this.identify('anomaly'),
      machine_id: asset.id,
      ts: iso(time),
      metric: spec.metric,
      title: spec.signal,
      value: reading.metrics[spec.metric],
      severity: 'critical',
      status,
      engine,
      fault: kind,
    }
    const alert: Alert = {
      id: this.identify('alert'),
      machine_id: asset.id,
      ts: iso(time),
      title: spec.title,
      severity: 'critical',
      status,
      incident_id: incidentId,
    }
    const incident: Incident = {
      id: incidentId,
      machine_id: asset.id,
      title: spec.title,
      ts: iso(time),
      status,
      severity: 'critical',
      window: { start: iso(time - 120_000), end: iso(time + 120_000) },
      evidence: [
        {
          id: log.id,
          ts: log.ts,
          kind: kind === 'network_degradation' ? 'network' : 'software',
          source: spec.source,
          message: log.message,
        },
        {
          id: anomaly.id,
          ts: anomaly.ts,
          kind: 'sensor',
          source: asset.edge_id,
          message: anomaly.title,
        },
      ],
      ranked_causes: [
        {
          cause: spec.title,
          confidence: 0.94,
          evidence_ids: [log.id, anomaly.id],
        },
        {
          cause: spec.alternative,
          confidence: 0.38,
          evidence_ids: [anomaly.id],
        },
      ],
      recommendation: spec.recommendation,
      steps: spec.steps,
      engine,
      fault: kind,
    }
    this.state.incidents = [incident, ...this.state.incidents].slice(0, 160)
    this.state.anomalies = [anomaly, ...this.state.anomalies].slice(0, 250)
    this.state.alerts = [alert, ...this.state.alerts].slice(0, 250)
    this.state.evidenceLogs = [log, ...this.state.evidenceLogs].slice(0, 250)
    const remembered = this.pastFaults.get(asset.id) ?? []
    this.pastFaults.set(
      asset.id,
      [...remembered, { kind, start: time, incident: incidentId }].slice(-20),
    )
    this.emit({ type: 'logs', data: log })
    this.emit({ type: 'anomalies', data: anomaly })
    this.emit({ type: 'incidents', data: incident })
    this.emit({ type: 'alerts', data: alert })
    return incident
  }
  private beginFault(asset: Asset, kind: Scenario, time: number) {
    const incident = this.recordFault(asset, kind, time, 'open')
    const fault = { kind, start: time, incident: incident.id }
    this.faults.set(asset.id, fault)
    const reading = this.sample(
      asset,
      this.assets.indexOf(asset),
      this.now,
      fault,
    )
    this.frames.set(
      asset.id,
      [
        ...(this.frames.get(asset.id) ?? []).filter(
          (item) => item.ts < reading.ts,
        ),
        reading,
      ].slice(-300),
    )
    this.emit({ type: 'telemetry', data: reading })
    return incident
  }
  inject(id: string, kind: Scenario) {
    if (this.state.settings.mode !== 'demo')
      throw new ApiError('MQTT_DEMO_ONLY')
    const asset = this.findAsset(id)
    if (this.faults.has(id))
      throw new ApiError(
        'FAULT_ACTIVE',
        'This machine already has an active scenario. Choose another machine or wait for recovery.',
      )
    const incident = this.beginFault(asset, kind, this.now)
    this.persist()
    return incident
  }
  private inspect(
    frame: Telemetry,
    prior: Telemetry[],
    detectAnomalies: boolean,
  ) {
    const ts = frame.ts
    const window = detectAnomalies ? prior.slice(-30) : []
    for (const metric of detectAnomalies ? metricNames : []) {
      const value = frame.metrics[metric]
      if (value === null) continue
      const values = window
        .map((item) => item.metrics[metric])
        .filter((reading) => reading !== null)
      if (values.length < 12) continue
      const mean = values.reduce((sum, v) => sum + v, 0) / values.length
      const variance =
        values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length
      const key = `anomaly:${frame.machine_id}:${metric}`
      if (
        (this.cooldowns.get(key) ?? 0) <= this.now &&
        (crossesThreshold(
          metric,
          value,
          this.state.settings.thresholds[metric],
        ) ||
          (isMinimumThreshold(metric) ? mean - value : value - mean) >
            Math.max(
              Math.sqrt(variance) * 4.8,
              this.state.settings.thresholds[metric] * 0.06,
            ))
      ) {
        this.cooldowns.set(key, this.now + 120_000)
        const anomaly: Anomaly = {
          id: this.identify('anomaly'),
          machine_id: frame.machine_id,
          ts,
          metric,
          title: `${metricInfo[metric].label} ${isMinimumThreshold(metric) ? 'below' : 'above'} expected range`,
          value,
          severity: 'warning',
          status: 'open',
          engine,
        }
        this.state.anomalies = [anomaly, ...this.state.anomalies].slice(0, 250)
        this.emit({ type: 'anomalies', data: anomaly })
      }
    }
    for (const rule of this.state.rules) {
      const key = `rule:${frame.machine_id}:${rule.id}`
      if (
        !rule.enabled ||
        !crossesThreshold(
          rule.metric,
          frame.metrics[rule.metric],
          rule.threshold,
        ) ||
        (this.cooldowns.get(key) ?? 0) > this.now
      )
        continue
      this.cooldowns.set(key, this.now + 120_000)
      const alert: Alert = {
        id: this.identify('alert'),
        machine_id: frame.machine_id,
        ts,
        title: rule.name,
        severity: rule.severity,
        status: 'open',
        rule_id: rule.id,
      }
      this.state.alerts = [alert, ...this.state.alerts].slice(0, 250)
      this.emit({ type: 'alerts', data: alert })
    }
  }
  private tick() {
    const { mode, paused, speed, random_faults } = this.state.settings
    if (mode !== 'demo' || paused) return
    const { alerts, anomalies, incidents } = this.state
    this.now += speed * second
    if (random_faults && this.now >= this.nextRandomFault) {
      this.nextRandomFault = this.now + 210_000
      const asset = this.assets.find(
        (item, index) =>
          index !== 0 &&
          random(this.sequence + index) > 0.45 &&
          !this.faults.has(item.id),
      )
      const kinds = Object.keys(scenarios) as Scenario[]
      if (asset)
        this.beginFault(
          asset,
          kinds[Math.floor(random(this.sequence) * kinds.length)],
          this.now,
        )
    }
    this.assets.forEach((asset, index) => {
      const fault = this.faults.get(asset.id)
      if (fault && this.now - fault.start >= 65_000)
        this.faults.delete(asset.id)
      const frames = this.frames.get(asset.id) ?? []
      for (let offset = speed - 1; offset >= 0; offset--) {
        const time = this.now - offset * second
        if (
          fault?.kind === 'network_degradation' &&
          this.profile(fault, time) > 0.5 &&
          Math.floor(time / second) % 3 !== 0
        ) {
          this.dropped++
          continue
        }
        const frame = this.sample(asset, index, time, fault)
        this.inspect(frame, frames, this.profile(fault, time) === 0)
        frames.push(frame)
        this.messages++
      }
      this.frames.set(asset.id, frames.slice(-300))
      const last = frames.at(-1)
      if (last) this.emit({ type: 'telemetry', data: last })
    })
    if (
      alerts !== this.state.alerts ||
      anomalies !== this.state.anomalies ||
      incidents !== this.state.incidents
    ) {
      this.persist()
    }
    this.sequence += speed
    if (this.sequence % 3 < speed) {
      const log = this.makeLog(this.sequence, this.now)
      this.logs.unshift(log)
      if (this.logs.length > 300) this.logs.pop()
      this.emit({ type: 'logs', data: log })
    }
    if (this.sequence % 10 < speed)
      this.assets.forEach((asset) => {
        const next = { ts: iso(this.now), risk: this.risk(asset.id) }
        this.riskHistory.set(
          asset.id,
          [...(this.riskHistory.get(asset.id) ?? []), next].slice(-100),
        )
      })
    this.emit({ type: 'heartbeat', data: { ts: iso() } })
  }
  subscribe(listener: Listener, connection?: (online: boolean) => void) {
    this.listeners.add(listener)
    if (!this.timer) this.timer = setInterval(() => this.tick(), second)
    const network = () =>
      connection?.(navigator.onLine && this.state.settings.mode === 'demo')
    window.addEventListener('online', network)
    window.addEventListener('offline', network)
    network()
    return () => {
      this.listeners.delete(listener)
      window.removeEventListener('online', network)
      window.removeEventListener('offline', network)
      if (!this.listeners.size) {
        clearInterval(this.timer)
        this.timer = undefined
      }
    }
  }
  checkError() {
    if (this.state.settings.simulate_error && !this.rejected) {
      this.rejected = true
      throw new ApiError('SERVER_ERROR')
    }
  }
  private risk(id: string) {
    const frames = this.frames.get(id) ?? []
    const recent = frames.at(-1)?.metrics
    const before = frames.at(-12)?.metrics
    const trend =
      recent && before
        ? Math.max(
            0,
            (recent.temperature_c - before.temperature_c) / 45,
            (recent.vibration_rms_mm_s - before.vibration_rms_mm_s) / 9,
          )
        : 0
    const fault = this.faults.get(id)
    const impact = fault ? 0.48 + this.profile(fault, this.now) * 0.38 : 0
    return rounded(
      clamp(
        0.055 + trend + impact + (recent?.vibration_rms_mm_s ?? 0) * 0.022,
        0.04,
        0.98,
      ),
    )
  }
  machines() {
    return this.assets.map(({ id }) => this.machine(id))
  }
  machine(id: string): Machine {
    const asset = this.findAsset(id)
    const frames = this.frames.get(id) ?? []
    const last =
      frames.at(-1) ?? this.sample(asset, this.assets.indexOf(asset), this.now)
    const risk = this.risk(id)
    const fault = this.faults.get(id)
    const thresholds = this.state.settings.thresholds
    const metricPenalty = metricNames.reduce((sum, metric) => {
      const value = last.metrics[metric]
      const threshold = thresholds[metric]
      if (value === null || !crossesThreshold(metric, value, threshold))
        return sum
      return (
        sum + Math.min(18, (Math.abs(value - threshold) / threshold) * 24 + 3)
      )
    }, 0)
    return {
      ...asset,
      last,
      status:
        fault?.kind === 'network_degradation' &&
        this.profile(fault, this.now) > 0.75
          ? 'offline'
          : fault
            ? 'degraded'
            : 'online',
      health: {
        score: Math.round(clamp(100 - risk * 33 - metricPenalty, 0, 100)),
        trend: rounded(-risk * 9 + 1),
        engine,
      },
      sparkline: frames
        .slice(-28)
        .map((frame) => frame.metrics.vibration_rms_mm_s),
    }
  }
  history(id: string, range: Range) {
    const asset = this.findAsset(id)
    const index = this.assets.indexOf(asset)
    const start = this.now - span[range]
    const frames = (this.frames.get(id) ?? []).filter(
      (frame) => Date.parse(frame.ts) >= start,
    )
    if (range === 'live') return frames
    const live =
      frames.length > 60
        ? frames.filter(
            (_, i) =>
              i % Math.ceil(frames.length / 60) === 0 ||
              i === frames.length - 1,
          )
        : frames
    const olderEnd = live[0] ? Date.parse(live[0].ts) - second : this.now
    const faults = [
      ...(this.pastFaults.get(id) ?? []),
      ...this.state.incidents
        .filter((i) => i.machine_id === id && i.fault)
        .flatMap((i) =>
          i.fault
            ? [{ kind: i.fault, start: Date.parse(i.ts), incident: i.id }]
            : [],
        ),
    ]
    const sampleAt = (time: number) =>
      this.sample(
        asset,
        index,
        time,
        faults.find((item) => this.profile(item, time) > 0),
      )
    const historical =
      olderEnd > start
        ? Array.from({ length: 210 }, (_, i) =>
            sampleAt(start + ((olderEnd - start) * i) / 209),
          )
        : []
    const peaks = faults
      .filter(
        (f, i) =>
          faults.findIndex((item) => item.incident === f.incident) === i &&
          f.start > start &&
          f.start + 15_000 < olderEnd,
      )
      .map((f) => sampleAt(f.start + 15_000))
    return [...historical, ...peaks, ...live]
      .sort((a, b) => a.ts.localeCompare(b.ts))
      .slice(-300)
  }
  logList() {
    return [...this.logs, ...this.state.evidenceLogs].sort(byNewest)
  }
  anomalies() {
    return [...this.state.anomalies].sort(byNewest)
  }
  incidents() {
    return [...this.state.incidents].sort(byNewest)
  }
  incident(id: string) {
    const item = this.state.incidents.find((incident) => incident.id === id)
    if (!item) throw new ApiError('NOT_FOUND')
    return item
  }
  alerts() {
    return [...this.state.alerts].sort(byNewest)
  }
  private changeStatus<T extends Alert | Anomaly>(
    items: T[],
    id: string,
    status: Status,
  ) {
    const index = items.findIndex((item) => item.id === id)
    if (index < 0) throw new ApiError('NOT_FOUND')
    const item = { ...items[index], status: validate(statusSchema, status) }
    items[index] = item
    this.persist()
    return item
  }
  setAnomalyStatus(id: string, status: Status) {
    return this.changeStatus(this.state.anomalies, id, status)
  }
  setAlertStatus(id: string, status: Status) {
    return this.changeStatus(this.state.alerts, id, status)
  }
  predictions(): Prediction[] {
    return this.assets
      .map((asset, index) => {
        const risk = this.risk(asset.id)
        const baseline = Array.from({ length: 14 }, (_, i) => ({
          ts: iso(this.started - ((14 - i) * day) / 2),
          risk: rounded(0.04 + random(index * 197 + i + 1) * 0.105),
        }))
        return {
          machine_id: asset.id,
          probability: risk,
          remaining_hours:
            risk >= 0.45 ? Math.max(8, Math.round((1 - risk) * 198)) : null,
          confidence: risk > 0.45 ? 0.87 : 0.74,
          engine,
          history: [
            ...baseline,
            ...(this.riskHistory.get(asset.id) ?? []),
            { ts: iso(this.now), risk },
          ],
        }
      })
      .sort((a, b) => b.probability - a.probability)
  }
  orders() {
    return [...this.state.orders].sort(byNewest)
  }
  createOrder(input: WorkOrderInput) {
    const values = validate(workOrderInputSchema, input)
    this.findAsset(values.machine_id)
    const order: WorkOrder = {
      ...values,
      id: this.identify('wo'),
      ts: iso(),
      status: 'open',
    }
    this.state.orders.unshift(order)
    this.persist()
    return order
  }
  completeOrder(id: string) {
    const index = this.state.orders.findIndex((item) => item.id === id)
    if (index < 0) throw new ApiError('NOT_FOUND')
    const order: WorkOrder = {
      ...this.state.orders[index],
      status: 'completed',
    }
    this.state.orders[index] = order
    this.persist()
    return order
  }
  rules() {
    return [...this.state.rules]
  }
  saveRule(input: RuleInput, id?: string) {
    const values = validate(ruleInputSchema, input)
    if (id && !this.state.rules.some((rule) => rule.id === id))
      throw new ApiError('NOT_FOUND')
    const rule = { ...values, id: id ?? this.identify('rule') }
    this.state.rules = id
      ? this.state.rules.map((item) => (item.id === id ? rule : item))
      : [...this.state.rules, rule]
    this.persist()
    return rule
  }
  deleteRule(id: string) {
    this.state.rules = this.state.rules.filter((rule) => rule.id !== id)
    this.persist()
  }
  settings() {
    return this.state.settings
  }
  updateSettings(input: Settings) {
    this.state.settings = validate(settingsSchema, input)
    this.rejected = false
    this.persist()
    return this.state.settings
  }
  status(): SystemStatus {
    const { mode, speed, paused } = this.state.settings
    const active = mode === 'demo' && !paused
    const lost = [...this.faults.values()].some(
      (fault) => fault.kind === 'network_degradation',
    )
    const rate = active
      ? Math.max(
          0,
          this.assets.length * speed - (lost ? Math.floor((speed * 2) / 3) : 0),
        )
      : 0
    return {
      mode,
      connection: mode === 'demo' ? 'demo' : 'disconnected',
      messages_per_second: rate,
      logs_per_minute: this.logList().filter(
        (item) => this.now - Date.parse(item.ts) < 60_000,
      ).length,
      messages: this.messages,
      dropped: this.dropped,
      started_at: iso(this.started),
      hops: [
        'Edge devices',
        'MQTT',
        'Gateway',
        'Backend',
        'Analytics',
        'Dashboard',
      ].map((name, i) => ({
        name,
        status:
          mode === 'mqtt' && i < 3
            ? 'offline'
            : lost && i < 3
              ? 'degraded'
              : 'healthy',
        latency_ms: active
          ? 4 +
            i * 5 +
            Math.round(random(this.sequence + i) * 8) +
            (lost && i < 3 ? 85 : 0)
          : 0,
        throughput: rate,
        count: this.messages,
      })),
    }
  }
}
