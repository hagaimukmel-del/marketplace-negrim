import { loadWelcomeBoard } from '@/lib/welcome'
import WelcomeAdmin from './WelcomeAdmin'

export const dynamic = 'force-dynamic'

export default async function WelcomePage() {
  const board = await loadWelcomeBoard()
  return <WelcomeAdmin board={board} />
}
