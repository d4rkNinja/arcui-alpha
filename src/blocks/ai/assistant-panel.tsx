'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { kit, Panel, Row, Swap } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'

const original = ['We are launching the new editor next week.', 'It is very much faster than before and people will like it a lot.', 'Please try it and tell us things.']
const edits: Record<number, string> = { 1: 'It opens files twice as fast.', 2: 'Try it and send us feedback.' }

/** A docked assistant that proposes word-level edits to the page, applied or undone one at a time. */
export function AssistantPanel() {
  const [doc, setDoc] = useState(original)
  const [selected, setSelected] = useState(1)
  const [flash, setFlash] = useState(-1)
  const proposal = edits[selected]
  const applied = doc[selected] === proposal
  return (
    <div className={kit.split} style={{ ['--split-a' as string]: '2fr' }}>
      <Panel title="Announcement">
        {doc.map((p, i) => <motion.button key={i} type="button" className={kit.choice} aria-pressed={selected === i} onClick={() => setSelected(i)} animate={{ backgroundColor: flash === i ? 'var(--accent-subtle)' : 'var(--surface)' }} transition={transitions.enter} onAnimationComplete={() => flash === i && setFlash(-1)}><Swap id={p}>{p}</Swap></motion.button>)}
      </Panel>
      <Panel title="Assistant">
        <p className={kit.muted}>Selected paragraph {selected + 1}</p>
        {proposal ? (
          <>
            <p><del className={kit.danger}>{original[selected]}</del></p>
            <p><ins className={kit.success} style={{ textDecoration: 'none' }}>{proposal}</ins></p>
            <Row><Button disabled={applied} onClick={() => { setDoc(doc.map((p, i) => (i === selected ? proposal : p))); setFlash(selected) }}>Apply</Button><Button variant="ghost" disabled={!applied} onClick={() => setDoc(doc.map((p, i) => (i === selected ? original[i] : p)))}>Undo</Button></Row>
          </>
        ) : <p>This paragraph already reads well.</p>}
      </Panel>
    </div>
  )
}
