'use client'
/* The trial behind "Try it now": each tool works on what the visitor gives it. No model is called; the results follow simple rules. */
import { AnimatePresence, motion } from 'motion/react'
import { Undo2 } from 'lucide-react'
import { useState } from 'react'
import { iconSize } from '../../design-system/tokens/tokens'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { Button } from '../../components/actions/button/button'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import { Input } from '../../components/inputs/input/input'
import { Textarea } from '../../components/inputs/textarea/textarea'
import s from './feature-launch.module.css'

/** A rough draft tidied by fixed rules: filler and shorthand out, sentences capitalised. */
export function tidy(draft: string) {
  const plain = draft
    .replace(/^\s*(hey|hi)( all| team| everyone)?[,!]?\s*/i, '')
    .replace(/\btho\b/gi, 'though')
    .replace(/\bthru\b/gi, 'through')
    .replace(/\bpls\b/gi, 'please')
    .replace(/\b(thing|stuff)\b/gi, 'work')
    .replace(/\b(basically|just|kind of|sort of)\s+/gi, '')
    .replace(/\b(monday|tuesday|wednesday|thursday|friday)\b/gi, (d) => d.charAt(0).toUpperCase() + d.slice(1).toLowerCase())
    .replace(/\?\s*$/, '.')
    .replace(/\s+/g, ' ')
    .trim()
  const sentences = plain.replace(/(^|[.!?]\s+)([a-z])/g, (_, gap: string, c: string) => gap + c.toUpperCase())
  return sentences && !/[.!?]$/.test(sentences) ? `${sentences}.` : sentences
}

const points = [
  { id: 'move', who: 'Maya', text: 'Can we move the launch to Tuesday?', line: 'Maya asked to move the launch to Tuesday.' },
  { id: 'notes', who: 'Leo', text: 'Tuesday works. I will update the notes.', line: 'Leo agreed and will update the notes.' },
  { id: 'discount', who: 'Priya', text: 'Are we offering the annual discount?', line: 'The annual discount is still open.' },
]

const facts = [
  { match: /renew|contract|northwind/i, answer: 'It renews on June 30. Priya owns the renewal and the draft quote is in review.', source: 'Renewals tracker' },
  { match: /launch|ship|release/i, answer: 'The launch moved to Tuesday. Leo is updating the notes.', source: 'Launch thread' },
  { match: /discount|price|pricing/i, answer: 'The annual discount has not been decided yet.', source: 'Launch thread' },
]
export const lookUp = (question: string) => facts.find((f) => f.match.test(question)) ?? { answer: 'Nothing in the sample pages answers that. Try asking about the renewal, the launch or the discount.', source: '' }

function RewriteTry() {
  const [draft, setDraft] = useState('hey all, the export thing is mostly done, we still need to check big files tho and maybe ship thursday?')
  const [before, setBefore] = useState<string | null>(null)
  const clean = tidy(draft)
  return (
    <>
      <Textarea label="Your draft" rows={3} autoResize value={draft} onChange={(e) => { setDraft(e.target.value); setBefore(null) }} />
      <div className={s.tryRow}>
        <Button type="button" variant="soft" size="sm" disabled={!draft.trim() || clean === draft} onClick={() => { setBefore(draft); setDraft(clean) }}>Rewrite</Button>
        {before !== null && <Button type="button" variant="ghost" size="sm" onClick={() => { setDraft(before); setBefore(null) }}><Undo2 size={iconSize.sm} aria-hidden="true" />Undo</Button>}
        <span className={s.tryNote} role="status">{before !== null ? 'Rewritten in place.' : draft.trim() && clean === draft ? 'Already tidy.' : ''}</span>
      </div>
    </>
  )
}

function DigestTry() {
  const [kept, setKept] = useState<Record<string, boolean>>({ move: true, notes: true, discount: true })
  const summary = points.filter((p) => kept[p.id]).map((p) => p.line).join(' ')
  return (
    <>
      <fieldset className={s.tryList}>
        <legend>Messages to include</legend>
        {points.map((p) => <Checkbox key={p.id} label={`${p.who}: ${p.text}`} checked={kept[p.id]} onCheckedChange={(v) => setKept((k) => ({ ...k, [p.id]: v === true }))} />)}
      </fieldset>
      <p className={s.tryOut} role="status">{summary || 'Choose a message to summarise.'}</p>
    </>
  )
}

function AskTry() {
  const [question, setQuestion] = useState('When does the Northwind contract renew?')
  const [asked, setAsked] = useState('')
  const found = lookUp(asked)
  return (
    <form className={s.tryForm} onSubmit={(e) => { e.preventDefault(); setAsked(question.trim()) }}>
      <Input label="Your question" value={question} onChange={(e) => setQuestion(e.target.value)} />
      <div className={s.tryRow}><Button type="submit" variant="soft" size="sm" disabled={!question.trim()}>Ask</Button></div>
      <p className={s.tryOut} role="status">{asked && <>{found.answer}{found.source && <span className={s.tryNote}> From {found.source}.</span>}</>}</p>
    </form>
  )
}

const trials: Record<string, () => React.JSX.Element> = { rewrite: RewriteTry, digest: DigestTry, ask: AskTry }
/** Steps with no trial of their own keep the preview. */
export const hasTrial = (id: string) => id in trials

export function FeatureTry({ id }: { id: string }) {
  const reduced = useReducedMotion()
  const Trial = trials[id]
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.div key={id} className={s.tryBody} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.enter}>
        {Trial && <Trial />}
        <p className={s.tryNote}>Sample trial. No model is called.</p>
      </motion.div>
    </AnimatePresence>
  )
}
