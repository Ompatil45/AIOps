'use client'

import { LocalLink as Link } from '@/components/ui/local-link'
import { useQuery } from '@tanstack/react-query'
import { Activity, ArrowRight, Bell, Cpu, FileText, Gauge, HeartPulse, Radio, Sparkles, Wrench } from 'lucide-react'
import { Badge, Empty, PageHead, Panel } from '@/components/ui/primitives'
import { queries, useScope } from '@/hooks/use-plant'
import { clock, dateTime } from '@/lib/format'
import { EngineBadge, MachineGrid, QueryView, levelTone, severityTone } from './common'

export function Overview() {
  const machines = useQuery(queries.machines)
  const { scoped, matches } = useScope()
  const alerts = useQuery(queries.alerts)
  const logs = useQuery(queries.logs)
  const predictions = useQuery(queries.predictions)
  const incidents = useQuery(queries.incidents)
  const system = useQuery(queries.system)
  const { data: settings } = useQuery(queries.settings)
  const active = (alerts.data ?? []).filter((item) => item.status === 'open' && matches(item.machine_id))
  const online = scoped.filter((item) => item.status !== 'offline').length
  const mean = scoped.length ? Math.round(scoped.reduce((sum, machine) => sum + machine.health.score, 0) / scoped.length) : null
  const failureCount = predictions.data?.filter((item) => item.remaining_hours !== null && item.remaining_hours <= 168 && matches(item.machine_id)).length
  const kpis = [
    { icon: Cpu, name: 'Machines online', value: machines.isSuccess ? online + '/' + scoped.length : '—', tone: 'info' },
    { icon: Bell, name: 'Active alerts', value: alerts.isSuccess ? active.length : '—', tone: active.length ? 'warn' : 'ok' },
    { icon: HeartPulse, name: 'Mean health', value: mean === null ? '—' : mean + '%', tone: 'ok' },
    { icon: Wrench, name: 'Predicted failures · 7d', value: failureCount ?? '—', tone: failureCount ? 'warn' : 'neutral' },
    { icon: Radio, name: 'Messages / sec', value: system.data?.messages_per_second ?? '—', tone: 'info' },
    { icon: FileText, name: 'Log events / min', value: system.data?.logs_per_minute ?? '—', tone: 'neutral' },
  ]
  const latestIncident = incidents.data?.find((item) => item.status !== 'resolved' && matches(item.machine_id))
  return <>
    <PageHead title="Operations overview" desc="Live machine condition, alerts, and plant activity." action={<Link className="button secondary" href="/dashboard/system"><Activity size={17}/> System health</Link>}/>
    <div className="kpi-grid">{ kpis.map(({ icon: Icon, name, value, tone }) => <div key={name} className="kpi"><span className={'kpi-icon tone-' + tone}><Icon size={18}/></span><strong>{value}</strong><span>{name}</span></div>) }</div>
    <div className="overview-grid">
      <div className="stack">
        <Panel title="Plant floor" subtitle="Machine health and latest sensor readings" action={<Link className="inline-link" href="/dashboard/machines">All machines <ArrowRight size={15}/></Link>}>
          <QueryView query={machines}>{() => <MachineGrid machines={scoped} units={settings?.units}/>}</QueryView>
        </Panel>
      </div>
      <div className="stack">
        <Panel title="Live alerts" action={<Link className="inline-link" href="/dashboard/alerts">History <ArrowRight size={14}/></Link>}>
          <QueryView query={alerts}>{() => active.length ? <ul className="feed">{active.slice(0, 5).map((alert) => <li key={alert.id}><div><Badge tone={severityTone[alert.severity]} dot>{alert.severity}</Badge><time>{clock(alert.ts)}</time></div><Link href={alert.incident_id ? '/dashboard/incidents/' + alert.incident_id : '/dashboard/alerts'}>{alert.title}</Link><small>{alert.machine_id}</small></li>)}</ul> : <Empty title="No active alerts" icon={Bell}/>}</QueryView>
        </Panel>
        <Panel title="Recent events" action={<Link className="inline-link" href="/dashboard/logs">Explorer <ArrowRight size={14}/></Link>}>
          <QueryView query={logs}>{(data) => {
            const recent = data.filter((item) => matches(item.machine_id)).slice(0, 5)
            return recent.length ? <ul className="feed mono-feed">{recent.map((log) => <li key={log.id}><div><Badge tone={levelTone[log.level]}>{log.level}</Badge><time>{clock(log.ts)}</time></div><span>{log.message}</span><small>{log.source}</small></li>)}</ul> : <Empty title="No events in this scope"/>
          }}</QueryView>
        </Panel>
        <Panel title="Recommendations" action={<Sparkles size={18}/>}>
          <QueryView query={incidents}>{() => latestIncident ? <div className="recommendation"><EngineBadge engine={latestIncident.engine}/><strong>{latestIncident.title}</strong><p>{latestIncident.recommendation}</p><small>Detected {dateTime(latestIncident.ts)}</small><Link href={'/dashboard/incidents/' + latestIncident.id} className="inline-link">Read analysis <ArrowRight size={15}/></Link></div> : <Empty title="No pending recommendations" icon={Gauge}/>}</QueryView>
        </Panel>
      </div>
    </div>
  </>
}

