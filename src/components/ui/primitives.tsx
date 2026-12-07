'use client'

import Link from 'next/link'
import { Activity, AlertTriangle, Box, Moon, Sun, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { errorMessage } from '@/lib/errors'
import { useUi } from '@/store/ui'

export function Brand() {
  return <Link href="/" className="brand" aria-label="UnifiedAIOps home"><span className="brand-icon"><Activity size={22} strokeWidth={2.6}/></span><span>Unified<span className="brand-accent">AIOps</span></span></Link>
}
export function ThemeToggle() {
  const theme = useUi((s) => s.theme)
  const setTheme = useUi((s) => s.setTheme)
  const Icon = theme === 'dark' ? Sun : Moon
  return <button type="button" className="icon-button" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'} title="Toggle theme"><Icon size={17}/></button>
}
export function Badge({ children, tone = 'neutral', dot = false }: { children: ReactNode; tone?: string; dot?: boolean }) {
  return <span className={'badge tone-' + tone}>{dot && <span className="status-dot" aria-hidden="true"/>}{children}</span>
}
export function Panel({ title, subtitle, action, children, className = '' }: { title?: string; subtitle?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={'panel ' + className}>{(title || action) && <div className="panel-heading"><div>{title && <h2>{title}</h2>}{subtitle && <p>{subtitle}</p>}</div>{action}</div>}{children}</section>
}
export function PageHead({ title, desc, action }: { title: string; desc: string; action?: ReactNode }) {
  return <div className="page-heading"><div><h1>{title}</h1><p>{desc}</p></div>{action}</div>
}
export function Empty({ title = 'No records found', description, icon: Icon = Box }: { title?: string; description?: string; icon?: LucideIcon }) {
  return <div className="empty"><Icon size={24}/><strong>{title}</strong>{description && <p>{description}</p>}</div>
}
export function Loading({ label = 'Loading', rows = 3 }: { label?: string; rows?: number }) {
  return <div className="loading" role="status" aria-label={label}>{Array.from({ length: rows }, (_, i) => <div className="skeleton" key={i}/>)}</div>
}
export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  return <div className="error-state" role="alert"><AlertTriangle size={19}/><div><strong>{errorMessage(error)}</strong>{retry && <button className="text-action" type="button" onClick={retry}>Try again</button>}</div></div>
}

