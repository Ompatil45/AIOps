import { z } from 'zod'
import { defaultThresholds, metricNames } from './sensors'

export { metricNames } from './sensors'

const id = z.string().min(1)
const timestamp = z.iso.datetime({ offset: true })
export const rangeSchema = z.enum(['live', '15m', '1h', '24h', '7d'])
export const severitySchema = z.enum(['info', 'warning', 'critical'])
export const statusSchema = z.enum(['open', 'acknowledged', 'resolved'])
export const levelSchema = z.enum(['DEBUG', 'INFO', 'WARN', 'ERROR'])
export const engineSchema = z.enum(['rule_based', 'ml', 'llm'])
export const scenarioSchema = z.enum(['bearing_wear', 'motor_overload', 'network_degradation', 'bad_deployment', 'sensor_fault', 'cooling_failure', 'abnormal_noise', 'pressure_surge', 'proximity_obstruction', 'excessive_strain'])
export const metricsSchema = z.object({
  temperature_c: z.number(), vibration_rms_mm_s: z.number(), current_a: z.number(),
  acoustic_db: z.number().nullable(), pressure_kpa: z.number().nullable(),
  proximity_mm: z.number().nullable(), strain_ue: z.number().nullable(),
})
export const telemetrySchema = z.object({
  machine_id: id, edge_id: id, gateway_id: id, ts: timestamp, seq: z.number().int().nonnegative(),
  metrics: metricsSchema,
  quality: z.object({ rssi_dbm: z.number(), battery_pct: z.number().nullable(), sample_rate_hz: z.number() }),
})
export const machineSchema = z.object({
  id, name: id, kind: id, plant: id, line: id, edge_id: id, gateway_id: id, firmware: id,
  status: z.enum(['online', 'degraded', 'offline']),
  health: z.object({ score: z.number(), trend: z.number(), engine: engineSchema }),
  last: telemetrySchema, sparkline: z.array(z.number()),
  maintenance: z.array(z.object({ ts: timestamp, title: id })),
})
export const logSchema = z.object({ id, ts: timestamp, source: id, level: levelSchema, machine_id: id.nullable(), message: id, fields: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])) })
export const anomalySchema = z.object({ id, machine_id: id, ts: timestamp, metric: z.enum(metricNames), title: id, value: z.number(), severity: severitySchema, status: statusSchema, engine: engineSchema, fault: scenarioSchema.optional() })
export const incidentSchema = z.object({
  id, machine_id: id, title: id, ts: timestamp, status: statusSchema, severity: severitySchema,
  window: z.object({ start: timestamp, end: timestamp }),
  evidence: z.array(z.object({ id, ts: timestamp, kind: z.enum(['sensor', 'software', 'network']), source: id, message: id })),
  ranked_causes: z.array(z.object({ cause: id, confidence: z.number().min(0).max(1), evidence_ids: z.array(id) })),
  recommendation: id, steps: z.array(id), engine: engineSchema, fault: scenarioSchema.optional(),
})
export const predictionSchema = z.object({ machine_id: id, probability: z.number(), remaining_hours: z.number().nullable(), confidence: z.number(), engine: engineSchema, history: z.array(z.object({ ts: timestamp, risk: z.number() })) })
export const workOrderInputSchema = z.object({ machine_id: id, title: z.string().trim().min(3).max(120), notes: z.string().trim().max(500) })
export const workOrderSchema = workOrderInputSchema.extend({ id, ts: timestamp, status: z.enum(['open', 'completed']) })
export const ruleInputSchema = z.object({ name: z.string().trim().min(2).max(80), metric: z.enum(metricNames), threshold: z.number().positive(), severity: severitySchema, enabled: z.boolean() })
export const ruleSchema = ruleInputSchema.extend({ id })
export const alertSchema = z.object({ id, machine_id: id, ts: timestamp, title: id, severity: severitySchema, status: statusSchema, rule_id: id.optional(), incident_id: id.optional() })
export const settingsSchema = z.object({
  mode: z.enum(['demo', 'mqtt']), speed: z.union([z.literal(1), z.literal(5), z.literal(20)]),
  paused: z.boolean(), random_faults: z.boolean(), simulate_error: z.boolean(),
  provider: z.enum(['none', 'openai', 'anthropic']), units: z.enum(['metric', 'imperial']),
  thresholds: z.object({
    temperature_c: z.number().positive(), vibration_rms_mm_s: z.number().positive(), current_a: z.number().positive(),
    acoustic_db: z.number().positive().default(defaultThresholds.acoustic_db),
    pressure_kpa: z.number().positive().default(defaultThresholds.pressure_kpa),
    proximity_mm: z.number().positive().default(defaultThresholds.proximity_mm),
    strain_ue: z.number().positive().default(defaultThresholds.strain_ue),
  }),
  critical_toasts: z.boolean(),
})
export const systemSchema = z.object({
  mode: z.enum(['demo', 'mqtt']), connection: z.enum(['demo', 'connected', 'disconnected']),
  messages_per_second: z.number(), logs_per_minute: z.number(), messages: z.number(), dropped: z.number(),
  started_at: timestamp, hops: z.array(z.object({ name: id, status: z.enum(['healthy', 'degraded', 'offline']), latency_ms: z.number(), throughput: z.number(), count: z.number() })),
})
export const normalizeEmail = (email: string) => email.trim().toLowerCase()
export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address.'))
export const passwordRules = [
  { label: '8–128 characters', test: (p: string) => p.length >= 8 && p.length <= 128 },
  { label: 'At least one letter', test: (p: string) => /[a-z]/i.test(p) },
  { label: 'At least one number', test: (p: string) => /[0-9]/.test(p) },
]
export const passwordSchema = z.string().refine((value) => passwordRules.every((rule) => rule.test(value)), 'Use 8–128 characters with a letter and a number.')
const existingPassword = z.string().min(1, 'Enter your password.').max(128)
const confirmation = z.string().min(1, 'Confirm the password.')
export const loginSchema = z.object({ email: emailSchema, password: existingPassword, remember: z.boolean() })
export const signupSchema = z.object({ name: z.string().trim().min(2, 'Enter at least 2 characters.').max(80), email: emailSchema, password: passwordSchema, confirm: confirmation, terms: z.boolean().refine(Boolean, 'Accept the terms to continue.') }).refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match.' })
export const forgotSchema = z.object({ email: emailSchema })
export const codeSchema = z.string().regex(/^\d{6}$/, 'Enter the six-digit code.')
export const verifySchema = z.object({ email: emailSchema, code: codeSchema })
const newPasswordFields = { password: passwordSchema, confirm: confirmation }
export const resetSchema = z.object(newPasswordFields).refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match.' })
export const changePasswordSchema = z.object({ ...newPasswordFields, current: existingPassword }).refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match.' })
export const userSchema = z.object({ id, name: id, email: emailSchema, role: z.literal('owner') })
export const sessionSchema = z.object({ user: userSchema, expires_at: timestamp })
export const challengeSchema = z.object({ expires_at: timestamp, resend_at: timestamp })
export const verifiedSchema = z.object({ token: id, expires_at: timestamp })
export const signupResultSchema = z.union([z.object({ session: sessionSchema }), z.object({ email: emailSchema, challenge: challengeSchema })])
export const errorSchema = z.object({ error: z.object({ code: id, message: id, fields: z.record(z.string(), z.string()).optional(), retry_after: z.number().optional() }) })
export const streamSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('telemetry'), data: telemetrySchema }),
  z.object({ type: z.literal('logs'), data: logSchema }),
  z.object({ type: z.literal('alerts'), data: alertSchema }),
  z.object({ type: z.literal('anomalies'), data: anomalySchema }),
  z.object({ type: z.literal('incidents'), data: incidentSchema }),
  z.object({ type: z.literal('heartbeat'), data: z.object({ ts: timestamp }) }),
])

