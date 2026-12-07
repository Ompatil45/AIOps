import type { Alert, AlertRule, Anomaly, AuthSession, Challenge, ChangePasswordInput, Incident, LiveEvent, Log, LoginInput, Machine, Prediction, Range, ResetInput, RuleInput, Scenario, Settings, SignupInput, SignupResult, Status, SystemStatus, Telemetry, Verified, VerifyInput, WorkOrder, WorkOrderInput } from '@/types'

export interface AuthService {
  login(input: LoginInput): Promise<AuthSession>
  signup(input: SignupInput): Promise<SignupResult>
  logout(): Promise<void>
  refresh(): Promise<AuthSession>
  me(): Promise<AuthSession | null>
  forgot(email: string): Promise<Challenge>
  verify(input: VerifyInput): Promise<Verified>
  reset(token: string, input: ResetInput): Promise<void>
  verifyEmail(input: VerifyInput): Promise<AuthSession>
  resendVerification(email: string): Promise<Challenge>
  changePassword(input: ChangePasswordInput): Promise<void>
  mailbox(email: string, purpose: 'reset' | 'signup'): string | null
}
export interface EmailSender { send(email: string, code: string, purpose: 'reset' | 'signup', expires: number): void }
export interface MachinesService { list(): Promise<Machine[]>; get(id: string): Promise<Machine> }
export interface TelemetryService { history(id: string, range: Range): Promise<Telemetry[]> }
export interface LogsService { list(): Promise<Log[]> }
export interface AnomaliesService { list(): Promise<Anomaly[]>; setStatus(id: string, status: Status): Promise<Anomaly> }
export interface IncidentsService { list(): Promise<Incident[]>; get(id: string): Promise<Incident> }
export interface MaintenanceService {
  predictions(): Promise<Prediction[]>
  orders(): Promise<WorkOrder[]>
  create(input: WorkOrderInput): Promise<WorkOrder>
  complete(id: string): Promise<WorkOrder>
}
export interface AlertsService {
  list(): Promise<Alert[]>
  setStatus(id: string, status: Status): Promise<Alert>
  rules(): Promise<AlertRule[]>
  saveRule(input: RuleInput, id?: string): Promise<AlertRule>
  deleteRule(id: string): Promise<void>
}
export interface SystemService { status(): Promise<SystemStatus>; inject(machineId: string, scenario: Scenario): Promise<Incident> }
export interface SettingsService { get(): Promise<Settings>; update(input: Settings): Promise<Settings>; saveProviderKey(key: string): Promise<void> }
export interface LiveStream {
  subscribe(onEvent: (event: LiveEvent) => void, onConnection?: (online: boolean) => void): () => void
}
export interface Services {
  auth: AuthService; machines: MachinesService; telemetry: TelemetryService; logs: LogsService
  anomalies: AnomaliesService; incidents: IncidentsService; maintenance: MaintenanceService
  alerts: AlertsService; system: SystemService; settings: SettingsService; live: LiveStream
}

