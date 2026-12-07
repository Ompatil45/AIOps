import { notFound } from 'next/navigation'
import { Overview } from '@/components/dashboard/overview'
import { MachinePage, MachinesPage } from '@/components/dashboard/machines'
import { AnomaliesPage, LogsPage } from '@/components/dashboard/events'
import { IncidentPage, IncidentsPage } from '@/components/dashboard/incidents'
import { MaintenancePage } from '@/components/dashboard/maintenance'
import { AlertsPage } from '@/components/dashboard/alerts'
import { SettingsPage, SystemPage } from '@/components/dashboard/system'

const pages = { machines: MachinesPage, logs: LogsPage, anomalies: AnomaliesPage, incidents: IncidentsPage, maintenance: MaintenancePage, alerts: AlertsPage, system: SystemPage, settings: SettingsPage }
export default async function DashboardPage({ params }: { params: Promise<{ section?: string[] }> }) {
  const { section = [] } = await params
  if (section.length === 0) return <Overview/>
  const [view, id] = section
  if (section.length === 2 && view === 'machines') return <MachinePage key={id} id={id}/>
  if (section.length === 2 && view === 'incidents') return <IncidentPage key={id} id={id}/>
  if (section.length !== 1 || !Object.hasOwn(pages, view)) notFound()
  const Page = pages[view as keyof typeof pages]
  return <Page/>
}

