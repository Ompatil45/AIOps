'use client'

import { useState } from 'react'
import { LocalLink as Link } from '@/components/ui/local-link'
import { useQuery } from '@tanstack/react-query'
import { Bell, Plus } from 'lucide-react'
import { Dialog } from '@/components/ui/dialog'
import { Badge, Empty, ErrorState, PageHead, Panel } from '@/components/ui/primitives'
import { queries, useScope } from '@/hooks/use-plant'
import { dateTime, label, metricInfo } from '@/lib/format'
import { defaultThresholds, isMinimumThreshold, metricNames } from '@/lib/sensors'
import { services } from '@/lib/services'
import type { AlertRule, RuleInput, Settings, Status } from '@/types'
import { MachineLink, QueryView, severityTone, statusTone, useAction } from './common'

export function AlertsPage() {
  const alerts = useQuery(queries.alerts)
  const rules = useQuery(queries.rules)
  const settings = useQuery(queries.settings)
  const { machines, matches } = useScope()
  const [editing, setEditing] = useState<AlertRule | 'new' | null>(null)
  const [deleting, setDeleting] = useState<AlertRule | null>(null)
  const change = useAction(({ id, status }: { id: string; status: Status }) => services.alerts.setStatus(id, status), ['alerts'], 'Alert updated')
  const remove = useAction((id: string) => services.alerts.deleteRule(id), ['rules'], 'Alert rule deleted', () => setDeleting(null))
  const prefs = useAction((input: Settings) => services.settings.update(input), ['settings'], 'Preferences saved')
  return <><PageHead title="Alerts & notifications" desc="Set threshold rules, review alert history, and manage delivery." action={<button className="button primary" onClick={() => setEditing('new')}><Plus size={18}/> New alert rule</button>}/>
    <Panel title="Alert history">{change.isError && <ErrorState error={change.error}/>}<QueryView query={alerts}>{(data) => {
      const scoped = data.filter((item) => matches(item.machine_id))
      return scoped.length ? <div className="table-scroll"><table><caption className="sr-only">Alert history</caption><thead><tr><th>Alert</th><th>Machine</th><th>Time</th><th>Severity</th><th>Status</th><th>Action</th></tr></thead><tbody>{scoped.map((alert) => <tr key={alert.id}><td>{alert.incident_id ? <Link href={'/dashboard/incidents/' + alert.incident_id}>{alert.title}</Link> : alert.title}</td><td><MachineLink id={alert.machine_id} machines={machines}/></td><td>{dateTime(alert.ts)}</td><td><Badge tone={severityTone[alert.severity]}>{label(alert.severity)}</Badge></td><td><Badge tone={statusTone[alert.status]}>{label(alert.status)}</Badge></td><td>{alert.status !== 'resolved' && <button disabled={change.isPending} className="text-action" onClick={() => change.mutate({ id: alert.id, status: alert.status === 'open' ? 'acknowledged' : 'resolved' })}>{alert.status === 'open' ? 'Acknowledge' : 'Resolve'}</button>}</td></tr>)}</tbody></table></div> : <Empty title="No alerts in this scope" icon={Bell}/>
    }}</QueryView></Panel>
    <div className="two-grid split-wide"><Panel title="Alert rules"><QueryView query={rules}>{(data) => data.length ? <div className="table-scroll"><table><caption className="sr-only">Configured alert rules</caption><thead><tr><th>Rule</th><th>Threshold</th><th>State</th><th>Actions</th></tr></thead><tbody>{data.map((rule) => <tr key={rule.id}><td><strong>{rule.name}</strong><small>{label(rule.severity)} severity</small></td><td>{isMinimumThreshold(rule.metric) ? '≤' : '≥'} {rule.threshold} {metricInfo[rule.metric].unit}</td><td><Badge tone={rule.enabled ? 'ok' : 'neutral'}>{rule.enabled ? 'Enabled' : 'Disabled'}</Badge></td><td><div className="button-row"><button className="text-action" onClick={() => setEditing(rule)}>Edit</button><button className="text-action danger-text" onClick={() => setDeleting(rule)}>Delete</button></div></td></tr>)}</tbody></table></div> : <Empty title="No alert rules"/>}</QueryView></Panel>
    <Panel title="Notification preferences"><QueryView query={settings}>{(data) => <div className="stack">{prefs.isError && <ErrorState error={prefs.error}/>}<label className="checkbox"><input type="checkbox" checked={data.critical_toasts} disabled={prefs.isPending} onChange={(event) => prefs.mutate({ ...data, critical_toasts: event.target.checked })}/> Show critical alerts in the app</label>{['Email', 'Slack', 'Webhook'].map((item) => <div className="setting-row" key={item}><span>{item}</span><Badge>Coming soon</Badge></div>)}</div>}</QueryView></Panel></div>
    {editing && <RuleDialog rule={editing === 'new' ? undefined : editing} close={() => setEditing(null)}/>}
    {deleting && <Dialog title="Delete alert rule" close={() => setDeleting(null)}><p>Delete “{deleting.name}”?</p>{remove.isError && <ErrorState error={remove.error}/>}<div className="button-row"><button className="button secondary" onClick={() => setDeleting(null)}>Cancel</button><button className="button danger" disabled={remove.isPending} onClick={() => remove.mutate(deleting.id)}>Delete rule</button></div></Dialog>}
  </>
}
function RuleDialog({ rule, close }: { rule?: AlertRule; close: () => void }) {
  const [values, setValues] = useState<RuleInput>(rule ?? { name: '', metric: 'temperature_c', threshold: 82, severity: 'warning', enabled: true })
  const [threshold, setThreshold] = useState(String(values.threshold))
  const save = useAction((input: RuleInput) => services.alerts.saveRule(input, rule?.id), ['rules'], rule ? 'Alert rule updated' : 'Alert rule created', close)
  return <Dialog title={rule ? 'Edit alert rule' : 'New alert rule'} close={close}><form className="form-stack" onSubmit={(event) => { event.preventDefault(); save.mutate({ ...values, threshold: Number(threshold) }) }}>
    {save.isError && <ErrorState error={save.error}/>}
    <div className="field"><label htmlFor="rule-name">Rule name</label><input id="rule-name" required minLength={2} maxLength={80} value={values.name} onChange={(event) => setValues({ ...values, name: event.target.value })}/></div>
    <div className="field"><label htmlFor="rule-metric">Metric</label><select id="rule-metric" value={values.metric} onChange={(event) => { const metric = event.target.value as RuleInput['metric']; setValues({ ...values, metric }); setThreshold(String(defaultThresholds[metric])) }}>{metricNames.map((metric) => <option key={metric} value={metric}>{metricInfo[metric].label}</option>)}</select></div>
    <div className="field"><label htmlFor="rule-threshold">Threshold ({metricInfo[values.metric].unit})</label><input id="rule-threshold" required type="number" min="0.01" step="any" value={threshold} onChange={(event) => setThreshold(event.target.value)}/><small>{isMinimumThreshold(values.metric) ? 'Triggers at or below this distance.' : 'Triggers at or above this reading.'}</small></div>
    <div className="field"><label htmlFor="rule-severity">Severity</label><select id="rule-severity" value={values.severity} onChange={(event) => setValues({ ...values, severity: event.target.value as RuleInput['severity'] })}>{Object.keys(severityTone).map((severity) => <option value={severity} key={severity}>{label(severity)}</option>)}</select></div>
    <label className="checkbox"><input type="checkbox" checked={values.enabled} onChange={(event) => setValues({ ...values, enabled: event.target.checked })}/> Enabled</label>
    <button type="submit" className="button primary" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save rule'}</button>
  </form></Dialog>
}

