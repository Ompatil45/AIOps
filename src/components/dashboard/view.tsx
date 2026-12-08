'use client'

import { usePathname } from 'next/navigation'
import { Empty } from '@/components/ui/primitives'
import { parseDashboardPath } from '@/lib/routes'
import { AlertsPage } from './alerts'
import { AnomaliesPage, LogsPage } from './events'
import { IncidentPage, IncidentsPage } from './incidents'
import { MachinePage, MachinesPage } from './machines'
import { MaintenancePage } from './maintenance'
import { Overview } from './overview'
import { SettingsPage, SystemPage } from './system'

const screens = {
  overview: Overview,
  machines: MachinesPage,
  logs: LogsPage,
  anomalies: AnomaliesPage,
  incidents: IncidentsPage,
  maintenance: MaintenancePage,
  alerts: AlertsPage,
  system: SystemPage,
  settings: SettingsPage,
}

export function DashboardView() {
  const pathname = usePathname()
  const route = parseDashboardPath(pathname)
  if (!route) return <Empty title="Page unavailable" />
  if ('id' in route) {
    const { id } = route
    return route.screen === 'machine' ? <MachinePage key={id} id={id}/> : <IncidentPage key={id} id={id}/>
  }
  const Screen = screens[route.screen]
  return <Screen/>
}
