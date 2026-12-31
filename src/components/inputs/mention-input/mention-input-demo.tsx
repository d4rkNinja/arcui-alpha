'use client'
import { useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUp, AtSign, Hash } from 'lucide-react'
import Button, { type ButtonStatus } from '../../actions/button/button'
import { Avatar } from '../../data-display/avatar/avatar'
import { enter } from '../../../design-system/motion/presets'
import { iconSize } from '../../../design-system/tokens/tokens'
import { useTimeout } from '../../../hooks/use-timers'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import SegmentedControl from '../segmented-control/segmented-control'
import { MentionInput, type MentionInputHandle, type MentionValue } from './mention-input'
import styles from './mention-input-demo.module.css'

const people = [
  { id: 'priya', name: 'Priya Nair', role: 'Support lead', avatar: v2Avatar('Priya Nair') },
  { id: 'tom', name: 'Tom Becker', role: 'Backend', avatar: v2Avatar('Tom Becker') },
  { id: 'lena', name: 'Lena Ortiz', role: 'Product', avatar: v2Avatar('Lena Ortiz') },
  { id: 'sam', name: 'Sam Whitfield', role: 'Design', avatar: v2Avatar('Sam Whitfield') },
  { id: 'noor', name: 'Noor Haddad', role: 'Quality', avatar: v2Avatar('Noor Haddad') },
]
const channels = [
  { id: 'releases', name: 'releases', description: 'What ships and when', members: 24 },
  { id: 'billing', name: 'billing-bugs', description: 'Payment and invoice issues', members: 9 },
  { id: 'support', name: 'support-escalations', description: 'Tickets that need an engineer', members: 17 },
]

type Comment = { id: string; name: string; time: string; value: MentionValue }
const empty: MentionValue = { text: '', mentions: [] }
const seed: Comment[] = [
  { id: 'seed-1', name: 'Priya Nair', time: '2 hours ago', value: { text: 'Refunds over $500 fail on retry. @Tom Becker can you check the webhook log?', mentions: [{ kind: 'person', id: 'tom', label: 'Tom Becker', start: 33, end: 44 }] } },
  { id: 'seed-2', name: 'Tom Becker', time: '1 hour ago', value: { text: 'Found it, the retry reuses the old request key.', mentions: [] } },
]
const states = ['Open', 'Send fails', 'Closed']

/** A posted reply, with its mentions picked out in the accent colour. */
function Body({ value }: { value: MentionValue }) {
  const chunks: ReactNode[] = []
  let at = 0
  for (const mention of value.mentions) {
    chunks.push(value.text.slice(at, mention.start), <span key={mention.start} className={styles.mention}>{value.text.slice(mention.start, mention.end)}</span>)
    at = mention.end
  }
  chunks.push(value.text.slice(at))
  return <p className={styles.text}>{chunks}</p>
}

/** Replying on a ticket: mention people and channels, send, recover from a failed send, or find the thread closed. */
export function MentionInputDemo() {
  const composer = useRef<MentionInputHandle>(null)
  const [value, setValue] = useState(empty)
  const [posts, setPosts] = useState(seed)
  const [state, setState] = useState('Open')
  const [status, setStatus] = useState<ButtonStatus>('idle')
  const [failed, setFailed] = useState(false)
  const later = useTimeout()
  const closed = state === 'Closed'
  const notified = new Set(value.mentions.filter((mention) => mention.kind === 'person').map((mention) => mention.id)).size

  const send = () => {
    if (!value.text.trim() || status === 'loading') return
    setStatus('loading')
    setFailed(false)
    later(() => {
      setStatus('idle')
      if (state === 'Send fails') return setFailed(true)
      setPosts((current) => [...current, { id: `post-${current.length + 1}`, name: 'Lena Ortiz', time: 'Just now', value }].slice(-3))
      setValue(empty)
    }, 700)
  }

  return (
    <div className={styles.scene}>
      <div className={styles.ticket}>
        <div className={styles.head}>
          <h2 className={styles.title}>Refund retries fail</h2>
          <p className={styles.note}>Ticket SUP-214, opened by Priya Nair</p>
        </div>
        <ul className={styles.thread} aria-label="Replies">
          <AnimatePresence initial={false} mode="popLayout">
            {posts.map((post) => (
              <motion.li key={post.id} layout="position" {...enter} className={styles.comment}>
                <Avatar name={post.name} src={v2Avatar(post.name)} size="md" />
                <div className={styles.body}>
                  <span className={styles.meta}><strong>{post.name}</strong><span>{post.time}</span></span>
                  <Body value={post.value} />
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        <MentionInput
          ref={composer} aria-label="Write a reply" placeholder={closed ? 'This ticket is closed' : 'Reply. Type @ or # to mention'} minRows={2} value={value}
          onChange={(next) => { setValue(next); setFailed(false) }} onSubmit={send} submitOnEnter people={people} channels={channels} disabled={closed}
          error={failed ? 'The reply was not sent. Your text is still here, so try again.' : undefined}
          footer={<>
            <Button size="sm" variant="ghost" iconOnly aria-label="Mention a person" disabled={closed} onClick={() => composer.current?.openSuggestions('person')}><AtSign size={iconSize.md} aria-hidden="true" /></Button>
            <Button size="sm" variant="ghost" iconOnly aria-label="Mention a channel" disabled={closed} onClick={() => composer.current?.openSuggestions('channel')}><Hash size={iconSize.md} aria-hidden="true" /></Button>
            <span className={styles.note} role="status">{notified ? `Notifies ${notified} ${notified === 1 ? 'person' : 'people'}` : ''}</span>
            <Button className={styles.reply} size="sm" status={status} disabled={closed || !value.text.trim()} onClick={send}><span className={styles.replyLabel}>Reply <ArrowUp size={iconSize.sm} aria-hidden="true" /></span></Button>
          </>}
        />
      </div>
      <SegmentedControl label="Ticket state" value={state} onValueChange={(next) => { setState(next); setFailed(false) }} options={states.map((value) => ({ value, label: value }))} />
      <p className={styles.note}>Sample ticket. Replies stay on this page and nobody is notified.</p>
    </div>
  )
}
