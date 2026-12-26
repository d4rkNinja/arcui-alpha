'use client'
import { useState } from 'react'
import { Collapse, kit, Pill, Row, Stack, Swap } from '../../components/kit/kit'
import { Popover, PopoverContent, PopoverTrigger } from '../../components/overlays/popover/popover'
import { Button } from '../../components/actions/button/button'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'

const featured = [{ name: 'Balanced', note: 'Good default' }, { name: 'Fast', note: 'Short tasks' }, { name: 'Deep', note: 'Hard problems' }]
const more: Record<string, string[]> = { 'Provider A': ['A mini', 'A large'], 'Provider B': ['B flash', 'B pro'] }

/** A quiet pill that opens featured models, reasoning effort and everything else by provider. */
export function ModelPicker({ onChange }: { onChange?: (model: string, effort: string) => void }) {
  const [model, setModel] = useState('Balanced')
  const [effort, setEffort] = useState('medium')
  const [open, setOpen] = useState(false)
  const [all, setAll] = useState(false)
  const pick = (m: string) => { setModel(m); setOpen(false); onChange?.(m, effort) }
  return (
    <Row>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild><Button variant="secondary"><Swap id={model}>{model}</Swap></Button></PopoverTrigger>
        <PopoverContent aria-label="Choose a model">
          <Stack>
            {featured.map((f) => <button key={f.name} type="button" className={kit.choice} aria-pressed={f.name === model} onClick={() => pick(f.name)}><span className={kit.grow}>{f.name}</span><span className={kit.muted}>{f.note}</span></button>)}
            <SegmentedControl label="Reasoning effort" value={effort} onValueChange={(v) => { setEffort(v); onChange?.(model, v) }} options={['low', 'medium', 'high'].map((v) => ({ value: v, label: v }))} />
            <Button size="sm" variant="ghost" aria-expanded={all} onClick={() => setAll(!all)}>All models</Button>
            <Collapse open={all}>{Object.entries(more).map(([p, ms]) => <div key={p}><span className={kit.muted}>{p}</span><Row wrap>{ms.map((m) => <Button key={m} size="sm" variant="secondary" aria-pressed={m === model} onClick={() => pick(m)}>{m}</Button>)}</Row></div>)}</Collapse>
          </Stack>
        </PopoverContent>
      </Popover>
      <Pill>{effort} effort</Pill>
    </Row>
  )
}
