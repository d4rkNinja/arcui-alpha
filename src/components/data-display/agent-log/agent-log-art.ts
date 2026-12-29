/** The mark and tone for each kind of lookup in the sample run. */
import { Database, Rocket, ScrollText } from 'lucide-react'

export const toolMarks = {
  data: { Icon: Database, tone: 'var(--tone-teal)' },
  deploy: { Icon: Rocket, tone: 'var(--tone-amber)' },
  logs: { Icon: ScrollText, tone: 'var(--tone-sky)' },
} as const
