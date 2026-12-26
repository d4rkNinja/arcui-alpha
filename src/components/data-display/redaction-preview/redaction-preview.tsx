'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { kit, Panel, Pill, Row } from '../../kit/kit'
import { Switch } from '../../inputs/switch/switch'
import { Textarea } from '../../inputs/textarea/textarea'

const patterns: [string, RegExp][] = [['EMAIL', /[\w.+-]+@[\w-]+\.[\w.]+/g], ['CARD', /\b(?:\d[ -]?){13,16}\b/g], ['PHONE', /\+?\d[\d ()-]{7,}\d/g]]

export function redact(text: string) {
  let out = text
  const found: { token: string; value: string; kind: string }[] = []
  for (const [kind, re] of patterns) out = out.replace(re, (value) => { const token = `[${kind}_${found.filter((f) => f.kind === kind).length + 1}]`; found.push({ token, value: value.trim(), kind }); return token })
  return { text: out, found }
}

/** Preview which personal data is masked before text leaves the browser. Pattern based, not a compliance guarantee. */
export function RedactionPreview({ initial = 'Email ana@example.com or call +1 415 555 0134 about card 4111 1111 1111 1111.' }: { initial?: string }) {
  const [text, setText] = useState(initial)
  const [on, setOn] = useState(true)
  const result = redact(text)
  const parts = (on ? result.text : text).split(/(\[[A-Z]+_\d+\])/)
  return (
    <Panel title="Redaction preview">
      <Textarea label="Original prompt" value={text} onChange={(e) => setText(e.target.value)} />
      <Switch label="Redact before sending" checked={on} onCheckedChange={setOn} />
      <p className={kit.tile} aria-label="What will be sent" role="status">
        <span>{parts.map((p, i) => (/^\[[A-Z]+_\d+\]$/.test(p) ? <motion.span key={p + i} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={transitions.press} style={{ display: 'inline-block' }}><Pill tone="accent">{p}</Pill></motion.span> : p))}</span>
      </p>
      <Row wrap>{result.found.map((f) => <Pill key={f.token} tone="warning">{f.kind.toLowerCase()} found</Pill>)}{!result.found.length && <span className={kit.muted}>No personal data detected.</span>}</Row>
    </Panel>
  )
}
