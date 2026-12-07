import { notFound } from 'next/navigation'
import { z } from 'zod'
import { AuthPage } from '@/components/auth/auth'

const steps = z.enum(['login', 'signup', 'forgot-password', 'verify-code', 'reset-password', 'verify-email'])
export default async function Page({ params, searchParams }: { params: Promise<{ step: string }>; searchParams: Promise<{ next?: string; reason?: string }> }) {
  const [{ step }, search] = await Promise.all([params, searchParams])
  const parsed = steps.safeParse(step)
  if (!parsed.success) notFound()
  return <AuthPage step={parsed.data} next={typeof search.next === 'string' ? search.next : ''} reason={typeof search.reason === 'string' ? search.reason : ''}/>
}

