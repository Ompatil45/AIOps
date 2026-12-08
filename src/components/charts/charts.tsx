'use client'

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceArea, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useId } from 'react'
import { clock, convertMetric, dateTime, metricInfo, metricUnit } from '@/lib/format'
import type { Anomaly, Metric, Range, Settings, Telemetry } from '@/types'

const tooltip = { background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 8, fontSize: 12 }
export function Sparkline({ values, color = 'var(--brand)' }: { values: number[]; color?: string }) {
  const id = useId()
  return <div className="sparkline" aria-hidden="true"><ResponsiveContainer width="100%" height="100%" minWidth={0}>
    <AreaChart accessibilityLayer={false} data={values.map((value) => ({ value }))}>
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity={0.27}/><stop offset="100%" stopColor={color} stopOpacity={0}/></linearGradient></defs>
      <YAxis domain={['dataMin - 0.1', 'dataMax + 0.1']} hide/>
      <Area type="monotone" dataKey="value" stroke={color} strokeWidth={1.5} fill={'url(#' + id + ')'} isAnimationActive={false}/>
    </AreaChart>
  </ResponsiveContainer></div>
}

export function SensorChart({ frames, metric, range, units, threshold, markers }: { frames: Telemetry[]; metric: Metric; range: Range; units: Settings['units']; threshold?: number; markers: Anomaly[] }) {
  const display = metricInfo[metric]
  const unit = metricUnit(metric, units)
  const chart = frames.flatMap((frame) => {
    const raw = frame.metrics[metric]
    return raw === null ? [] : [{ time: Date.parse(frame.ts), value: Number(convertMetric(metric, raw, units).toFixed(display.digits)) }]
  })
  const limit = threshold === undefined ? undefined : convertMetric(metric, threshold, units)
  const axisTime = (ms: number) => range === '24h' || range === '7d' ? dateTime(new Date(ms).toISOString()) : clock(new Date(ms).toISOString())
  const visible = markers.flatMap((marker) => {
    const time = Date.parse(marker.ts)
    if (marker.metric !== metric || time < (chart[0]?.time ?? Infinity) || time > (chart.at(-1)?.time ?? 0)) return []
    const closest = chart.reduce((best, point) => Math.abs(point.time - time) < Math.abs(best.time - time) ? point : best)
    return [{ id: marker.id, ...closest }]
  })
  return <div className="chart" role="img" aria-label={display.label + ' history in ' + unit + '. ' + visible.length + ' anomaly markers.'}><ResponsiveContainer width="100%" height="100%" minWidth={0}>
    <LineChart data={chart} margin={{ top: 10, left: 0, right: 15, bottom: 5 }}>
      <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="4 5"/>
      <XAxis dataKey="time" type="number" domain={['dataMin', 'dataMax']} tickFormatter={axisTime} minTickGap={38} tick={{ fontSize: 10, fill: 'var(--muted)' }} axisLine={false} tickLine={false}/>
      <YAxis width={48} tick={{ fontSize: 10, fill: 'var(--muted)' }} domain={limit === undefined ? ['auto', 'auto'] : ([lo, hi]: readonly [number, number]) => [Math.floor(Math.min(lo, limit) - 0.5), Math.ceil(Math.max(hi, limit) + 0.5)]} axisLine={false} tickLine={false}/>
      <Tooltip labelFormatter={(value) => typeof value === 'number' ? axisTime(value) : value} contentStyle={tooltip} formatter={(value) => [String(value) + ' ' + unit, display.label]}/>
      {limit !== undefined && <ReferenceArea y1={limit} fill="var(--critical)" fillOpacity={0.09}/>}
      {limit !== undefined && <ReferenceLine y={limit} stroke="var(--critical)" strokeDasharray="5 5"/>}
      <Line type="monotone" dataKey="value" stroke={display.color} strokeWidth={2} dot={false} isAnimationActive={false}/>
      {visible.map((point) => <ReferenceDot key={point.id} x={point.time} y={point.value} r={5} fill="var(--critical)" stroke="var(--surface)"/>)}
    </LineChart>
  </ResponsiveContainer></div>
}
export function Histogram({ counts }: { counts: { level: string; total: number }[] }) {
  return <div className="histogram" role="img" aria-label={counts.map((item) => item.level + ' ' + item.total).join(', ')}><ResponsiveContainer width="100%" height="100%" minWidth={0}><BarChart data={counts}>
    <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="4 5"/><XAxis dataKey="level" tick={{ fontSize: 11, fill: 'var(--muted)' }} axisLine={false} tickLine={false}/><YAxis allowDecimals={false} width={28} tick={{ fontSize: 10, fill: 'var(--muted)' }} axisLine={false} tickLine={false}/>
    <Tooltip contentStyle={tooltip} cursor={{ fill: 'var(--raised)' }}/><Bar dataKey="total" fill="var(--brand)" radius={[5, 5, 0, 0]} maxBarSize={65} name="Events" isAnimationActive={false}/>
  </BarChart></ResponsiveContainer></div>
}
export function RiskChart({ data }: { data: { ts: string; risk: number }[] }) {
  return <div className="chart" role="img" aria-label="Predicted failure risk over time"><ResponsiveContainer width="100%" height="100%" minWidth={0}><AreaChart data={data.map((item) => ({ ...item, time: Date.parse(item.ts), risk: Math.round(item.risk * 100) }))}>
    <CartesianGrid vertical={false} strokeDasharray="4 4" stroke="var(--line)"/><XAxis type="number" dataKey="time" domain={['dataMin', 'dataMax']} tickFormatter={(value) => dateTime(new Date(value).toISOString())} minTickGap={32} tick={{ fontSize: 10, fill: 'var(--muted)' }} tickLine={false} axisLine={false}/><YAxis unit="%" domain={[0, 100]} width={45} tick={{ fontSize: 10, fill: 'var(--muted)' }} tickLine={false} axisLine={false}/>
    <Tooltip labelFormatter={(value) => typeof value === 'number' ? dateTime(new Date(value).toISOString()) : value} contentStyle={tooltip} formatter={(value) => [String(value) + '%', 'Failure risk']}/><Area type="monotone" dataKey="risk" stroke="var(--brand)" strokeWidth={2} fill="var(--brand)" fillOpacity={0.13} isAnimationActive={false}/>
  </AreaChart></ResponsiveContainer></div>
}

