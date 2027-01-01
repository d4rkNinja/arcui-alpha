'use client'
import { BlockStateDemo } from '../dashboards/stat-row-state'
import { AiInsightCard } from './ai-insight-card'

/** The block with a switch for its sample data states. */
export function AiInsightCardDemo() {
  return <BlockStateDemo>{(state) => <AiInsightCard {...state} />}</BlockStateDemo>
}
