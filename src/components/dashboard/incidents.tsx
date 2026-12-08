'use client'

import { LocalLink as Link } from '@/components/ui/local-link'
import { useQuery } from '@tanstack/react-query'
import { Activity, ArrowLeft, ArrowUpRight, GitMerge, Radio, Terminal, Wrench } from 'lucide-react'
import { Badge, Empty, PageHead, Panel } from '@/components/ui/primitives'
import { queries, useScope } from '@/hooks/use-plant'
import { clock, dateTime, label, percent } from '@/lib/format'
import { EngineBadge, MachineLink, QueryView, severityTone, statusTone } from './common'

const eventIcon = { sensor: Activity, software: Terminal, network: Radio }
export function IncidentsPage() {
  const query = useQuery(queries.incidents)
  const { machines, matches } = useScope()
  return <><PageHead title="Root Cause Analysis" desc="Investigate incidents using correlated sensor, software, and network events."/>
    <Panel title="Incident register" action={<GitMerge size={20}/>}>
      <QueryView query={query}>{(data) => {
        const incidents = data.filter((item) => matches(item.machine_id))
        return incidents.length ? <div className="table-scroll"><table><caption className="sr-only">Correlated incidents</caption><thead><tr><th>Incident</th><th>Machine</th><th>Detected</th><th>Severity</th><th>Status</th><th><span className="sr-only">Analysis</span></th></tr></thead><tbody>{incidents.map((item) => <tr key={item.id}><td><strong>{item.title}</strong><small>{item.evidence.length} evidence events</small></td><td><MachineLink id={item.machine_id} machines={machines}/></td><td>{dateTime(item.ts)}</td><td><Badge tone={severityTone[item.severity]}>{label(item.severity)}</Badge></td><td><Badge tone={statusTone[item.status]}>{label(item.status)}</Badge></td><td><Link aria-label={'Open analysis for ' + item.title} className="inline-link" href={'/dashboard/incidents/' + item.id}>Analysis <ArrowUpRight size={15}/></Link></td></tr>)}</tbody></table></div> : <Empty title="No correlated incidents" description="Select a different scope or trigger a demo fault from System Health."/>
      }}</QueryView>
    </Panel>
  </>
}

export function IncidentPage({ id }: { id: string }) {
  const query = useQuery(queries.incident(id))
  const { machines } = useScope()
  return <><Link className="back-link" href="/dashboard/incidents"><ArrowLeft size={16}/> Root Cause Analysis</Link><QueryView query={query}>{(item) => {
    const evidence = [...item.evidence].sort((a, b) => a.ts.localeCompare(b.ts))
    const start = Date.parse(item.window.start)
    const span = Math.max(1, Date.parse(item.window.end) - start)
    return <>
      <PageHead title={item.title} desc={'Detected ' + dateTime(item.ts) + ' · ' + (machines.find((machine) => machine.id === item.machine_id)?.name ?? item.machine_id)} action={<div className="button-row"><Badge tone={severityTone[item.severity]}>{label(item.severity)}</Badge><Badge tone={statusTone[item.status]}>{label(item.status)}</Badge></div>}/>
      <Panel title="Correlation timeline" subtitle="Sensor and software evidence on a shared time axis" action={<EngineBadge engine={item.engine}/>}>
        <div className="time-axis" aria-hidden="true"><div className="time-rail">{evidence.map((event) => <span className={'axis-marker ' + event.kind} key={event.id} style={{ left: Math.max(0, Math.min(100, 100 * (Date.parse(event.ts) - start) / span)) + '%' }}/>)}</div><div><time>{clock(item.window.start)}</time><time>{clock(item.ts)}</time><time>{clock(item.window.end)}</time></div></div>
        <ol className="timeline correlated">{evidence.map((event, i) => {
          const Icon = eventIcon[event.kind]
          return <li key={event.id} id={'evidence-' + event.id}><span className="event-icon"><Icon size={18}/></span><div><span className="event-meta">Event {i + 1} · {label(event.kind)} · {event.source}</span><strong>{event.message}</strong></div><time>{clock(event.ts)}</time></li>
        })}</ol>
      </Panel>
      <div className="two-grid"><Panel title="Ranked probable causes"><ol className="cause-list">{item.ranked_causes.map((cause) => <li key={cause.cause}><div><strong>{cause.cause}</strong><Badge tone="info">{percent(cause.confidence)} confidence</Badge></div><progress value={cause.confidence} max={1} aria-label={'Confidence for ' + cause.cause}/><div className="evidence-links">{cause.evidence_ids.map((id) => <a key={id} href={'#evidence-' + id}>Event {evidence.findIndex((event) => event.id === id) + 1}</a>)}</div></li>)}</ol></Panel>
      <Panel title="Recommended response" action={<Wrench size={20}/>}><p>{item.recommendation}</p><ol className="fix-steps">{item.steps.map((step) => <li key={step}>{step}</li>)}</ol><Link className="inline-link" href="/dashboard/maintenance">View maintenance <ArrowUpRight size={16}/></Link></Panel></div>
    </>
  }}</QueryView></>
}

