'use client'
import { motion } from 'motion/react'
import { X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Button } from '../../components/actions/button/button'
import { Input } from '../../components/inputs/input/input'
import { Textarea } from '../../components/inputs/textarea/textarea'
import { fade, pop, transitions } from '../../design-system/motion/presets'
import { duration, iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import type { MailDraft } from './mail-sidebar-data'
import s from './mail-sidebar.module.css'

/** The floating composer. It grows out of the Compose button, which shares its layoutId. */
export function MailComposer({ draft, layoutId, onSend, onClose }: { draft: MailDraft; layoutId: string; onSend: (draft: MailDraft) => void; onClose: () => void }) {
  const uid = useId()
  const reduced = useReducedMotion()
  const [value, setValue] = useState(draft)
  const [sending, setSending] = useState<'idle' | 'loading' | 'success'>('idle')
  const [tried, setTried] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const first = useRef<HTMLDivElement>(null)

  useEffect(() => () => window.clearTimeout(timer.current), [])
  // A reply already knows its recipient, so it starts in the message.
  useEffect(() => { first.current?.querySelector<HTMLElement>(draft.to ? 'textarea' : 'input')?.focus({ preventScroll: true }) }, [draft.to])

  const set = (key: keyof MailDraft) => (event: { target: { value: string } }) => setValue((v) => ({ ...v, [key]: event.target.value }))
  const submit = (event: FormEvent) => {
    event.preventDefault()
    setTried(true)
    if (!value.to.trim() || !value.subject.trim() || sending !== 'idle') return
    setSending('loading')
    // Sending is simulated; the two beats let the button report progress and then success.
    timer.current = window.setTimeout(() => {
      setSending('success')
      timer.current = window.setTimeout(() => onSend(value), duration.considered * 2000)
    }, duration.considered * 2000)
  }

  return (
    <motion.div
      className={s.composer}
      // reuse-ok: a non-modal composer that grows out of its button; Dialog and Drawer are modal
      role="dialog"
      aria-labelledby={`${uid}-title`}
      // reuse-ok: an element flying between two places through a shared layout, not a selection marker
      layoutId={reduced ? undefined : layoutId}
      {...(reduced ? fade : {})}
      exit={reduced ? fade.exit : { ...pop.exit, transition: transitions.exit }}
      transition={transitions.layout}
      onKeyDown={(e) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); e.stopPropagation(); onClose() } }}
    >
      <motion.form layout={reduced ? false : 'position'} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={transitions.enter} onSubmit={submit} noValidate>
        <div className={s.composerHead}>
          <h4 id={`${uid}-title`}>New message</h4>
          <Button iconOnly size="sm" variant="ghost" type="button" aria-label="Close composer" onClick={onClose}><X size={iconSize.md} aria-hidden="true" /></Button>
        </div>
        <div ref={first} className={s.composerFields}>
          <Input label="To" value={value.to} onChange={set('to')} error={tried && !value.to.trim() ? 'Add a recipient.' : undefined} />
          <Input label="Subject" value={value.subject} onChange={set('subject')} error={tried && !value.subject.trim() ? 'Add a subject.' : undefined} />
          <Textarea label="Message" value={value.body} onChange={set('body')} />
        </div>
        <div className={s.composerFoot}>
          <span>Sample only, nothing is sent.</span>
          <Button size="sm" type="submit" status={sending} successLabel="Sent">Send</Button>
        </div>
      </motion.form>
    </motion.div>
  )
}
