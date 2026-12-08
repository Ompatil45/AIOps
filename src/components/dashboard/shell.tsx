'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Activity, Bell, ChevronDown, ChevronRight, ClipboardList, Cpu, FileText, GitMerge, House, LogOut, Menu, Search, Settings2, ShieldAlert, UserRound, X } from 'lucide-react'
import { Badge, Brand, Empty, ErrorState, Loading, ThemeToggle } from '@/components/ui/primitives'
import { Dialog } from '@/components/ui/dialog'
import { PasswordRules } from '@/components/auth/auth'
import { queries, usePlantStream, useScope } from '@/hooks/use-plant'
import { services } from '@/lib/services'
import { changePasswordSchema } from '@/lib/schemas'
import { dateTime } from '@/lib/format'
import { useUi } from '@/store/ui'
import type { ChangePasswordInput, User } from '@/types'
import { ApiError, errorMessage } from '@/lib/errors'

const nav = [
  { path: '/dashboard', name: 'Overview', icon: House },
  { path: '/dashboard/machines', name: 'Machines', icon: Cpu },
  { path: '/dashboard/logs', name: 'Logs', icon: FileText },
  { path: '/dashboard/anomalies', name: 'Anomalies', icon: ShieldAlert },
  { path: '/dashboard/incidents', name: 'Root Cause Analysis', icon: GitMerge },
  { path: '/dashboard/maintenance', name: 'Maintenance', icon: ClipboardList },
  { path: '/dashboard/alerts', name: 'Alerts & Notifications', icon: Bell },
  { path: '/dashboard/system', name: 'System Health', icon: Activity },
  { path: '/dashboard/settings', name: 'Settings', icon: Settings2 },
]
export function ChangePassword({ close }: { close?: () => void }) {
  const { register, handleSubmit, watch, reset, setError, formState: { errors } } = useForm({
    resolver: zodResolver(changePasswordSchema), defaultValues: { current: '', password: '', confirm: '' },
  })
  const notify = useUi((s) => s.notify)
  const mutation = useMutation({
    mutationFn: (values: ChangePasswordInput) => services.auth.changePassword(values),
    onSuccess: () => { reset(); notify('Password updated'); close?.() },
    onError: (error) => {
      if (error instanceof ApiError && error.fields?.current) setError('current', { message: error.fields.current }, { shouldFocus: true })
      notify(errorMessage(error), 'critical')
    },
  })
  return <form className="form-stack" onSubmit={handleSubmit((values) => mutation.mutateAsync(values).catch(() => undefined))}>
    {mutation.isError && <ErrorState error={mutation.error}/>}
    {(['current', 'password', 'confirm'] as const).map((key) => <div key={key} className="field"><label htmlFor={'change-' + key}>{({ current: 'Current password', password: 'New password', confirm: 'Confirm new password' })[key]}</label><input id={'change-' + key} type="password" autoComplete={key === 'current' ? 'current-password' : 'new-password'} aria-invalid={!!errors[key]} aria-describedby={errors[key] ? 'change-' + key + '-error' : undefined} {...register(key)}/>{errors[key] && <small className="field-error" id={'change-' + key + '-error'}>{errors[key]?.message}</small>}{key === 'password' && <PasswordRules value={watch('password')}/>}</div>)}
    <button className="button primary" type="submit" disabled={mutation.isPending}>{mutation.isPending ? 'Saving…' : 'Change password'}</button>
  </form>
}

export function DashboardShell({ children }: { children: ReactNode }) {
  const session = useQuery({ ...queries.session, refetchInterval: 30_000 })
  const router = useRouter()
  const pathname = usePathname()
  useEffect(() => {
    if (session.isSuccess && !session.data) router.replace('/auth/login?reason=expired&next=' + encodeURIComponent(pathname + window.location.search))
  }, [pathname, router, session.data, session.isSuccess])
  if (session.isError) return <main id="main" className="centered"><ErrorState error={session.error} retry={() => void session.refetch()}/></main>
  if (!session.data) return <main id="main" className="centered"><Loading label="Checking owner session"/></main>
  return <DashboardFrame key={session.data.user.id} user={session.data.user}>{children}</DashboardFrame>
}

function DashboardFrame({ children, user }: { children: ReactNode; user: User }) {
  const router = useRouter()
  const pathname = usePathname()
  const queryClient = useQueryClient()
  const { machines } = useScope()
  const plant = useUi((s) => s.plant)
  const line = useUi((s) => s.line)
  const setPlant = useUi((s) => s.setPlant)
  const setLine = useUi((s) => s.setLine)
  const { data: settings } = useQuery(queries.settings)
  const { data: system } = useQuery(queries.system)
  const { data: alerts = [] } = useQuery(queries.alerts)
  const online = usePlantStream(true, true)
  const [panel, setPanel] = useState<'account' | 'alerts' | 'search' | null>(null)
  const [modal, setModal] = useState<'profile' | 'password' | null>(null)
  const [drawer, setDrawer] = useState(false)
  const [search, setSearch] = useState('')
  const sidebarToggle = useRef<HTMLButtonElement>(null)
  const sidebarClose = useRef<HTMLButtonElement>(null)
  const initials = user.name.split(/\s+/).slice(0, 2).map((word) => word[0]?.toUpperCase()).join('')
  useEffect(() => {
    if (drawer) sidebarClose.current?.focus()
  }, [drawer])
  function closeDrawer() {
    setDrawer(false)
    sidebarToggle.current?.focus()
  }
  const logout = useMutation({ mutationFn: () => services.auth.logout(), onSuccess: () => {
    queryClient.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== 'session' })
    window.location.replace('/auth/login')
  }, onError: (error) => useUi.getState().notify(errorMessage(error), 'critical') })
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setPanel(null)
      if (drawer) {
        setDrawer(false)
        sidebarToggle.current?.focus()
      }
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [drawer])
  const current = nav.find((item) => pathname === item.path || (item.path !== '/dashboard' && pathname.startsWith(item.path + '/')))
  const plants = [...new Set(machines.map((machine) => machine.plant))].sort()
  const lines = [...new Set(machines.filter((machine) => !plant || machine.plant === plant).map((machine) => machine.line))].sort()
  const openAlerts = alerts.filter((alert) => alert.status === 'open')
  const token = search.trim().toLowerCase()
  const results = token ? [
    ...nav.filter((item) => item.name.toLowerCase().includes(token)).map((item) => ({ href: item.path, title: item.name, detail: 'Dashboard page' })),
    ...machines.filter((item) => [item.name, item.kind, item.id, item.plant, item.line].join(' ').toLowerCase().includes(token)).map((item) => ({ href: '/dashboard/machines/' + item.id, title: item.name, detail: item.plant + ' / ' + item.line })),
  ].slice(0, 8) : []
  const source = settings?.mode === 'mqtt' ? system?.connection === 'connected' && online ? 'MQTT connected' : 'Disconnected' : settings?.paused ? 'Demo paused' : online ? 'Demo data' : 'Disconnected'
  return <div className="dashboard-shell">
    {drawer && <button type="button" className="sidebar-scrim" aria-label="Close sidebar" onClick={closeDrawer}/>}
    <aside id="dashboard-sidebar" className={'sidebar ' + (drawer ? 'open' : '')}>
      <div className="sidebar-brand"><Brand/><button className="icon-button close-sidebar" type="button" aria-label="Close navigation" ref={sidebarClose} onClick={closeDrawer}><X size={19}/></button></div>
      <nav aria-label="Dashboard navigation"><span className="sidebar-label">Monitor</span>{nav.map(({ path, name, icon: Icon }, i) => <div key={path}>{i === 5 && <span className="sidebar-label">Operations</span>}{i === 8 && <span className="sidebar-label">Workspace</span>}<Link href={path} onClick={() => setDrawer(false)} aria-current={current?.path === path ? 'page' : undefined} className={current?.path === path ? 'active' : ''}><Icon size={18}/>{name}</Link></div>)}</nav>
      <div className="sidebar-footer"><span className="status-dot"/><div><strong>Operations workspace</strong><span>Factory monitoring</span></div></div>
    </aside>
    <div className="workspace">
      <header className="topbar">
        <div className="topbar-location"><button type="button" className="icon-button mobile-sidebar" aria-label="Open dashboard navigation" aria-controls="dashboard-sidebar" ref={sidebarToggle} aria-expanded={drawer} onClick={() => setDrawer(!drawer)}><Menu size={20}/></button><span>Operations</span><ChevronRight size={14}/><strong>{current?.name ?? 'Dashboard'}</strong></div>
        <div className="topbar-actions">
          <div className="scope-controls">
            <select aria-label="Plant" value={plant} onChange={(event) => setPlant(event.target.value)}><option value="">All plants</option>{plants.map((item) => <option key={item}>{item}</option>)}</select>
            <select aria-label="Line" value={line} onChange={(event) => setLine(event.target.value)}><option value="">All lines</option>{lines.map((item) => <option key={item}>{item}</option>)}</select>
          </div>
          <div className="popover-root">
            <div className="global-search"><Search size={16}/><input aria-label="Search dashboard" placeholder="Search machines…" value={search} onFocus={() => setPanel('search')} onChange={(event) => { setSearch(event.target.value); setPanel('search') }} onKeyDown={(event) => {
              if (event.key === 'Enter' && results[0]) { router.push(results[0].href); setPanel(null); setSearch('') }
            }}/></div>
            {panel === 'search' && token && <div className="popover search-popover"><strong>Search results</strong>{results.length ? results.map((item) => <Link key={item.href} href={item.href} onClick={() => { setPanel(null); setSearch('') }}><span>{item.title}</span><small>{item.detail}</small></Link>) : <p>No matching pages or machines.</p>}</div>}
          </div>
          <Badge tone={source === 'Disconnected' || source === 'Demo paused' ? 'warn' : 'ok'} dot>{source}</Badge>
          <ThemeToggle/>
          <div className="popover-root">
            <button type="button" className="icon-button notification-button" aria-label="Notifications" aria-expanded={panel === 'alerts'} onClick={() => setPanel(panel === 'alerts' ? null : 'alerts')}><Bell size={18}/>{openAlerts.length > 0 && <i/>}</button>
            {panel === 'alerts' && <div className="popover notifications"><strong>Notifications</strong>{openAlerts.length ? openAlerts.slice(0, 4).map((alert) => <Link href={alert.incident_id ? '/dashboard/incidents/' + alert.incident_id : '/dashboard/alerts'} key={alert.id} onClick={() => setPanel(null)}><span>{alert.title}</span><small>{alert.machine_id} · {dateTime(alert.ts)}</small></Link>) : <Empty title="No open alerts"/>}<Link href="/dashboard/alerts" onClick={() => setPanel(null)}>View alert history</Link></div>}
          </div>
          <div className="popover-root">
            <button type="button" className="account-button" aria-label={initials + ' · Owner account'} aria-expanded={panel === 'account'} onClick={() => setPanel(panel === 'account' ? null : 'account')}><span className="avatar">{initials}</span><ChevronDown size={14}/></button>
            {panel === 'account' && <div className="popover account-popover"><strong>{user.name}</strong><small>{user.email}</small><button onClick={() => { setPanel(null); setModal('profile') }}><UserRound size={16}/> Profile</button><button onClick={() => { setPanel(null); setModal('password') }}><Settings2 size={16}/> Change password</button><button disabled={logout.isPending} onClick={() => logout.mutate()}><LogOut size={16}/> Sign out</button></div>}
          </div>
        </div>
      </header>
      <main className="dashboard-main" id="main">{children}</main>
    </div>
    {modal === 'profile' && <Dialog title="Owner profile" close={() => setModal(null)}><dl className="details"><div><dt>Name</dt><dd>{user.name}</dd></div><div><dt>Email</dt><dd>{user.email}</dd></div><div><dt>Role</dt><dd>Owner</dd></div></dl></Dialog>}
    {modal === 'password' && <Dialog title="Change password" close={() => setModal(null)}><ChangePassword close={() => setModal(null)}/></Dialog>}
  </div>
}

