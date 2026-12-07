import type { Metadata } from 'next'
import { GeistSans } from 'geist/font/sans'
import { GeistMono } from 'geist/font/mono'
import { Providers } from '@/components/ui/providers'
import '@/styles/tokens.css'
import '@/styles/global.css'

export const metadata: Metadata = {
  title: { default: 'UnifiedAIOps · Smart factory monitoring', template: '%s · UnifiedAIOps' },
  description: 'Live machine telemetry, software logs, and maintenance insights in one factory operations dashboard.',
}
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" suppressHydrationWarning className={GeistSans.variable + ' ' + GeistMono.variable}><body><a className="skip-link" href="#main">Skip to content</a><Providers>{children}</Providers></body></html>
}

