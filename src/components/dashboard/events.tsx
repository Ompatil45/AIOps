'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Pause, Play, Search } from 'lucide-react'
import { Dialog } from '@/components/ui/dialog'
import { Badge, Empty, ErrorState, PageHead, Panel } from '@/components/ui/primitives'
import dynamic from 'next/dynamic'
import { queries, useScope } from '@/hooks/use-plant'
import { clock, convertMetric, dateTime, label, metricInfo, metricUnit } from '@/lib/format'
import type { Log, Status } from '@/types'
import { services } from '@/lib/services'
import { EngineBadge, MachineLink, QueryView, levelTone, severityTone, statusTone, useAction } from './common'

const Histogram = dynamic(() => import('@/components/charts/charts').then((module) => module.Histogram), {
  loading: () => <div className="histogram skeleton" role="status" aria-label="Loading histogram" />,
})

const levels = ['DEBUG', 'INFO', 'WARN', 'ERROR']
export function LogsPage() {
  const query = useQuery(queries.logs)
  const { scoped, matches } = useScope()
  const [paused, setPaused] = useState<Log[] | null>(null)
  const [level, setLevel] = useState('')
  const [source, setSource] = useState('')
  const [machine, setMachine] = useState('')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Log | null>(null)
  const [limit, setLimit] = useState(30)
  const all = paused ?? query.data ?? []
  const sources = [...new Set(all.map((log) => log.source))].sort()
  const filtered = all.filter((log) => matches(log.machine_id) && (!source || log.source === source) && (!machine || log.machine_id === machine) && (!level || log.level === level) && [log.message, log.source, log.machine_id, JSON.stringify(log.fields)].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
  return <><PageHead title="Logs" desc="Search machine, software, and network events in one live stream." action={<button type="button" className="button secondary" onClick={() => setPaused(paused ? null : all)}>{paused ? <Play size={17}/> : <Pause size={17}/>} {paused ? 'Resume live tail' : 'Pause live tail'}</button>}/>
    <Panel title="Severity histogram" subtitle="Counts for the current filter"><Histogram counts={levels.map((name) => ({ level: name, total: filtered.filter((item) => item.level === name).length }))}/></Panel>
    <Panel title="Event stream" action={<Badge tone={paused ? 'warn' : 'ok'} dot>{paused ? 'Paused' : 'Live tail'}</Badge>}>
      <div className="filters">
        <div className="search-field"><Search size={16}/><input aria-label="Search logs" placeholder="Search events…" value={search} onChange={(event) => setSearch(event.target.value)}/></div>
        <select aria-label="Filter by log level" value={level} onChange={(event) => setLevel(event.target.value)}><option value="">All severities</option>{levels.map((item) => <option key={item}>{item}</option>)}</select>
        <select aria-label="Filter by log source" value={source} onChange={(event) => setSource(event.target.value)}><option value="">All sources</option>{sources.map((item) => <option key={item}>{item}</option>)}</select>
        <select aria-label="Filter logs by machine" value={machine} onChange={(event) => setMachine(event.target.value)}><option value="">All machines</option>{scoped.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
      </div>
      <QueryView query={query}>{() => filtered.length ? <><div className="table-scroll"><table className="logs-table"><caption className="sr-only">Filtered log events</caption><thead><tr><th>Time</th><th>Level</th><th>Source</th><th>Machine</th><th>Message</th></tr></thead><tbody>{filtered.slice(0, limit).map((log) => <tr key={log.id}><td><time dateTime={log.ts} title={dateTime(log.ts)}>{clock(log.ts)}</time></td><td><Badge tone={levelTone[log.level]}>{log.level}</Badge></td><td>{log.source}</td><td>{log.machine_id ?? '—'}</td><td><button type="button" className="log-row-button" onClick={() => setSelected(log)}>{log.message}</button></td></tr>)}</tbody></table></div>
        {filtered.length > limit && <button className="button secondary table-more" onClick={() => setLimit(limit + 30)}>Show more events</button>}</> : <Empty title="No matching events" description="Adjust the filters or try a different search term."/>}</QueryView>
    </Panel>
    {selected && <Dialog drawer title="Log event" close={() => setSelected(null)}><div className="stack"><Badge tone={levelTone[selected.level]}>{selected.level}</Badge><p>{selected.message}</p><dl className="details"><div><dt>Timestamp</dt><dd>{dateTime(selected.ts)}</dd></div><div><dt>Source</dt><dd>{selected.source}</dd></div><div><dt>Machine</dt><dd>{selected.machine_id ?? 'System'}</dd></div></dl><h3>Event fields</h3><pre className="code-block">{JSON.stringify(selected.fields, null, 2)}</pre></div></Dialog>}
  </>
}

export function AnomaliesPage() {
  const query = useQuery(queries.anomalies)
  const { data: settings } = useQuery(queries.settings)
  const units = settings?.units ?? 'metric'
  const { machines, matches } = useScope()
  const [filter, setFilter] = useState('')
  const change = useAction(({ id, status }: { id: string; status: Status }) => services.anomalies.setStatus(id, status), ['anomalies'], 'Anomaly updated')
  const recent = (query.data ?? []).filter((item) => matches(item.machine_id))
  return <><PageHead title="Anomalies" desc="Review unexpected signals and track their investigation status."/>
    <div className="two-grid split-wide"><Panel title="Anomaly register" action={<select aria-label="Filter anomaly status" value={filter} onChange={(event) => setFilter(event.target.value)}><option value="">All statuses</option>{Object.keys(statusTone).map((status) => <option value={status} key={status}>{label(status)}</option>)}</select>}>
      {change.isError && <ErrorState error={change.error}/>}
      <QueryView query={query}>{() => {
        const shown = recent.filter((item) => !filter || item.status === filter)
        return shown.length ? <div className="table-scroll"><table><caption className="sr-only">Detected anomalies</caption><thead><tr><th>Signal</th><th>Machine</th><th>Severity</th><th>Status</th><th>Action</th></tr></thead><tbody>{shown.map((item) => <tr key={item.id}><td><strong>{item.title}</strong><small>{metricInfo[item.metric].label} · {convertMetric(item.metric, item.value, units).toFixed(metricInfo[item.metric].digits)} {metricUnit(item.metric, units)}</small></td><td><MachineLink id={item.machine_id} machines={machines}/></td><td><Badge tone={severityTone[item.severity]}>{label(item.severity)}</Badge></td><td><Badge tone={statusTone[item.status]}>{label(item.status)}</Badge></td><td>{item.status !== 'resolved' && <button disabled={change.isPending} className="text-action" onClick={() => change.mutate({ id: item.id, status: item.status === 'open' ? 'acknowledged' : 'resolved' })}>{item.status === 'open' ? 'Acknowledge' : 'Resolve'}</button>}</td></tr>)}</tbody></table></div> : <Empty title="No anomalies in this view"/>
      }}</QueryView>
    </Panel><Panel title="Detection timeline" subtitle="Most recent signals"><QueryView query={query}>{() => recent.length ? <ol className="timeline simple">{recent.slice(0, 8).map((item) => <li key={item.id}><div><time>{dateTime(item.ts)}</time><Badge tone={severityTone[item.severity]}>{label(item.severity)}</Badge></div><strong>{item.title}</strong><MachineLink id={item.machine_id} machines={machines}/></li>)}</ol> : <Empty title="No detections yet"/>}</QueryView><EngineBadge engine="rule_based"/></Panel></div>
  </>
}

