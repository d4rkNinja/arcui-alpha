'use client'
import { useState, type KeyboardEvent } from 'react'
import { useStream } from '../../hooks/use-timers'
import { Collapse, kit, Panel, Row } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'

/** Select text and press Ctrl or Cmd+K to rewrite it; Tab accepts the ghost suggestion. Sample rewrites. */
export function InlineAiEdit() {
  const [text, setText] = useState('The meeting was had by the team and decisions were made.')
  const [range, setRange] = useState<[number, number] | null>(null)
  const ghost = text.endsWith('Next step:') ? ' publish the notes by Friday.' : ''
  const selected = range ? text.slice(...range) : ''
  const rewrite = selected.replace(/was had by the team/, '').replace(/The meeting\s+and decisions were made/, 'The team met and decided') === selected ? `${selected.charAt(0).toUpperCase()}${selected.slice(1).replace(/\s+/g, ' ')} (tightened)` : 'The team met and made decisions.'
  const stream = useStream(rewrite, !!range)
  const open = (el: HTMLTextAreaElement) => el.selectionEnd > el.selectionStart ? setRange([el.selectionStart, el.selectionEnd]) : setRange([0, el.value.length])
  const key = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); open(e.currentTarget) }
    if (e.key === 'Tab' && ghost) { e.preventDefault(); setText(text + ghost) }
    if (e.key === 'Escape') setRange(null)
  }
  return (
    <Panel title="Document" actions={<Button size="sm" variant="secondary" onClick={() => setRange([0, text.length])}>Rewrite all</Button>}>
      <textarea className={kit.input} aria-label="Document text. Control K rewrites the selection." value={text} onChange={(e) => { setText(e.target.value); setRange(null) }} onKeyDown={key} />
      {ghost && <p className={kit.muted}>Suggestion: <em>{ghost.trim()}</em> Press Tab to accept.</p>}
      {!ghost && <Button size="sm" variant="ghost" onClick={() => setText(`${text} Next step:`)}>Add a next step</Button>}
      <Collapse open={!!range}>
        <div className={kit.tile}><del className={kit.danger}>{selected}</del><ins className={kit.success} style={{ textDecoration: 'none' }} aria-live="polite">{stream.text}</ins>
          <Row><Button size="sm" disabled={!stream.done} onClick={() => { if (range) setText(text.slice(0, range[0]) + rewrite + text.slice(range[1])); setRange(null) }}>Accept</Button><Button size="sm" variant="ghost" onClick={() => setRange(null)}>Discard</Button></Row>
        </div>
      </Collapse>
    </Panel>
  )
}
