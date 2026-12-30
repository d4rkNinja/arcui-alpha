'use client'

import { useId, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, Check, X } from 'lucide-react'
import { motion } from 'motion/react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { Button } from '../../actions/button/button'
import { Input } from '../../inputs/input/input'
import { Select } from '../../inputs/select/select'
import { Textarea } from '../../inputs/textarea/textarea'
import s from './expandable-screen.module.css'

export interface ExpandableScreenProps {
  /** Heading that remains visible while the panel opens. */
  title?: string
  /** Short explanation above the action. */
  description?: string
  /** Label on the collapsed trigger. */
  action?: string
  /** Supply your own panel instead of the example waitlist. */
  children?: ReactNode
  /** Open the panel on first render. */
  defaultExpanded?: boolean
  /** Runs when the panel is opened or closed. */
  onExpandedChange?: (expanded: boolean) => void
}

function Waitlist() {
  const [size, setSize] = useState('')
  const [saved, setSaved] = useState(false)
  const nameInput = useRef<HTMLInputElement>(null)
  const confirmation = useRef<HTMLHeadingElement>(null)
  return <form className={s.form} onSubmit={event => {
    event.preventDefault()
    setSaved(true)
    requestAnimationFrame(() => confirmation.current?.focus({ preventScroll: true }))
  }}>
    <div className={s.fields} hidden={saved}>
      <div className={s.pair}>
        <Input ref={nameInput} label="Full name" name="name" autoComplete="name" required maxLength={100} />
        <Input label="Email" name="email" type="email" autoComplete="email" required maxLength={160} />
      </div>
      <div className={s.pair}>
        <Input label="Use case (optional)" name="use" placeholder="Project planning" />
        <Select side="top" label="Team size (optional)" name="teamSize" value={size} onValueChange={setSize} placeholder="Choose a size"
          options={['Just me', '2 to 5', '6 to 20', '21 to 50', 'More than 50'].map(label => ({ value: label, label }))} />
      </div>
      <Textarea label="What would you like to try? (optional)" name="message" rows={2} autoResize maxLength={240} />
      <div className={s.foot}>
        <small>Demo only. Nothing is sent or stored.</small>
        <Button type="submit">Join waitlist<ArrowRight aria-hidden="true" /></Button>
      </div>
    </div>
    {saved && <div className={s.result} role="status">
      <Check aria-hidden="true" />
      <h3 tabIndex={-1} ref={confirmation}>Your details are ready</h3>
      <p>This demo checked the form locally. You haven’t joined a live waitlist.</p>
      <Button type="button" variant="secondary" onClick={() => {
        setSaved(false)
        requestAnimationFrame(() => nameInput.current?.focus())
      }}>Edit details</Button>
    </div>}
  </form>
}

/** Expand a call to action into an inline workspace that grows with its contents. */
export function ExpandableScreen({
  title = 'Join the waitlist',
  description = 'Request an early invitation for your team and tell us what you’d like to try.',
  action = 'Get early access', children, defaultExpanded = false, onExpandedChange,
}: ExpandableScreenProps = {}) {
  const [open, setOpen] = useState(defaultExpanded)
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  const reduced = useReducedMotion()
  const change = (next: boolean) => {
    setOpen(next)
    onExpandedChange?.(next)
    requestAnimationFrame(() => {
      const control = (next ? close : trigger).current
      control?.focus({ preventScroll: true })
      if (next && window.self !== window.top) {
        // Keep the new form visible when the launch button was near the bottom of an embedded preview.
        control?.closest('section')?.scrollIntoView({ block: 'start', behavior: 'instant' })
      }
    })
  }
  return <section className={s.root} aria-labelledby={id + '-title'} data-open={open}
    onKeyDown={event => {
      if (open && !event.defaultPrevented && event.key === 'Escape') {
        event.stopPropagation()
        change(false)
      }
    }}>
    <h2 id={id + '-title'}>{title}</h2>
    <p>{description}</p>
    <div className={s.stage}>
      <div className={s.anchor} inert={open}>
        {!open && <motion.span className={s.shape} layoutId={reduced ? undefined : id} transition={transitions.morph} />}
        <Button ref={trigger} type="button" className={s.launch} aria-expanded={open} aria-controls={id}
          onClick={() => change(true)}>{action}<ArrowRight aria-hidden="true" /></Button>
      </div>
      <motion.div id={id} className={s.panel} inert={!open} initial={false}
        animate={{ height: open ? 'auto' : 0 }} transition={reduced ? { duration: 0 } : transitions.collapse}>
        <div className={s.inner}>
          {open && <motion.span className={s.shape} layoutId={reduced ? undefined : id} transition={transitions.morph} />}
          <div className={s.content}>
            <div className={s.header}>
              <h3>{children ? title : 'Reserve your spot'}</h3>
              <Button type="button" variant="ghost" iconOnly ref={close} aria-label="Close panel" onClick={() => change(false)}><X aria-hidden="true" /></Button>
            </div>
            {children ?? <Waitlist />}
          </div>
        </div>
      </motion.div>
    </div>
  </section>
}
