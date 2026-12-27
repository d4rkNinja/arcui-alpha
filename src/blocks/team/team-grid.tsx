'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, ChevronDown, Mail, MapPin, Phone } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { vesselArt, type Vessel } from './team-grid-art'
import { Button } from '../../components/actions/button/button'
import styles from './team-grid.module.css'

/** One sample teacher or technician at the school. Portraits and vessel drawings are generated artwork; contact details are sample data. */
export type TeamPerson = {
  id: string
  name: string
  role: string
  location: string
  bio: string
  email: string
  phone: string
}

/** Layout of the section. */
export type TeamGridVariant = 'gallery' | 'filmstrip' | 'list'

export interface TeamGridProps {
  /** Layout of the section: a roster beside a profile, a thumbnail rail over a profile, or a ledger of expanding rows. */
  variant?: TeamGridVariant
  /** Teaching staff shown, in order. Sample data by default. */
  people?: TeamPerson[]
  /** Section heading. */
  heading?: string
  /** Called when a person is chosen. */
  onPersonSelect?: (person: TeamPerson) => void
  /** Extra class on the section. */
  className?: string
}

const sample: TeamPerson[] = [
  { id: 'ilse', name: 'Ilse Marchetti', role: 'Head gaffer', location: 'Murano, Italy', bio: 'Ilse runs the hot shop and teaches the first gather to every new student.', email: 'ilse@emberlane.example', phone: '+1 (202) 555-0141' },
  { id: 'tobias', name: 'Tobias Wren', role: 'Annealing technician', location: 'Stourbridge, England', bio: 'Tobias writes the cooling schedules and keeps every kiln within two degrees.', email: 'tobias@emberlane.example', phone: '+1 (202) 555-0142' },
  { id: 'odalys', name: 'Odalys Fontaine', role: 'Cold shop instructor', location: 'Lyon, France', bio: 'Odalys teaches grinding, polishing and engraving once a piece has cooled.', email: 'odalys@emberlane.example', phone: '+1 (202) 555-0143' },
  { id: 'kwabena', name: 'Kwabena Osei', role: 'Studio manager', location: 'Accra, Ghana', bio: 'Kwabena books bench time and makes sure the furnace is lit before class.', email: 'kwabena@emberlane.example', phone: '+1 (202) 555-0144' },
  { id: 'runa', name: 'Runa Haldorsen', role: 'Flameworking tutor', location: 'Bergen, Norway', bio: 'Runa guides small torch work, from beads to borosilicate paperweights.', email: 'runa@emberlane.example', phone: '+1 (202) 555-0145' },
]

const vessels: Array<{ kind: Vessel; label: string }> = [
  { kind: 'goblet', label: 'Goblet' },
  { kind: 'flask', label: 'Flask' },
  { kind: 'bowl', label: 'Bowl' },
  { kind: 'vase', label: 'Vase' },
  { kind: 'weight', label: 'Paperweight' },
]

/** The same person always gets the same signature piece. */
const pieceFor = (name: string) => {
  let hash = 0
  for (const char of name) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0
  return vessels[hash % vessels.length]
}

const first = (name: string) => name.split(' ')[0]

function Details({ person, titleAs: Title = 'h3' }: { person: TeamPerson; titleAs?: 'h3' | 'h4' }) {
  const piece = pieceFor(person.name)
  return (
    <div className={styles.details}>
      <div className={styles.intro}>
        <div className={styles.introText}>
          <Title className={styles.personName}>{person.name}</Title>
          <p className={styles.role}>{person.role}</p>
        </div>
        <figure className={styles.piece}>
          <img src={vesselArt(piece.kind)} alt="" width={64} height={64} loading="lazy" />
          <figcaption className={styles.pieceLabel}>{piece.label}</figcaption>
        </figure>
      </div>
      <p className={styles.bio}>{person.bio}</p>
      <dl className={styles.ledger}>
        <div className={styles.ledgerRow}>
          <dt>Based in</dt>
          <dd><MapPin size={iconSize.sm} aria-hidden /> {person.location}</dd>
        </div>
        <div className={styles.ledgerRow}>
          <dt>Email</dt>
          <dd>
            <Mail size={iconSize.sm} aria-hidden />
            <span className={styles.value}>{person.email}</span>
            <CopyButton value={person.email} iconOnly variant="plain" label={`Copy ${first(person.name)}'s email`} />
          </dd>
        </div>
        <div className={styles.ledgerRow}>
          <dt>Phone</dt>
          <dd>
            <Phone size={iconSize.sm} aria-hidden />
            <span className={cx(styles.value, styles.mono)}>{person.phone}</span>
            <CopyButton value={person.phone} iconOnly variant="plain" label={`Copy ${first(person.name)}'s phone number`} />
          </dd>
        </div>
      </dl>
    </div>
  )
}

/** A staff section in three layouts. Profiles open in place, with copyable sample contact details and a drawing of each person's signature piece. */
export function TeamGrid({ variant = 'gallery', people = sample, heading = 'Teaching staff', onPersonSelect, className }: TeamGridProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [at, setAt] = useState(0)
  const [open, setOpen] = useState<string | null>(null)
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  const touched = useRef(false)
  const count = people.length
  const index = Math.min(at, Math.max(0, count - 1))
  const person = people[index]

  useEffect(() => {
    if (!touched.current) return
    refs.current[index]?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduced ? 'auto' : 'smooth' })
  }, [index, reduced])

  if (!person) return null
  const select = (i: number) => {
    const next = (i + count) % count
    touched.current = true
    setAt(next)
    onPersonSelect?.(people[next])
  }
  const swap = {
    initial: reduced ? false : { opacity: 0, x: 8 },
    animate: { opacity: 1, x: 0 },
    exit: reduced ? { opacity: 0 } : { opacity: 0, x: -4, transition: transitions.exit },
    transition: reduced ? transitions.instant : transitions.enter,
  } as const

  const pager = (
    <div className={styles.pager}>
      <Button type="button" variant="secondary" size="sm" iconOnly aria-label="Previous person" onClick={() => select(index - 1)}><ArrowLeft size={iconSize.md} aria-hidden /></Button>
      <span className={styles.pageCount} aria-hidden>{index + 1} of {count}</span>
      <Button type="button" variant="secondary" size="sm" iconOnly aria-label="Next person" onClick={() => select(index + 1)}><ArrowRight size={iconSize.md} aria-hidden /></Button>
    </div>
  )
  const status = <p className={styles.srOnly} role="status" aria-live="polite">{person.name}, {person.role}, {index + 1} of {count}</p>

  return (
    <section className={cx(styles.root, className)} aria-label={heading} data-house="">
      <div className={styles.panel}>
        <div className={styles.head}>
          <h2 className={styles.heading}>{heading}</h2>
          {variant === 'list' ? <span className={styles.tally}>{count} {count === 1 ? 'teacher' : 'teachers'}</span> : pager}
        </div>

        {variant === 'gallery' && (
          <div className={styles.split}>
            <div className={styles.roster} role="group" aria-label="Staff roster">
              {people.map((p, i) => (
                // reuse-ok: the whole roster row is one hit area
                <button key={p.id} ref={(node) => { refs.current[i] = node }} type="button" className={cx(styles.rosterRow, i === index && styles.selected)} aria-pressed={i === index} onClick={() => select(i)}>
                  <img className={styles.avatar} src={v2Avatar(p.name)} alt="" width={40} height={40} loading="lazy" />
                  <span className={styles.itemText}>
                    <span className={styles.cardName}>{p.name}</span>
                    <span className={styles.cardRole}>{p.role}</span>
                  </span>
                </button>
              ))}
            </div>
            <div className={styles.profile}>
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={person.id} {...swap}><Details person={person} /></motion.div>
              </AnimatePresence>
            </div>
            {status}
          </div>
        )}

        {variant === 'filmstrip' && (
          <>
            <div className={styles.strip} role="group" aria-label="Staff thumbnails">
              {people.map((p, i) => (
                // reuse-ok: a portrait tile that is one hit area in the thumbnail rail
                <button key={p.id} ref={(node) => { refs.current[i] = node }} type="button" className={cx(styles.thumb, i === index && styles.selected)} aria-pressed={i === index} aria-label={`${p.name}, ${p.role}`} onClick={() => select(i)}>
                  <img src={v2Avatar(p.name)} alt="" width={40} height={40} loading="lazy" />
                </button>
              ))}
            </div>
            <div className={styles.stage}>
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={person.id} className={styles.stageInner} {...swap}>
                  <Details person={person} />
                  <span className={styles.bigPortrait}><img src={v2Avatar(person.name, 192)} alt={`Portrait of ${person.name}`} width={160} height={160} /></span>
                </motion.div>
              </AnimatePresence>
            </div>
            {status}
          </>
        )}

        {variant === 'list' && (
          <ul className={styles.list}>
            {people.map((p, i) => {
              const isOpen = open === p.id
              const region = `${uid}-${p.id}`
              return (
                <li key={p.id} className={styles.item}>
                  <h3 className={styles.itemHeading}>
                    {/* reuse-ok: whole expanding row with portrait and two lines; Accordion takes a string title and reports no open change */}
                    <button
                      type="button"
                      className={styles.itemButton}
                      aria-expanded={isOpen}
                      aria-controls={region}
                      onClick={() => { setOpen(isOpen ? null : p.id); if (!isOpen) { setAt(i); onPersonSelect?.(p) } }}
                    >
                      <img className={styles.avatar} src={v2Avatar(p.name)} alt="" width={40} height={40} loading="lazy" />
                      <span className={styles.itemText}>
                        <span className={styles.cardName}>{p.name}</span>
                        <span className={styles.cardRole}>{p.role}</span>
                      </span>
                      <span className={styles.itemPlace}>{p.location}</span>
                      <ChevronDown size={iconSize.md} className={cx(styles.chevron, isOpen && styles.chevronOpen)} aria-hidden />
                    </button>
                  </h3>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        id={region}
                        key="region"
                        className={styles.region}
                        initial={reduced ? false : { height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
                        transition={reduced ? transitions.instant : transitions.collapse}
                      >
                        <div className={styles.regionInner}><Details person={p} titleAs="h4" /></div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}

/** Preview wrapper with a switch between the layouts. */
export function TeamGridDemo() {
  const [variant, setVariant] = useState<TeamGridVariant>('gallery')
  return (
    <div className={styles.demo} data-house="">
      <div className={styles.switch}>
        <SegmentedControl
          label="Layout"
          value={variant}
          onValueChange={(v) => setVariant(v as TeamGridVariant)}
          options={[{ value: 'gallery', label: 'Roster' }, { value: 'filmstrip', label: 'Thumbnails' }, { value: 'list', label: 'Ledger' }]}
        />
      </div>
      <TeamGrid key={variant} variant={variant} />
    </div>
  )
}
