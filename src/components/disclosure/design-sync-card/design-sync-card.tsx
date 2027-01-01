'use client'

import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { collapse, pop } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { ExpandableCard } from '../expandable-card/expandable-card'
import s from '../expandable-card/details.module.css'
import { CalendarPlus, Clock, MapPin, MessageSquare, Video, VideoOff } from 'lucide-react'
import { Avatar } from '../../data-display/avatar/avatar'
import { Button } from '../../actions/button/button'
import { Input } from '../../inputs/input/input'

export interface DesignSyncCardProps {
  /** People invited to the sample meeting. */
  attendees?: string[]
  /** Open your meeting room instead of the local preview. */
  onJoin?: () => void
  /** Open the team's conversation instead of the local chat. */
  onChat?: () => void
}

const event = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//UI System//Meeting sample//EN',
  'BEGIN:VEVENT', 'UID:design-sync-20270104@example.invalid', 'DTSTAMP:20261230T000000Z',
  'DTSTART:20270104T133000', 'DTEND:20270104T143000', 'RRULE:FREQ=WEEKLY',
  'SUMMARY:Design sync', 'LOCATION:Conference room A', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n')

/** Expand a weekly meeting to see participants, save the event or open the conversation. */
export function DesignSyncCard({ attendees = ['Alice', 'Bob', 'Charlie', 'David'], onJoin, onChat }: DesignSyncCardProps = {}) {
  const [view, setView] = useState<'room' | 'chat' | null>(null)
  const [messages, setMessages] = useState<string[]>([])
  const [draft, setDraft] = useState('')
  const reduced = useReducedMotion()
  return (
    <ExpandableCard className={s.card} width={372} expandedWidth={484} title="Design sync" description="Monday, Jan 4, 2027"
      media={<span className={s.media} aria-hidden="true"><Video /></span>}
      meta={<span className={s.meta}><Clock aria-hidden="true" />1:30 to 2:30 PM</span>}>
      <div className={s.details}>
        <div className={s.actions}>
          <span className={s.line}><MapPin aria-hidden="true" />Conference room A</span>
          <a className={s.line} download="design-sync.ics" href={'data:text/calendar;charset=utf-8,' + encodeURIComponent(event)}><CalendarPlus aria-hidden="true" />Save event</a>
        </div>
        <p>Review this week’s prototypes and decide which changes to test next.</p>
        <div className={s.attendees}>
          {attendees.map((name, index) => <Avatar key={index} name={name} size="sm" />)}
          <p>{attendees.join(', ') || 'No attendees yet'}</p>
        </div>
        <div className={s.actions}>
          <Button type="button" onClick={onJoin ?? (() => setView(view === 'room' ? null : 'room'))}><Video aria-hidden="true" />{view === 'room' ? 'Leave preview' : 'Join meeting'}</Button>
          <Button type="button" variant="secondary" onClick={onChat ?? (() => setView(view === 'chat' ? null : 'chat'))}><MessageSquare aria-hidden="true" />{view === 'chat' ? 'Close chat' : 'Open chat'}</Button>
        </div>
        {/* The preview and the chat open in place: the card grows for them and gives the room back when they close. */}
        <AnimatePresence initial={false} mode="popLayout">
          {view === 'room' && (
            <motion.div key="room" className={s.clip} {...(reduced ? {} : collapse)}>
              <p role="status" className={s.preview}><VideoOff aria-hidden="true" />Room preview. Your camera and microphone are off. Nobody is connected.</p>
            </motion.div>
          )}
          {view === 'chat' && (
            <motion.div key="chat" className={s.clip} {...(reduced ? {} : collapse)}>
              <div className={s.chat}>
                <div role="log" aria-label="Local messages" className={s.log}>
                  {messages.length === 0 && <p className={s.note}>No messages yet. Yours stay on this device.</p>}
                  {messages.map((message, index) => <motion.p key={index} className={s.bubble} {...(reduced ? {} : pop)}>{message}</motion.p>)}
                </div>
                <form className={s.composer} onSubmit={e => {
                  e.preventDefault()
                  if (draft.trim()) { setMessages([...messages, draft.trim()]); setDraft('') }
                }}>
                  <Input label="Local message" value={draft} maxLength={280} onChange={e => setDraft(e.target.value)} />
                  <Button type="submit" variant="secondary" disabled={!draft.trim()}>Add message</Button>
                </form>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <p className={s.note}>Weekly sample meeting. Preview and chat stay on this device.</p>
      </div>
    </ExpandableCard>
  )
}
