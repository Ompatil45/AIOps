'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, History, TrendingDown, TrendingUp } from 'lucide-react'
import { Badge, Empty, PageHead, Panel } from '@/components/ui/primitives'
import { SensorChart } from '@/components/charts/charts'
import { queries, useScope } from '@/hooks/use-plant'
import { clock, convertMetric, dateTime, label, metricInfo, metricUnit, percent } from '@/lib/format'
import { metricNames, requiredMetrics } from '@/lib/schemas'
import type { Range, RequiredMetric } from '@/types'
import { EngineBadge, HealthRing, MachineGrid, QueryView, levelTone } from './common'

const ranges: Range[] = ['live', '15m', '1h', '24h', '7d']
const primary = new Set<string>(requiredMetrics)
export function MachinesPage() {
  const query = useQuery(queries.machines)
  const { scoped } = useScope()
  const { data: settings } = useQuery(queries.settings)
  const [search, setSearch] = useState('')
  return <><PageHead title="Machines" desc="Inspect assets across plants and production lines."/>
    <Panel title="Machine inventory" subtitle={scoped.length + ' machines in scope'} action={<input aria-label="Filter machines" placeholder="Filter machines…" value={search} onChange={(event) => setSearch(event.target.value)}/>}>
      <QueryView query={query}>{() => <MachineGrid units={settings?.units} machines={scoped.filter((machine) => (machine.name + ' ' + machine.kind + ' ' + machine.id).toLowerCase().includes(search.trim().toLowerCase()))}/>}</QueryView>
    </Panel>
  </>
}
export function MachinePage({ id }: { id: string }) {
  const machine = useQuery(queries.machine(id))
  const [range, setRange] = useState<Range>('live')
  const telemetry = useQuery(queries.telemetry(id, range))
  const logs = useQuery(queries.logs)
  const { data: anomalies = [] } = useQuery(queries.anomalies)
  const predictions = useQuery(queries.predictions)
  const { data: settings } = useQuery(queries.settings)
  const { data: orders = [] } = useQuery(queries.orders)
  const units = settings?.units ?? 'metric'
  return <><Link href="/dashboard/machines" className="back-link"><ArrowLeft size={16}/> Machines</Link><QueryView query={machine}>{(asset) => <>
    <PageHead title={asset.name} desc={asset.kind + ' · ' + asset.plant + ' / ' + asset.line} action={<Badge tone={asset.status === 'online' ? 'ok' : asset.status === 'offline' ? 'critical' : 'warn'} dot>{label(asset.status)}</Badge>}/>
    <div className="three-grid">
      <Panel title="Machine health"><div className="health-detail"><HealthRing score={asset.health.score}/><div>{asset.health.trend >= 0 ? <TrendingUp size={17}/> : <TrendingDown size={17}/>} <span>{asset.health.trend > 0 ? '+' : ''}{asset.health.trend.toFixed(1)} trend</span></div></div><EngineBadge engine={asset.health.engine}/></Panel>
      <Panel title="Failure prediction"><QueryView query={predictions}>{(list) => {
        const item = list.find((prediction) => prediction.machine_id === id)
        return item ? <><dl className="details"><div><dt>7-day probability</dt><dd>{percent(item.probability)}</dd></div><div><dt>Estimated time to failure</dt><dd>{item.remaining_hours === null ? 'No failure forecast' : item.remaining_hours + ' h'}</dd></div><div><dt>Confidence</dt><dd>{percent(item.confidence)}</dd></div></dl><EngineBadge engine={item.engine}/></> : <Empty title="No prediction available"/>
      }}</QueryView></Panel>
      <Panel title="Edge & gateway"><dl className="details"><div><dt>Edge device</dt><dd>{asset.edge_id}</dd></div><div><dt>Gateway</dt><dd>{asset.gateway_id}</dd></div><div><dt>Firmware</dt><dd>{asset.firmware}</dd></div><div><dt>RSSI</dt><dd>{asset.last.quality.rssi_dbm} dBm</dd></div><div><dt>Last heartbeat</dt><dd>{clock(asset.last.ts)}</dd></div></dl></Panel>
    </div>
    <Panel title="Sensor telemetry" subtitle="Dashed lines mark configured thresholds. Red dots mark detected anomalies." action={<div className="segmented" aria-label="Telemetry time range">{ranges.map((choice) => <button key={choice} type="button" aria-pressed={range === choice} onClick={() => setRange(choice)}>{label(choice)}</button>)}</div>}>
      <QueryView query={telemetry}>{(data) => data.length ? <div className="sensor-grid">{metricNames.filter((metric) => data.some((frame) => frame.metrics[metric] !== null)).map((metric) => {
        const actual = asset.last.metrics[metric]
        const threshold = primary.has(metric) ? settings?.thresholds[metric as RequiredMetric] : undefined
        return <article key={metric}><header><h3>{metricInfo[metric].label}</h3><strong>{actual === null ? '—' : convertMetric(metric, actual, units).toFixed(metricInfo[metric].digits) + ' ' + metricUnit(metric, units)}</strong></header><SensorChart frames={data} metric={metric} range={range} units={units} threshold={threshold} markers={anomalies.filter((item) => item.machine_id === id)}/></article>
      })}</div> : <Empty title="No telemetry for this interval"/>}</QueryView>
    </Panel>
    <div className="two-grid">
      <Panel title="Related logs"><QueryView query={logs}>{(all) => {
        const related = all.filter((log) => log.machine_id === id).slice(0, 8)
        return related.length ? <ul className="feed mono-feed">{related.map((log) => <li key={log.id}><div><Badge tone={levelTone[log.level]}>{log.level}</Badge><time>{dateTime(log.ts)}</time></div><span>{log.message}</span><small>{log.source}</small></li>)}</ul> : <Empty title="No related logs"/>
      }}</QueryView></Panel>
      <Panel title="Maintenance history"><ul className="activity-list">{[...orders.filter((item) => item.machine_id === id && item.status === 'completed'), ...asset.maintenance].sort((a, b) => b.ts.localeCompare(a.ts)).map((item) => <li key={item.ts + item.title}><History size={17}/><div><strong>{item.title}</strong><time>{dateTime(item.ts)}</time></div></li>)}</ul></Panel>
    </div>
  </>}</QueryView></>
}

