'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ClipboardList, Plus } from 'lucide-react'
import { Badge, Empty, ErrorState, PageHead, Panel } from '@/components/ui/primitives'
import { Dialog } from '@/components/ui/dialog'
import dynamic from 'next/dynamic'
import { queries, useScope } from '@/hooks/use-plant'
import { dateTime, label, percent } from '@/lib/format'
import { services } from '@/lib/services'
import type { Machine, WorkOrderInput } from '@/types'
import { EngineBadge, MachineLink, QueryView, useAction } from './common'

const RiskChart = dynamic(() => import('@/components/charts/charts').then((module) => module.RiskChart), {
  loading: () => <div className="chart skeleton" role="status" aria-label="Loading risk chart" />,
})

export function MaintenancePage() {
  const predictions = useQuery(queries.predictions)
  const orders = useQuery(queries.orders)
  const { machines, scoped, matches } = useScope()
  const [creating, setCreating] = useState(false)
  const [riskId, setRiskId] = useState('')
  const complete = useAction((id: string) => services.maintenance.complete(id), ['orders'], 'Work order completed')
  const ranked = (predictions.data ?? []).filter((item) => matches(item.machine_id))
  const risk = ranked.find((item) => item.machine_id === riskId) ?? ranked[0]
  return <><PageHead title="Predictive maintenance" desc="Prioritize high-risk assets and track preventive work." action={<button type="button" className="button primary" disabled={!scoped.length} onClick={() => setCreating(true)}><Plus size={18}/> Create work order</button>}/>
    <div className="two-grid"><Panel title="Failure risk ranking" subtitle="Estimated probability in the next 7 days"><QueryView query={predictions}>{() => ranked.length ? <div className="table-scroll"><table><caption className="sr-only">Machines ranked by failure risk</caption><thead><tr><th>Machine</th><th>Risk</th><th>Remaining useful life</th></tr></thead><tbody>{ranked.map((item) => <tr key={item.machine_id}><td><MachineLink id={item.machine_id} machines={machines}/></td><td><Badge tone={item.probability > 0.6 ? 'critical' : item.probability > 0.4 ? 'warn' : 'ok'}>{percent(item.probability)}</Badge></td><td>{item.remaining_hours === null ? '> 7 days' : item.remaining_hours + ' hours'}</td></tr>)}</tbody></table></div> : <Empty title="No predictions in this scope"/>}</QueryView></Panel>
    <Panel title="Risk over time" action={<select aria-label="Machine for risk chart" value={risk?.machine_id ?? ''} onChange={(event) => setRiskId(event.target.value)}>{ranked.map((item) => <option key={item.machine_id} value={item.machine_id}>{machines.find((machine) => machine.id === item.machine_id)?.name ?? item.machine_id}</option>)}</select>}>{risk ? <><RiskChart data={risk.history}/><EngineBadge engine={risk.engine}/></> : <Empty title="No risk history available"/>}</Panel></div>
    <Panel title="Work orders" action={<ClipboardList size={20}/>}>{complete.isError && <ErrorState error={complete.error}/>}<QueryView query={orders}>{(data) => {
      const visible = data.filter((item) => matches(item.machine_id))
      return visible.length ? <div className="table-scroll"><table><caption className="sr-only">Maintenance work orders</caption><thead><tr><th>Work order</th><th>Machine</th><th>Created</th><th>Status</th><th>Action</th></tr></thead><tbody>{visible.map((item) => <tr key={item.id}><td><strong>{item.title}</strong>{item.notes && <small>{item.notes}</small>}</td><td><MachineLink id={item.machine_id} machines={machines}/></td><td>{dateTime(item.ts)}</td><td><Badge tone={item.status === 'completed' ? 'ok' : 'warn'}>{label(item.status)}</Badge></td><td>{item.status === 'open' && <button className="text-action" disabled={complete.isPending} onClick={() => complete.mutate(item.id)}>Complete</button>}</td></tr>)}</tbody></table></div> : <Empty title="No work orders in this scope"/>
    }}</QueryView></Panel>
    {creating && <WorkOrderDialog machines={scoped} close={() => setCreating(false)}/>}
  </>
}
function WorkOrderDialog({ machines, close }: { machines: Machine[]; close: () => void }) {
  const [values, setValues] = useState<WorkOrderInput>({ machine_id: machines[0]?.id ?? '', title: '', notes: '' })
  const create = useAction((input: WorkOrderInput) => services.maintenance.create(input), ['orders'], 'Work order created', close)
  return <Dialog title="Create work order" close={close}><form className="form-stack" onSubmit={(event) => { event.preventDefault(); create.mutate(values) }}>
    {create.isError && <ErrorState error={create.error}/>}
    <div className="field"><label htmlFor="wo-machine">Machine</label><select id="wo-machine" required value={values.machine_id} onChange={(event) => setValues({ ...values, machine_id: event.target.value })}>{machines.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
    <div className="field"><label htmlFor="wo-title">Work order title</label><input id="wo-title" required minLength={3} maxLength={120} value={values.title} onChange={(event) => setValues({ ...values, title: event.target.value })}/></div>
    <div className="field"><label htmlFor="wo-notes">Notes</label><textarea id="wo-notes" rows={3} maxLength={500} value={values.notes} onChange={(event) => setValues({ ...values, notes: event.target.value })}/></div>
    <button type="submit" className="button primary" disabled={create.isPending}>{create.isPending ? 'Creating…' : 'Create work order'}</button>
  </form></Dialog>
}

