'use client'
import { useState } from 'react'
import { money } from '../../utilities/cx'
import { AnimatedList, kit, Panel } from '../../components/kit/kit'
import { WaterfallChart } from '../../components/charts/waterfall-chart/waterfall-chart'

const accounts: Record<string, [string, number][]> = { New: [['Northwind', 18], ['Globex', 16]], Expansion: [['Initech', 12]], Contraction: [['Umbrella', -8]], Churn: [['Hooli', -15]] }

/** A recurring revenue bridge whose bars open the accounts behind each move. Sample accounts. */
export function MrrWaterfall() {
  const [move, setMove] = useState('New')
  return (
    <Panel title="Monthly recurring revenue">
      <WaterfallChart onSelect={(l) => accounts[l] && setMove(l)} />
      <h4 className={kit.heading}>{move} accounts</h4>
      <AnimatedList items={accounts[move]} getKey={(a) => a[0]}>{([name, v]) => <div className={kit.item}><span className={kit.grow}>{name}</span><span className={v > 0 ? kit.success : kit.danger}>{money(v * 1000)}</span></div>}</AnimatedList>
    </Panel>
  )
}
