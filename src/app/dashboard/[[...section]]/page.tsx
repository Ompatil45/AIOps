import { notFound } from 'next/navigation'
import { DashboardView } from '@/components/dashboard/view'
import { dashboardSections, parseDashboardRoute } from '@/lib/routes'

export function generateStaticParams() {
  return [{ section: [] }, ...dashboardSections.map((section) => ({ section: [section] }))]
}

export default async function DashboardPage({ params }: { params: Promise<{ section?: string[] }> }) {
  const { section = [] } = await params
  if (!parseDashboardRoute(section)) notFound()
  return <DashboardView/>
}
