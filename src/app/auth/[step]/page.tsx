import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { AuthFrame, AuthPage } from '@/components/auth/auth'
import { Loading } from '@/components/ui/primitives'
import { authSteps, parseAuthStep } from '@/lib/routes'

export const dynamicParams = false

export function generateStaticParams() {
  return authSteps.map((step) => ({ step }))
}

export default async function Page({ params }: { params: Promise<{ step: string }> }) {
  const { step } = await params
  if (!parseAuthStep(step)) notFound()
  return <Suspense fallback={<AuthFrame><Loading label="Checking session" /></AuthFrame>}>
    <AuthPage/>
  </Suspense>
}

