import { MachinePage } from '@/components/dashboard/machines'
export default async function Page({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return <MachinePage key={id} id={id}/> }
