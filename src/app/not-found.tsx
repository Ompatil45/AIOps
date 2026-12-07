import Link from 'next/link'
import { Empty } from '@/components/ui/primitives'

export default function NotFound() {
  return <main id="main" className="centered"><Empty title="Page unavailable" description="This address does not match an available page."/><Link className="button primary" href="/">Return home</Link></main>
}

