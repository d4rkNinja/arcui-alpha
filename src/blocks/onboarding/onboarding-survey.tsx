'use client'
import { useEffect, useState } from 'react'
import { useInterval } from '../../hooks/use-timers'
import { kit, Mark, Panel, Row, Spinner, Step } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'

const questions = [{ q: 'What will you build?', options: ['Product app', 'Marketing site', 'Internal tool', 'Something else'] }, { q: 'Your role?', options: ['Designer', 'Engineer', 'Founder', 'Other'] }]

/** Large option cards picked with number keys, then a setup checklist and summary. */
export function OnboardingSurvey() {
  const [picked, setPicked] = useState<string[]>([])
  const [ticks, setTicks] = useState(0)
  const at = picked.length
  const asking = at < questions.length
  useEffect(() => {
    if (!asking) return
    const key = (e: KeyboardEvent) => { if ((e.target as HTMLElement).closest?.('input, textarea')) return; const option = questions[at].options[Number(e.key) - 1]; if (option) setPicked((p) => [...p, option]) }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [at, asking])
  useInterval(() => setTicks(ticks + 1), !asking && ticks < 3 ? 600 : null)
  return (
    <Panel style={{ maxWidth: 'var(--width-dialog)', minHeight: '18rem' }}>
      <Step id={asking ? at : ticks < 3 ? 'setup' : 'done'}>
        {asking ? (
          <>
            <h3 className={kit.title}>{questions[at].q}</h3>
            <div className={kit.grid} style={{ ['--grid-min' as string]: '10rem' }}>{questions[at].options.map((o, i) => <button key={o} type="button" className={kit.choice} onClick={() => setPicked([...picked, o])}><span className={kit.avatarDot}>{i + 1}</span>{o}</button>)}</div>
            <Button size="sm" variant="ghost" disabled={!at} onClick={() => setPicked(picked.slice(0, -1))}>Back</Button>
          </>
        ) : ticks < 3 ? (
          ['Creating workspace', 'Adding templates', 'Setting defaults'].map((s, i) => <Row key={s}>{ticks > i ? <Mark size="var(--icon-md)" /> : <Spinner />}{s}</Row>)
        ) : (
          <><h3 className={kit.title}>You are all set</h3><p>Set up for a {picked[1].toLowerCase()} building a {picked[0].toLowerCase()}.</p><Button variant="secondary" onClick={() => { setPicked([]); setTicks(0) }}>Edit answers</Button></>
        )}
      </Step>
    </Panel>
  )
}
