'use client'

import { useState } from 'react'
import { LocalLink as Link } from '@/components/ui/local-link'
import { useQuery } from '@tanstack/react-query'
import { Activity, ArrowRight, Cable, Cpu, Database, Monitor, Radio, Router, Zap } from 'lucide-react'
import { Badge, ErrorState, PageHead, Panel, ThemeToggle } from '@/components/ui/primitives'
import { queries, useScope } from '@/hooks/use-plant'
import { dateTime, label, metricInfo } from '@/lib/format'
import { scenarioLabels } from '@/lib/project'
import { services, isDemo } from '@/lib/services'
import { metricNames } from '@/lib/sensors'
import { useUi } from '@/store/ui'
import type { Incident, Scenario, Settings } from '@/types'
import { QueryView, useAction } from './common'
import dynamic from 'next/dynamic'

const ChangePassword = dynamic(() => import('@/components/auth/change-password').then((module) => module.ChangePassword))

const hopIcons = [Cpu, Radio, Router, Database, Activity, Monitor]
const settingsKeys = ['settings', 'system', 'machines', 'predictions', 'alerts', 'logs', 'telemetry']
export function SystemPage() {
  const query = useQuery({ ...queries.system, refetchInterval: 3500 })
  return <><PageHead title="System health" desc="Track data flow from edge hardware through analytics and the dashboard."/>
    <Panel title="Ingestion pipeline" subtitle="Current health, throughput, and latency at each hop"><QueryView query={query}>{(status) => <>
      <div className="pipeline">{status.hops.map((hop, index) => {
        const Icon = hopIcons[index % hopIcons.length]
        return <div className="hop" key={hop.name}><Icon size={22}/><h3>{hop.name}</h3><Badge tone={hop.status === 'healthy' ? 'ok' : hop.status === 'degraded' ? 'warn' : 'critical'} dot>{label(hop.status)}</Badge><dl className="details"><div><dt>Latency</dt><dd>{hop.latency_ms} ms</dd></div><div><dt>Throughput</dt><dd>{hop.throughput}/s</dd></div><div><dt>Messages</dt><dd>{hop.count.toLocaleString()}</dd></div></dl></div>
      })}</div><div className="system-summary"><span><strong>{status.messages.toLocaleString()}</strong> processed</span><span><strong>{status.dropped.toLocaleString()}</strong> dropped</span><span>Started {dateTime(status.started_at)}</span></div>
    </>}</QueryView></Panel>
    <SimulatorPanel/>
  </>
}

function SimulatorPanel() {
  const query = useQuery(queries.settings)
  return <Panel title="Simulator controls" subtitle="Change playback speed or generate correlated evidence." action={<Zap size={20}/>}><QueryView query={query}>{(settings) => <Controls settings={settings}/>}</QueryView></Panel>
}
function Controls({ settings }: { settings: Settings }) {
  const { scoped } = useScope()
  const [machine, setMachine] = useState('')
  const [scenario, setScenario] = useState<Scenario>('bearing_wear')
  const [lastIncident, setLastIncident] = useState<Incident | null>(null)
  const active = scoped.some((item) => item.id === machine) ? machine : scoped[0]?.id ?? ''
  const save = useAction((input: Settings) => services.settings.update(input), settingsKeys, 'Simulator settings saved')
  const inject = useAction(({ id, scenario }: { id: string; scenario: Scenario }) => services.system.inject(id, scenario), ['anomalies', 'incidents', 'alerts', 'logs', 'predictions', 'machines', 'machine', 'telemetry', 'system'], 'Fault injected', setLastIncident)
  const disabled = settings.mode !== 'demo'
  return <div className="stack">
    {disabled && <p className="notice">The simulator is paused while MQTT is selected.</p>}
    {save.isError && <ErrorState error={save.error}/>}
    {inject.isError && <ErrorState error={inject.error}/>}
    <div className="form-grid"><div className="field"><label htmlFor="sim-speed">Playback speed</label><select id="sim-speed" value={settings.speed} disabled={save.isPending || disabled} onChange={(event) => save.mutate({ ...settings, speed: Number(event.target.value) as Settings['speed'] })}>{[1, 5, 20].map((value) => <option key={value} value={value}>{value}×</option>)}</select></div>
      <div className="setting-row"><label className="checkbox"><input type="checkbox" checked={!settings.paused} disabled={save.isPending || disabled} onChange={(event) => save.mutate({ ...settings, paused: !event.target.checked })}/> Run simulator</label></div>
      <div className="setting-row"><label className="checkbox"><input type="checkbox" checked={settings.random_faults} disabled={save.isPending || disabled} onChange={(event) => save.mutate({ ...settings, random_faults: event.target.checked })}/> Schedule random faults</label></div>
    </div>
    <form onSubmit={(event) => { event.preventDefault(); inject.mutate({ id: active, scenario }) }} className="form-grid fault-form">
      <div className="field"><label htmlFor="fault-machine">Target machine</label><select id="fault-machine" disabled={disabled} value={active} onChange={(event) => setMachine(event.target.value)}>{scoped.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
      <div className="field"><label htmlFor="fault-scenario">Fault scenario</label><select id="fault-scenario" disabled={disabled} value={scenario} onChange={(event) => setScenario(event.target.value as Scenario)}>{Object.entries(scenarioLabels).map(([value, title]) => <option value={value} key={value}>{title}</option>)}</select></div>
      <button className="button primary" type="submit" disabled={!active || inject.isPending || disabled}><Zap size={17}/>{inject.isPending ? 'Injecting…' : 'Inject fault'}</button>
    </form>
    {lastIncident && <Link className="inline-link" href={'/dashboard/incidents/' + lastIncident.id}>View {lastIncident.title.toLowerCase()} incident <ArrowRight size={17}/></Link>}
  </div>
}

export function SettingsPage() {
  const query = useQuery(queries.settings)
  return <><PageHead title="Settings" desc="Manage data source, analytics preferences, and account security."/>
    <QueryView query={query}>{(settings) => <SettingsForm key={JSON.stringify(settings)} settings={settings}/>}</QueryView>
    <SimulatorPanel/>
    <Panel title="Account and security" subtitle="Change your owner account password."><div className="settings-password"><ChangePassword/></div></Panel>
  </>
}
function SettingsForm({ settings }: { settings: Settings }) {
  const [values, setValues] = useState(settings)
  const [apiKey, setApiKey] = useState('')
  const theme = useUi((s) => s.theme)
  const save = useAction((input: Settings) => services.settings.update(input), settingsKeys, 'Settings saved')
  const saveKey = useAction((key: string) => services.settings.saveProviderKey(key), ['settings'], 'Provider key saved', () => setApiKey(''))
  return <form className="stack" onSubmit={(event) => { event.preventDefault(); save.mutate(values) }}>
    <div className="two-grid">
      <Panel title="Data source" action={<Cable size={18}/>}><div className="form-stack">
        <div className="field"><label htmlFor="data-mode">Mode</label><select id="data-mode" value={values.mode} onChange={(event) => setValues({ ...values, mode: event.target.value as Settings['mode'] })}><option value="demo">Demo simulator</option><option value="mqtt">MQTT</option></select></div>
        {isDemo && values.mode === 'mqtt' && <p className="notice">MQTT will show as disconnected until the backend and broker are connected.</p>}
        {isDemo && <label className="checkbox"><input type="checkbox" checked={values.simulate_error} onChange={(event) => setValues({ ...values, simulate_error: event.target.checked })}/> Simulate a service error on the next data request</label>}
      </div></Panel>
      <Panel title="Analytics provider" action={<Badge tone="info">{isDemo ? 'Rule-based demo engine' : label(settings.provider)}</Badge>}><div className="form-stack">
        <div className="field"><label htmlFor="provider">Provider</label><select id="provider" value={values.provider} onChange={(event) => setValues({ ...values, provider: event.target.value as Settings['provider'] })}><option value="none">None (rule-based)</option><option value="openai">OpenAI</option><option value="anthropic">Anthropic</option></select></div>
        <div className="field"><label htmlFor="provider-key">Provider API key</label><input id="provider-key" type="password" autoComplete="new-password" disabled={isDemo || saveKey.isPending} value={apiKey} placeholder={isDemo ? 'Available with backend connection' : 'Enter a new key'} onChange={(event) => setApiKey(event.target.value)}/></div>
        {!isDemo && <button type="button" className="button secondary" disabled={!apiKey.trim() || saveKey.isPending} onClick={() => saveKey.mutate(apiKey.trim())}>Save provider key</button>}
        {saveKey.isError && <ErrorState error={saveKey.error}/>}
      </div></Panel>
      <Panel title="Sensor thresholds" subtitle="Used for demo anomaly detection and machine charts. Proximity uses a minimum clearance."><div className="form-stack">{metricNames.map((metric) => <div className="field" key={metric}><label htmlFor={metric}>{metricInfo[metric].label} ({metricInfo[metric].unit})</label><input id={metric} type="number" min="0.01" step="any" required value={Number.isNaN(values.thresholds[metric]) ? '' : values.thresholds[metric]} onChange={(event) => setValues({ ...values, thresholds: { ...values.thresholds, [metric]: event.target.valueAsNumber } })}/></div>)}</div></Panel>
      <Panel title="Display"><div className="form-stack"><div className="field"><label htmlFor="units">Units</label><select id="units" value={values.units} onChange={(event) => setValues({ ...values, units: event.target.value as Settings['units'] })}><option value="metric">Metric</option><option value="imperial">Imperial</option></select></div><div className="setting-row"><span>Theme · {label(theme)}</span><ThemeToggle/></div></div></Panel>
    </div>
    {save.isError && <ErrorState error={save.error}/>}
    <div><button type="submit" className="button primary" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save settings'}</button></div>
  </form>
}

