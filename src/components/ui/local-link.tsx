'use client'

import Link from 'next/link'
import type { ComponentProps } from 'react'
import { navigateLocally } from '@/lib/routes'

type Props = Omit<ComponentProps<typeof Link>, 'href' | 'onNavigate'> & { href: string }

export function LocalLink({ href, replace, prefetch = false, ...props }: Props) {
  return <Link {...props} href={href} replace={replace} prefetch={prefetch} onNavigate={(event) => {
    if (navigateLocally(href, replace)) event.preventDefault()
  }}/>
}
