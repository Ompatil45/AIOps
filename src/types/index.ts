import type { infer as Infer } from 'zod'
import type * as s from '@/lib/schemas'

export type Metric = typeof s.metricNames[number]
export type RequiredMetric = typeof s.requiredMetrics[number]
export type Range = Infer<typeof s.rangeSchema>
export type Severity = Infer<typeof s.severitySchema>
export type Status = Infer<typeof s.statusSchema>
export type Level = Infer<typeof s.levelSchema>
export type Scenario = Infer<typeof s.scenarioSchema>
export type Telemetry = Infer<typeof s.telemetrySchema>
export type Machine = Infer<typeof s.machineSchema>
export type HealthScore = Machine['health']
export type Log = Infer<typeof s.logSchema>
export type Anomaly = Infer<typeof s.anomalySchema>
export type Incident = Infer<typeof s.incidentSchema>
export type Prediction = Infer<typeof s.predictionSchema>
export type WorkOrder = Infer<typeof s.workOrderSchema>
export type WorkOrderInput = Infer<typeof s.workOrderInputSchema>
export type Alert = Infer<typeof s.alertSchema>
export type AlertRule = Infer<typeof s.ruleSchema>
export type RuleInput = Infer<typeof s.ruleInputSchema>
export type Settings = Infer<typeof s.settingsSchema>
export type SystemStatus = Infer<typeof s.systemSchema>
export type User = Infer<typeof s.userSchema>
export type AuthSession = Infer<typeof s.sessionSchema>
export type LoginInput = Infer<typeof s.loginSchema>
export type SignupInput = Infer<typeof s.signupSchema>
export type SignupResult = Infer<typeof s.signupResultSchema>
export type VerifyInput = Infer<typeof s.verifySchema>
export type ResetInput = Infer<typeof s.resetSchema>
export type ChangePasswordInput = Infer<typeof s.changePasswordSchema>
export type Challenge = Infer<typeof s.challengeSchema>
export type Verified = Infer<typeof s.verifiedSchema>
export type LiveEvent = Infer<typeof s.streamSchema>

