import { loadCommunicationHealth } from '@/lib/communication-health'
import { loadMailingHistory } from '@/lib/admin-mail'
import CommunicationAdmin from './CommunicationAdmin'

export const dynamic = 'force-dynamic'

export default async function CommunicationPage() {
  const [health, mailings] = await Promise.all([loadCommunicationHealth(), loadMailingHistory()])
  return <CommunicationAdmin health={health} mailings={mailings} />
}
