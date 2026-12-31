'use client'
import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import Button, { type ButtonStatus } from '../../actions/button/button'
import { Avatar } from '../../data-display/avatar/avatar'
import { collapse } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { Textarea } from '../textarea/textarea'
import { Rating } from './rating'
import styles from './rating-demo.module.css'

/** Support feedback: a required rating, a follow-up that opens once rated, and a read-only result after sending. */
export function RatingDemo() {
  const [value, setValue] = useState(0)
  const [comment, setComment] = useState('')
  const [error, setError] = useState('')
  const [status, setStatus] = useState<ButtonStatus>('idle')
  const [sent, setSent] = useState(false)
  const later = useTimeout()
  const reduced = useReducedMotion()
  const fold = reduced ? { ...collapse, transition: { duration: 0 } } : collapse

  const send = () => {
    if (!value) return setError('Choose a rating before sending')
    setStatus('loading')
    later(() => {
      setStatus('idle')
      setSent(true)
    }, 800)
  }
  const reset = () => {
    setSent(false)
    setValue(0)
    setComment('')
  }

  return (
    <div className={styles.scene}>
      <div className={styles.panel}>
        <div className={styles.person}>
          <Avatar name="Priya Nair" />
          <p><strong>Priya Nair</strong> closed ticket 2481, Export fails on large reports</p>
        </div>
        <Rating size="lg" label="How was the support?" value={value} readOnly={sent} error={error || undefined} onChange={(next) => { setValue(next); setError('') }} valueLabels={['Poor', 'Fair', 'Good', 'Great', 'Excellent']} emptyLabel="Not rated" />
        <AnimatePresence initial={false}>
          {value > 0 && !sent && (
            <motion.div key="follow" className={styles.clip} {...fold}>
              <div className={styles.follow}>
                <Textarea label={value > 3 ? 'What worked well?' : 'What should we fix?'} rows={2} autoResize value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Optional" />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <div className={styles.actions}>
          <p className={styles.note} role="status">{sent ? 'Feedback sent. Thank you.' : ''}</p>
          {sent ? <Button variant="ghost" onClick={reset}>Start over</Button> : <Button status={status} onClick={send}>Send feedback</Button>}
        </div>
        <Rating size="sm" label="Team average this month" value={4.5} readOnly allowHalf />
      </div>
      <p className={styles.note}>Sample ticket. Feedback is not stored.</p>
    </div>
  )
}
