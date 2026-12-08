'use client'

import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { services } from '@/lib/services'
import { useUi } from '@/store/ui'
import type { LiveEvent, Range, Settings } from '@/types'

const keysByEvent: Record<LiveEvent['type'], string[]> = {
  telemetry: ['machines', 'machine', 'predictions', 'system', 'telemetry'],

  logs: ['logs'], anomalies: ['anomalies'], incidents: ['incidents', 'incident'], alerts: ['alerts'], heartbeat: [],
}
export const queries = {
  session: { queryKey: ['session'], queryFn: () => services.auth.me(), retry: false },
  machines: { queryKey: ['machines'], queryFn: () => services.machines.list() },
  machine: (id: string) => ({ queryKey: ['machine', id], queryFn: () => services.machines.get(id) }),
  telemetry: (id: string, range: Range) => ({ queryKey: ['telemetry', id, range], queryFn: () => services.telemetry.history(id, range), refetchInterval: range === 'live' ? undefined : 15_000 }),
  logs: { queryKey: ['logs'], queryFn: () => services.logs.list() },
  anomalies: { queryKey: ['anomalies'], queryFn: () => services.anomalies.list() },
  incidents: { queryKey: ['incidents'], queryFn: () => services.incidents.list() },
  incident: (id: string) => ({ queryKey: ['incident', id], queryFn: () => services.incidents.get(id) }),
  predictions: { queryKey: ['predictions'], queryFn: () => services.maintenance.predictions() },
  orders: { queryKey: ['orders'], queryFn: () => services.maintenance.orders() },
  alerts: { queryKey: ['alerts'], queryFn: () => services.alerts.list() },
  rules: { queryKey: ['rules'], queryFn: () => services.alerts.rules() },
  system: { queryKey: ['system'], queryFn: () => services.system.status() },
  settings: { queryKey: ['settings'], queryFn: () => services.settings.get() },
}

export function usePlantStream(enabled = true, showAlerts = false) {
  const client = useQueryClient()
  const [online, setOnline] = useState(false)
  useEffect(() => {
    if (!enabled) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const pending = new Set<string>()
    const stop = services.live.subscribe((event) => {
      keysByEvent[event.type].forEach((key) => pending.add(key))
      if (showAlerts && event.type === 'alerts' && event.data.severity === 'critical' && (client.getQueryData<Settings>(['settings'])?.critical_toasts ?? true)) {
        useUi.getState().notify(event.data.title + ' · ' + event.data.machine_id, 'critical')
      }
      if (timer || !pending.size) return
      timer = setTimeout(() => {
        const keys = new Set(pending)
        pending.clear()
        timer = undefined
        void client.invalidateQueries({
          predicate: ({ queryKey }) => typeof queryKey[0] === 'string' && keys.has(queryKey[0]) && (queryKey[0] !== 'telemetry' || queryKey[2] === 'live'),
        }, { cancelRefetch: false })
      }, 650)
    }, setOnline)
    return () => { clearTimeout(timer); stop() }
  }, [client, enabled, showAlerts])
  return enabled && online
}

export function useScope() {
  const { data: machines = [] } = useQuery(queries.machines)
  const plant = useUi((s) => s.plant)
  const line = useUi((s) => s.line)
  const scoped = machines.filter((machine) => (!plant || machine.plant === plant) && (!line || machine.line === line))
  return { machines, scoped, matches: (id: string | null) => (!plant && !line) || id === null || scoped.some((machine) => machine.id === id) }
}

