'use client'

import { LocalLink as Link } from '@/components/ui/local-link'
import { useMutation, useQueryClient, type UseQueryResult } from '@tanstack/react-query'
import { ArrowUpRight, Cpu } from 'lucide-react'
import type { ReactNode } from 'react'
import { Badge, Empty, ErrorState, Loading } from '@/components/ui/primitives'
import { Sparkline } from '@/components/charts/sparkline'
import { clock, convertMetric, label, metricInfo, metricUnit } from '@/lib/format'
import { errorMessage } from '@/lib/errors'
import { useUi } from '@/store/ui'
import type { Machine, Settings } from '@/types'

export const levelTone = { DEBUG: 'neutral', INFO: 'info', WARN: 'warn', ERROR: 'critical' }
export const severityTone = { info: 'info', warning: 'warn', critical: 'critical' }
export const statusTone = { open: 'warn', acknowledged: 'info', resolved: 'ok' }
export function QueryView<T>({ query, children }: { query: UseQueryResult<T>; children: (data: T) => ReactNode }) {
  if (query.isError) return <ErrorState error={query.error} retry={() => void query.refetch()}/>
  if (query.data === undefined) return <Loading/>
  return children(query.data)
}
export function useAction<Input, Result>(action: (input: Input) => Promise<Result>, keys: string[], message?: string, after?: (result: Result) => void) {
  const client = useQueryClient()
  const notify = useUi((s) => s.notify)
  return useMutation({
    mutationFn: action,
    onSuccess: (result) => {
      for (const key of keys) void client.invalidateQueries({ queryKey: [key] })
      if (message) notify(message)
      after?.(result)
    },
    onError: (error) => notify(errorMessage(error), 'critical'),
  })
}
export function MachineLink({ id, machines }: { id: string; machines: Machine[] }) {
  return <Link href={'/dashboard/machines/' + id}>{machines.find((machine) => machine.id === id)?.name ?? id}</Link>
}
export function EngineBadge({ engine }: { engine: 'rule_based' | 'ml' | 'llm' }) {
  return <Badge tone="info">{engine === 'rule_based' ? 'Source: rule-based demo engine' : 'Source: AI provider'}</Badge>
}
export function HealthRing({ score }: { score: number }) {
  return <div className="health-ring" role="img" aria-label={score + '% machine health'} style={{ background: 'conic-gradient(' + (score >= 85 ? 'var(--ok)' : score >= 70 ? 'var(--warn)' : 'var(--critical)') + ' ' + score + '%, var(--raised) 0)' }}><span>{score}<small>%</small></span></div>
}
export function MachineGrid({ machines, units = 'metric' }: { machines: Machine[]; units?: Settings['units'] }) {
  if (!machines.length) return <Empty title="No machines in this scope" description="Select a different plant or line."/>
  return <div className="machine-grid">{machines.map((machine) => <Link key={machine.id} className="machine-card" href={'/dashboard/machines/' + machine.id}>
    <div className="machine-card-top"><span className="machine-icon"><Cpu size={18}/></span><Badge tone={machine.status === 'online' ? 'ok' : machine.status === 'offline' ? 'critical' : 'warn'} dot>{label(machine.status)}</Badge><ArrowUpRight className="machine-arrow" size={17}/></div>
    <div className="machine-card-body"><div><h3>{machine.name}</h3><p>{machine.plant} / {machine.line}</p></div><HealthRing score={machine.health.score}/></div>
    <Sparkline values={machine.sparkline} color={machine.status === 'online' ? 'var(--brand)' : 'var(--warn)'}/>
    <div className="machine-card-bottom"><span>{convertMetric('temperature_c', machine.last.metrics.temperature_c, units).toFixed(metricInfo.temperature_c.digits)} {metricUnit('temperature_c', units)}</span><time>{clock(machine.last.ts)}</time></div>
  </Link>)}</div>
}

