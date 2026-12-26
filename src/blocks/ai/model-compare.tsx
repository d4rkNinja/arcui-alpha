'use client'
import { useState, type FormEvent } from 'react'
import { useStream } from '../../hooks/use-timers'
import { kit, Grid, Panel, Pill, Row } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'

const answers = ['Use the shared tokens first, then compose existing components before writing new ones.', 'Begin with a clear layout grid. Add components from the registry and test at small widths.']

/** A blind side by side: same prompt, two streams, vote, then reveal. Sample answers. */
export function ModelCompare() {
  const [prompt, setPrompt] = useState('How should I start a new screen?')
  const [round, setRound] = useState(0)
  const [vote, setVote] = useState(-1)
  const left = useStream(round ? answers[(round + 1) % 2] : '', !!round, 2)
  const right = useStream(round ? answers[round % 2] : '', !!round, 2)
  const names = round % 2 ? ['Model Alpha', 'Model Beta'] : ['Model Beta', 'Model Alpha']
  return (
    <Panel title="Blind comparison">
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); if (prompt.trim()) { setRound(round + 1); setVote(-1) } }}><Row><input className={`${kit.input} ${kit.grow}`} aria-label="Prompt" value={prompt} onChange={(e) => setPrompt(e.target.value)} /><Button type="submit">Send to both</Button></Row></form>
      {round > 0 && (
        <Grid min="14rem">
          {[left, right].map((s, i) => (
            <div key={i} className={kit.tile}>
              <Row between><span className={kit.heading}>{vote >= 0 ? names[i] : `Answer ${i + 1}`}</span>{vote === i && <Pill tone="success">Your pick</Pill>}</Row>
              <p aria-live="polite">{s.text}</p>
              <Button size="sm" variant="secondary" disabled={!s.done || vote >= 0} onClick={() => setVote(i)}>Better answer</Button>
            </div>
          ))}
        </Grid>
      )}
    </Panel>
  )
}
