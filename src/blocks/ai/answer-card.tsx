'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useInterval } from '../../hooks/use-timers'
import { kit, Panel, Row, Step } from '../../components/kit/kit'
import { Skeleton } from '../../components/feedback/skeleton/skeleton'
import { Button } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'

const versions = [['Motion should explain change.', 'Keep interface transitions short.', 'Offer a reduced motion path.'], ['Animate only what changed.', 'Under 300 ms feels immediate.', 'Never rely on movement alone.']]
const sources = ['Motion handbook', 'Accessibility notes', 'Design review']

/** One AI answer set like an article: thinking, sources, cited sentences, versions and follow up. */
export function AnswerCard() {
  const [version, setVersion] = useState(0)
  const [shown, setShown] = useState(0)
  const [cite, setCite] = useState(-1)
  const [follow, setFollow] = useState('')
  const [asked, setAsked] = useState('')
  const lines = versions[version]
  useInterval(() => setShown(shown + 1), shown <= lines.length ? 500 : null)
  return (
    <Panel title="How should motion work in our app?">
      <Row wrap>{sources.map((s, i) => <button key={s} type="button" className={kit.choice} style={{ width: 'auto' }} aria-pressed={cite === i} onClick={() => setCite(cite === i ? -1 : i)}><span className={kit.avatarDot}>{i + 1}</span>{s}</button>)}</Row>
      <Step id={`${version}-${shown === 0}`}>
        {shown === 0 ? <Skeleton loading lines={3} label="Thinking" /> : lines.slice(0, shown).map((l, i) => <motion.p key={l} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0, backgroundColor: cite === i ? 'var(--accent-subtle)' : 'rgba(0,0,0,0)' }} transition={transitions.enter}>{l} <button type="button" className={`${kit.bare} ${kit.accent}`} aria-label={`Source ${i + 1}: ${sources[i]}`} onClick={() => setCite(i)}>[{i + 1}]</button></motion.p>)}
      </Step>
      <Row wrap><CopyButton value={lines.join(' ')} /><Button size="sm" variant="secondary" onClick={() => { setVersion((version + 1) % versions.length); setShown(0) }}>Regenerate</Button><span className={kit.muted}>Version {version + 1} of {versions.length}</span></Row>
      <form onSubmit={(e) => { e.preventDefault(); if (follow.trim()) { setAsked(follow.trim()); setFollow('') } }}><Row><input className={`${kit.input} ${kit.grow}`} aria-label="Ask a related question" placeholder="Ask a related question" value={follow} onChange={(e) => setFollow(e.target.value)} /><Button type="submit">Ask</Button></Row></form>
      {asked && <p className={kit.tile} role="status">On “{asked}”: use the shared presets so behaviour stays consistent.</p>}
    </Panel>
  )
}
