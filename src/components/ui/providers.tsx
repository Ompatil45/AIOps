'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { CircleCheck, CircleAlert, Info, X } from 'lucide-react'
import { useUi } from '@/store/ui'

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 5000, refetchOnWindowFocus: true } } }))
  const setTheme = useUi((s) => s.setTheme)
  const toasts = useUi((s) => s.toasts)
  const dismiss = useUi((s) => s.dismiss)
  useEffect(() => {
    setTheme(localStorage.getItem('aiops:theme') === 'dark' ? 'dark' : 'light')
  }, [setTheme])
  return <QueryClientProvider client={client}>
    {children}
    <div className="toast-stack" aria-live="polite" aria-relevant="additions">
      {toasts.map(({ id, message, tone }) => {
        const Icon = tone === 'critical' ? CircleAlert : tone === 'ok' ? CircleCheck : Info
        return <div className={'toast tone-' + tone} key={id}><Icon size={18}/><span>{message}</span><button className="icon-button" aria-label="Dismiss notification" onClick={() => dismiss(id)}><X size={16}/></button></div>
      })}
    </div>
  </QueryClientProvider>
}

