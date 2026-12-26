'use client'
import { useState } from 'react'
import { useStream } from '../../hooks/use-timers'
import { kit, Mark, Panel, Row, Step } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { Switch } from '../../components/inputs/switch/switch'

const tour = [{ name: 'Rewrite', demo: 'Make this paragraph shorter and clearer.' }, { name: 'Summaries', demo: 'Three decisions, two owners, one deadline.' }, { name: 'Ask', demo: 'The launch date is Thursday.' }]

/** An in product announcement with a looping mini demo, a tour and an admin gated enable switch. */
export function FeatureLaunch({ isAdmin = true }: { isAdmin?: boolean }) {
  const [at, setAt] = useState(0)
  const [enabled, setEnabled] = useState(false)
  const [tried, setTried] = useState(false)
  const demo = useStream(tour[at].demo)
  return (
    <Panel title="New: writing assistant" style={{ maxWidth: 'var(--width-panel)' }}>
      <div className={kit.tile} style={{ minHeight: '5rem' }} aria-hidden="true">{demo.text}</div>
      <Row role="group" aria-label="Tour">{tour.map((t, i) => <button key={t.name} type="button" className={kit.choice} aria-pressed={at === i} onClick={() => { setAt(i); demo.restart() }}>{t.name}</button>)}</Row>
      <Step id={at}><p>{tour[at].demo}</p></Step>
      <Switch label={isAdmin ? 'Enable for my workspace' : 'Ask an admin to enable this'} disabled={!isAdmin} checked={enabled} onCheckedChange={setEnabled} />
      <Row><Button disabled={!enabled} onClick={() => setTried(true)}>Try it now</Button><Button variant="ghost" onClick={() => setAt((at + 1) % tour.length)}>Learn more</Button></Row>
      {tried && <Row><Mark /><span role="status">Assistant opened (demo)</span></Row>}
    </Panel>
  )
}
