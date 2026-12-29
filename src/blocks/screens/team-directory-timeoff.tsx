'use client'
import { AnimatePresence, motion } from 'motion/react'
import { CalendarCheck, Check, TriangleAlert, X } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { Badge } from '../../components/data-display/badge/badge'
import { EmptyState } from '../../components/feedback/empty-state/empty-state'
import { collapse } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { dayLabel, directoryNow, isWeekend, rangeLabel, workingDays, type DirectoryPerson, type TimeOffRequest } from './team-directory-data'
import css from './team-directory.module.css'

const span = 28
const days = Array.from({ length: span }, (_, i) => i)

export type TimeOffProps = {
  people: DirectoryPerson[]
  requests: TimeOffRequest[]
  onDecide: (request: TimeOffRequest, state: 'approved' | 'declined') => void
  onSelect: (id: string) => void
}

export function TimeOff({ people, requests, onDecide, onSelect }: TimeOffProps) {
  const byId = new Map(people.map((p) => [p.id, p]))
  const shown = requests.filter((r) => r.state !== 'declined' && byId.has(r.personId))
  const pending = shown.filter((r) => r.state === 'pending')
  const approved = shown.filter((r) => r.state === 'approved').sort((a, b) => a.from - b.from)
  const rows = [...new Set([...shown].sort((a, b) => a.from - b.from).map((r) => r.personId))]
  const clashes = (request: TimeOffRequest) => approved.filter((other) => byId.get(other.personId)?.team === byId.get(request.personId)?.team && other.from <= request.to && other.to >= request.from)

  return (
    <div className={css.timeoff}>
      <section aria-label="Waiting for you">
        <h3 className={css.subhead}>Waiting for you <span>{pending.length}</span></h3>
        {pending.length === 0 && <EmptyState size="compact" tone="success" icon={<CalendarCheck size={iconSize.lg} />} title="Nothing to approve" description="New requests from your team will appear here." />}
        <ul className={css.requests}>
          <AnimatePresence initial={false}>
            {pending.map((r) => {
              const who = byId.get(r.personId)!
              const clash = clashes(r)
              return (
                <motion.li key={r.id} className={css.clip} layout="position" {...collapse}>
                  <div className={css.request}>
                    <Avatar name={who.name} aria-hidden />
                    <div className={css.requestText}>
                      <p className={css.name}>{who.name}</p>
                      <p className={css.muted}>{r.kind}, {rangeLabel(r.from, r.to)}, {workingDays(r.from, r.to)} working {workingDays(r.from, r.to) === 1 ? 'day' : 'days'}</p>
                      {r.note && <p className={css.note}>{r.note}</p>}
                      {clash.length > 0 && (
                        <p className={css.clash}><TriangleAlert size={iconSize.sm} aria-hidden="true" /> {clash.map((c) => byId.get(c.personId)!.name).join(' and ')} also away on some of these days</p>
                      )}
                    </div>
                    <div className={css.decide}>
                      <Button variant="secondary" size="sm" onClick={() => onDecide(r, 'declined')} aria-label={`Decline ${who.name}`}><X size={iconSize.sm} aria-hidden="true" /> Decline</Button>
                      <Button variant="soft" size="sm" onClick={() => onDecide(r, 'approved')} aria-label={`Approve ${who.name}`}><Check size={iconSize.sm} aria-hidden="true" /> Approve</Button>
                    </div>
                  </div>
                </motion.li>
              )
            })}
          </AnimatePresence>
        </ul>
      </section>

      <section aria-label="Next four weeks">
        <h3 className={css.subhead}>Next four weeks</h3>
        <div className={css.plan} tabIndex={0} role="group" aria-label="Who is away, next four weeks">
          <div className={css.planGrid}>
            <div className={css.planRow} aria-hidden="true">
              <span className={css.planName} />
              <span className={css.planDays}>
                {days.map((d) => <span key={d} className={css.dayHead} data-today={d === directoryNow.day || undefined} style={{ gridColumn: d + 1 }}>{d % 7 === 0 ? dayLabel(d) : ''}</span>)}
              </span>
            </div>
            {rows.map((id) => (
              <motion.div key={id} className={css.planRow} layout="position">
                <Button variant="ghost" size="sm" className={css.planName} onClick={() => onSelect(id)}>{byId.get(id)!.name}</Button>
                <span className={css.planDays}>
                  {days.map((d) => <span key={d} className={css.day} aria-hidden="true" data-weekend={isWeekend(d) || undefined} data-today={d === directoryNow.day || undefined} style={{ gridColumn: d + 1 }} />)}
                  {shown.filter((r) => r.personId === id && r.from < span).map((r) => (
                    <span key={r.id} className={css.leave} data-state={r.state} style={{ gridColumn: `${r.from + 1} / ${Math.min(r.to, span - 1) + 2}` }} title={`${r.kind}, ${rangeLabel(r.from, r.to)}, ${r.state}`}>
                      <span className={css.srOnly}>{r.kind}, {rangeLabel(r.from, r.to)}, {r.state}</span>
                    </span>
                  ))}
                </span>
              </motion.div>
            ))}
          </div>
        </div>
        <p className={css.legend}><span data-state="approved" /> Approved <span data-state="pending" /> Waiting <span data-state="today" /> Today</p>
      </section>

      <section aria-label="Approved">
        <h3 className={css.subhead}>Approved <span>{approved.length}</span></h3>
        <ul className={css.approved}>
          {approved.map((r) => {
            const who = byId.get(r.personId)!
            return (
              <motion.li key={r.id} layout="position">
                <Avatar name={who.name} size="sm" aria-hidden />
                <span className={css.requestText}><span className={css.name}>{who.name}</span><span className={css.muted}>{r.kind}</span></span>
                {r.from <= directoryNow.day && r.to >= directoryNow.day && <Badge tone="info" pill>Out now</Badge>}
                <span className={css.range}>{rangeLabel(r.from, r.to)}</span>
              </motion.li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
