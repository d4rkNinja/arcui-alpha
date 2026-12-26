'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, ChevronDown, Mail, MapPin, Phone } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { portrait } from './team-grid-portraits'
import styles from './team-grid.module.css'

/** One sample person. Portraits are generated artwork; contact details are sample data. */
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
  /** Layout of the section. */
  variant?: TeamGridVariant
  /** People shown, in order. Sample data by default. */
  people?: TeamPerson[]
  /** Section heading. */
  heading?: string
  /** Called when a person is chosen. */
  onPersonSelect?: (person: TeamPerson) => void
  /** Extra class on the section. */
  className?: string
}

const sample: TeamPerson[] = [
  { id: 'emma', name: 'Emma Collins', role: 'Product designer', location: 'Zürich, Switzerland', bio: 'Emma designs the first five minutes of a new workspace.', email: 'emma@arc.example', phone: '+1 (202) 555-0101' },
  { id: 'marcus', name: 'Marcus Johnson', role: 'Frontend engineer', location: 'Lagos, Nigeria', bio: 'Marcus keeps every interaction fast and every focus ring visible.', email: 'marcus@arc.example', phone: '+1 (202) 555-0102' },
  { id: 'ava', name: 'Ava Mitchell', role: 'Design lead', location: 'Seoul, South Korea', bio: 'Ava sets the visual language and defends the spacing scale.', email: 'ava@arc.example', phone: '+1 (202) 555-0103' },
  { id: 'jasmine', name: 'Jasmine Brooks', role: 'Platform engineer', location: 'Atlanta, United States', bio: 'Jasmine runs the build, the registry and the release pipeline.', email: 'jasmine@arc.example', phone: '+1 (202) 555-0104' },
  { id: 'sofia', name: 'Sofia Ramirez', role: 'Operations partner', location: 'Lisbon, Portugal', bio: 'Sofia makes sure customers hear back the same day.', email: 'sofia@arc.example', phone: '+1 (202) 555-0105' },
]

const first = (name: string) => name.split(' ')[0]

function Contact({ person }: { person: TeamPerson }) {
  return (
    <div className={styles.contact}>
      <span className={styles.contactItem}>
        <Mail size={14} aria-hidden />
        <span>{person.email}</span>
        <CopyButton value={person.email} iconOnly variant="plain" label={`Copy ${first(person.name)}'s email`} />
      </span>
      <span className={styles.contactItem}>
        <Phone size={14} aria-hidden />
        <span className={styles.mono}>{person.phone}</span>
        <CopyButton value={person.phone} iconOnly variant="plain" label={`Copy ${first(person.name)}'s phone number`} />
      </span>
    </div>
  )
}

function Details({ person, titleAs: Title = 'h3' }: { person: TeamPerson; titleAs?: 'h3' | 'h4' }) {
  return (
    <div className={styles.details}>
      <Title className={styles.personName}>{person.name}</Title>
      <p className={styles.role}>{person.role}</p>
      <p className={styles.location}><MapPin size={14} aria-hidden /> {person.location}</p>
      <p className={styles.bio}>{person.bio}</p>
      <Contact person={person} />
    </div>
  )
}

/** An image-led team section in three layouts, with profiles that open in place and copyable sample contact details. */
export function TeamGrid({ variant = 'gallery', people = sample, heading = 'Meet the team', onPersonSelect, className }: TeamGridProps) {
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
    initial: reduced ? false : { opacity: 0, y: 6 },
    animate: { opacity: 1, y: 0 },
    exit: reduced ? { opacity: 0 } : { opacity: 0, y: -4, transition: transitions.exit },
    transition: reduced ? transitions.instant : transitions.enter,
  } as const

  const pager = (
    <div className={styles.pager}>
      <button type="button" className={styles.pageButton} aria-label="Previous person" onClick={() => select(index - 1)}><ArrowLeft size={16} aria-hidden /></button>
      <span className={styles.pageCount} aria-hidden>{index + 1} / {count}</span>
      <button type="button" className={styles.pageButton} aria-label="Next person" onClick={() => select(index + 1)}><ArrowRight size={16} aria-hidden /></button>
    </div>
  )
  const status = <p className={styles.srOnly} role="status" aria-live="polite">{person.name}, {person.role}, {index + 1} of {count}</p>

  return (
    <section className={cx(styles.root, className)} aria-label={heading}>
      <div className={styles.section}>
        <h2 className={styles.heading}>{heading}</h2>

        {variant === 'gallery' && (
          <>
            <div className={styles.gallery} role="group" aria-label="Team members">
              {people.map((p, i) => (
                <button key={p.id} ref={(node) => { refs.current[i] = node }} type="button" className={cx(styles.card, i === index && styles.selected)} aria-pressed={i === index} onClick={() => select(i)}>
                  <span className={styles.photo}><img src={portrait(p.name)} alt="" width={117} height={146} loading="lazy" /></span>
                  <span className={styles.cardName}>{p.name}</span>
                  <span className={styles.cardRole}>{p.role}</span>
                </button>
              ))}
            </div>
            <hr className={styles.rule} />
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={person.id} {...swap}><Details person={person} /></motion.div>
            </AnimatePresence>
            {pager}
            {status}
          </>
        )}

        {variant === 'filmstrip' && (
          <>
            <div className={styles.stage}>
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={person.id} className={styles.stageInner} {...swap}>
                  <span className={styles.bigPhoto}><img src={portrait(person.name)} alt={`Portrait of ${person.name}`} width={192} height={240} /></span>
                  <Details person={person} />
                </motion.div>
              </AnimatePresence>
            </div>
            <div className={styles.strip} role="group" aria-label="Team members">
              {people.map((p, i) => (
                <button key={p.id} ref={(node) => { refs.current[i] = node }} type="button" className={cx(styles.thumb, i === index && styles.selected)} aria-pressed={i === index} aria-label={`${p.name}, ${p.role}`} onClick={() => select(i)}>
                  <img src={portrait(p.name)} alt="" width={56} height={70} loading="lazy" />
                </button>
              ))}
            </div>
            {pager}
            {status}
          </>
        )}

        {variant === 'list' && (
          <ul className={styles.list}>
            {people.map((p, i) => {
              const isOpen = open === p.id
              const panel = `${uid}-${p.id}`
              return (
                <li key={p.id} className={styles.item}>
                  <h3 className={styles.itemHeading}>
                    <button
                      type="button"
                      className={styles.itemButton}
                      aria-expanded={isOpen}
                      aria-controls={panel}
                      onClick={() => { setOpen(isOpen ? null : p.id); if (!isOpen) { setAt(i); onPersonSelect?.(p) } }}
                    >
                      <img className={styles.avatar} src={portrait(p.name)} alt="" width={44} height={44} loading="lazy" />
                      <span className={styles.itemText}>
                        <span className={styles.cardName}>{p.name}</span>
                        <span className={styles.cardRole}>{p.role}</span>
                      </span>
                      <ChevronDown size={16} className={cx(styles.chevron, isOpen && styles.chevronOpen)} aria-hidden />
                    </button>
                  </h3>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        id={panel}
                        key="panel"
                        className={styles.panel}
                        initial={reduced ? false : { height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
                        transition={reduced ? transitions.instant : transitions.collapse}
                      >
                        <div className={styles.panelInner}><Details person={p} titleAs="h4" /></div>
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
    <div className={styles.demo}>
      <div className={styles.switch}>
        <SegmentedControl
          label="Layout"
          value={variant}
          onValueChange={(v) => setVariant(v as TeamGridVariant)}
          options={[{ value: 'gallery', label: 'Gallery' }, { value: 'filmstrip', label: 'Filmstrip' }, { value: 'list', label: 'List' }]}
        />
      </div>
      <TeamGrid key={variant} variant={variant} />
    </div>
  )
}
