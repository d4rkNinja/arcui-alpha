'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Headphones, Mail, MessageSquare, Moon, Plane, Send, Users, Check } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button, type ButtonStatus } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { Badge } from '../../components/data-display/badge/badge'
import { Select } from '../../components/inputs/select/select'
import { Textarea } from '../../components/inputs/textarea/textarea'
import { collapse } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { useTimeout } from '../../hooks/use-timers'
import { clock, hoursFor, localMinutes, sharedHours, type DirectoryOffice, type DirectoryPerson, type StatusView } from './team-directory-data'
import css from './team-directory.module.css'

const glyphs = { available: Check, meeting: Users, focus: Headphones, away: Plane, off: Moon, invited: Mail }

/** Status is always a word beside its own glyph, never colour alone. */
export function StatusBadge({ status }: { status: StatusView }) {
  const Glyph = glyphs[status.key]
  return <Badge tone={status.tone} pill icon={<Glyph size={iconSize.xs} aria-hidden="true" />}>{status.label}</Badge>
}

const share = (minutes: number) => `${(minutes / 1440) * 100}%`

function Track({ label, segments, overlap, now }: { label: string; segments: [number, number][]; overlap?: [number, number][]; now: number }) {
  return (
    <div className={css.trackRow}>
      <span>{label}</span>
      <span className={css.track} aria-hidden="true">
        {segments.map(([from, to]) => <span key={from} className={css.span} style={{ insetInlineStart: share(from), width: share(to - from) }} />)}
        {overlap?.map(([from, to]) => <span key={from} className={css.shared} style={{ insetInlineStart: share(from), width: share(to - from) }} />)}
        <span className={css.now} style={{ insetInlineStart: share(now) }} />
      </span>
    </div>
  )
}

/** Both working days drawn on the viewer's clock, with the part they share. */
function SharedHours({ person, office, viewerOffice, self }: { person: DirectoryPerson; office: DirectoryOffice; viewerOffice: DirectoryOffice; self: boolean }) {
  const mine = hoursFor(viewerOffice, viewerOffice)
  const theirs = hoursFor(office, viewerOffice)
  const overlap = sharedHours(mine, theirs)
  const hours = overlap.reduce((sum, [from, to]) => sum + (to - from), 0) / 60
  const now = localMinutes(viewerOffice)
  const first = person.name.split(' ')[0]
  const when = overlap.map(([from, to]) => `${clock(from)} to ${clock(to)}`).join(' and ')
  return (
    <section className={css.hours} aria-label="Working hours">
      <div className={css.hoursHead}>
        <p className={css.big}>{self ? '9 h' : `${hours} h`}</p>
        <p className={css.muted}>{self ? `Your working day, 09:00 to 18:00 in ${office.name}` : hours ? `shared with you, ${when} your time` : 'No shared working hours with you'}</p>
      </div>
      {!self && <Track label={first} segments={theirs} overlap={overlap} now={now} />}
      <Track label="You" segments={mine} now={now} />
      <div className={css.trackRow} aria-hidden="true">
        <span />
        <span className={css.axis}><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></span>
      </div>
    </section>
  )
}

function Composer({ person, onSent }: { person: DirectoryPerson; onSent: () => void }) {
  const [text, setText] = useState('')
  const [status, setStatus] = useState<ButtonStatus>('idle')
  const send = useTimeout()
  const close = useTimeout()
  const submit = (event?: FormEvent) => {
    event?.preventDefault()
    if (!text.trim() || status !== 'idle') return
    setStatus('loading')
    send(() => { setStatus('success'); close(onSent, 900) }, 700)
  }
  return (
    <form className={css.composer} onSubmit={submit}>
      <Textarea
        label={`Message to ${person.name.split(' ')[0]}`}
        rows={3}
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit() }}
      />
      <div className={css.composerFoot}>
        <span className={css.muted}>Demo: nothing is delivered.</span>
        <Button type="submit" size="sm" status={status} successLabel="Sent" disabled={!text.trim()}>
          <Send size={iconSize.sm} aria-hidden="true" /> Send
        </Button>
      </div>
    </form>
  )
}

export type ProfileProps = {
  person: DirectoryPerson
  office: DirectoryOffice
  viewerOffice: DirectoryOffice
  self: boolean
  status: StatusView
  /** People this person could report to. */
  managers: DirectoryPerson[]
  reports: DirectoryPerson[]
  onManagerChange: (managerId: string) => void
  onSelect: (id: string) => void
}

export function Profile({ person, office, viewerOffice, self, status, managers, reports, onManagerChange, onSelect }: ProfileProps) {
  const [composing, setComposing] = useState(false)
  return (
    <div className={css.profile}>
      <div className={css.identity}>
        <Avatar name={person.name} size="xl" aria-hidden />
        <div className={css.identityText}>
          <StatusBadge status={status} />
          <span className={css.muted}>{clock(localMinutes(office))} in {office.name}</span>
        </div>
      </div>
      <div className={css.profileActions}>
        {!self && (
          <Button size="sm" aria-expanded={composing} onClick={() => setComposing((v) => !v)}>
            <MessageSquare size={iconSize.sm} aria-hidden="true" /> Message
          </Button>
        )}
        <CopyButton value={person.email} label="Copy email" />
      </div>
      <AnimatePresence initial={false}>
        {composing && (
          <motion.div key="composer" className={css.clip} {...collapse}>
            <Composer person={person} onSent={() => setComposing(false)} />
          </motion.div>
        )}
      </AnimatePresence>
      <p className={css.about}>{person.about}</p>
      <SharedHours person={person} office={office} viewerOffice={viewerOffice} self={self} />
      <dl className={css.facts}>
        <div><dt>Team</dt><dd>{person.team}</dd></div>
        <div><dt>Email</dt><dd>{person.email}</dd></div>
        <div><dt>Phone</dt><dd>{person.phone}</dd></div>
        <div><dt>Started</dt><dd>{person.started}</dd></div>
      </dl>
      {person.managerId !== null && (
        <Select
          label="Reports to"
          value={person.managerId}
          onValueChange={onManagerChange}
          options={managers.map((m) => ({ value: m.id, label: m.name, description: m.role }))}
        />
      )}
      {reports.length > 0 && (
        <section aria-label="Direct reports">
          <h4 className={css.subhead}>Direct reports <span>{reports.length}</span></h4>
          <ul className={css.reports}>
            {reports.map((r) => (
              <li key={r.id}>
                <Button variant="ghost" className={css.reportRow} onClick={() => onSelect(r.id)}>
                  <span className={css.reportBody}><Avatar name={r.name} size="sm" aria-hidden /><span>{r.name}</span><span className={css.muted}>{r.role}</span></span>
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
