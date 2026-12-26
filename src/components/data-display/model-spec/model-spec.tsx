'use client'
import { useState } from 'react'
import { money, compact } from '../../../utilities/cx'
import { kit, Panel, Swap, Row } from '../../kit/kit'
import { AnimatedCounter } from '../animated-counter/animated-counter'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { Slider } from '../../inputs/slider/slider'

export type Model = { id: string; name: string; context: number; input: number; output: number }
const sample: Model[] = [{ id: 's', name: 'Small', context: 128000, input: 0.3, output: 1.2 }, { id: 'm', name: 'Medium', context: 200000, input: 3, output: 15 }, { id: 'l', name: 'Large', context: 1000000, input: 12, output: 60 }]

/** Compare model limits and estimate a monthly bill. Sample prices. */
export function ModelSpec({ models = sample }: { models?: Model[] }) {
  const [id, setId] = useState(models[1].id)
  const [millions, setMillions] = useState(20)
  const m = models.find((x) => x.id === id)!
  const cost = millions * (m.input * 0.75 + m.output * 0.25)
  return (
    <Panel title={<Swap id={m.name}>{m.name} model</Swap>}>
      <SegmentedControl label="Model" value={id} onValueChange={setId} options={models.map((x) => ({ value: x.id, label: x.name }))} />
      <div className={kit.grid} style={{ ['--grid-min' as string]: '6rem' }}>
        {[['Context', compact(m.context)], ['Input / M', money(m.input, 'USD', 2)], ['Output / M', money(m.output, 'USD', 2)]].map(([k, v]) => <div key={k} className={kit.tile}><span className={kit.muted}>{k}</span><span className={kit.heading}><Swap id={v}>{v}</Swap></span></div>)}
      </div>
      <Slider label="Tokens per month (millions)" min={1} max={200} value={millions} onValueChange={setMillions} />
      <Row between><span>Estimated monthly cost</span><span className={kit.title} role="status"><AnimatedCounter value={Math.round(cost)} prefix="$" /></span></Row>
    </Panel>
  )
}
