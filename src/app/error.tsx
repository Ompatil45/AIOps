'use client'

import { ErrorState } from '@/components/ui/primitives'

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  return <main id="main" className="centered"><ErrorState error={error} retry={reset}/></main>
}

