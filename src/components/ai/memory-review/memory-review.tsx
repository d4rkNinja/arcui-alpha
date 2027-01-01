'use client'
import { useState } from 'react'
import { Button } from '../../actions/button/button'
import { Switch } from '../../inputs/switch/switch'
import { Panel, kit, Swap } from '../../kit/kit'
import s from './memory-review.module.css'

const sample = ['Use TypeScript for code examples', 'Start summaries with decisions', 'Use metric units']

export interface MemoryReviewProps {
  /** Unique preferences available for this conversation. */
  memories?: string[]
  /** Called with the included preferences whenever the selection changes. */
  onSelection?: (included: string[]) => void
}

/** Choose which remembered preferences to include in the next reply. */
export function MemoryReview({ memories = sample, onSelection }: MemoryReviewProps = {}) {
  const [excluded, setExcluded] = useState<string[]>([])
  const entries = [...new Set(memories)]
  const update = (next: string[]) => {
    setExcluded(next)
    onSelection?.(entries.filter(text => !next.includes(text)))
  }
  const count = entries.filter(text => !excluded.includes(text)).length
  // A rough four characters per token, enough to compare one choice with another.
  const cost = (text: string) => Math.ceil(text.length / 4)
  const tokens = entries.filter(text => !excluded.includes(text)).reduce((n, text) => n + cost(text), 0)
  return (
    <Panel title="Conversation memory" description={memories === sample ? 'Sample preferences for the next reply' : 'Include in the next reply'}>
      {entries.length ? <>
        <ul className={s.list}>
          {entries.map(text => (
            <li key={text} className={s.row} data-off={excluded.includes(text) || undefined}>
              <Switch label={text} labelPosition="start" checked={!excluded.includes(text)}
                onCheckedChange={checked => update(checked ? excluded.filter(entry => entry !== text) : [...excluded, text])} />
              <span className={s.cost}>{cost(text)} tokens</span>
            </li>
          ))}
        </ul>
        <span className={s.share} aria-hidden="true"><span style={{ transform: `scaleX(${tokens / Math.max(1, entries.reduce((n, text) => n + cost(text), 0))})` }} /></span>
        <div className={s.foot}>
          <span role="status" className={kit.muted}><Swap id={count}>{count}</Swap> of {entries.length} included, about <Swap id={tokens}>{tokens}</Swap> tokens</span>
          <Button size="sm" variant="secondary" onClick={() => update(count ? entries : [])}>{count ? 'Exclude all' : 'Include all'}</Button>
        </div>
      </> : <p className={kit.muted}>No preferences available.</p>}
    </Panel>
  )
}
