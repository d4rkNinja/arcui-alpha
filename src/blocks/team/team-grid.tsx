'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, ChevronDown, Mail, MapPin, Phone } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Button } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { collapse, swap, transitions } from '../../design-system/motion/presets'
import { ElasticIndicator } from '../../design-system/motion/indicator'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import { portrait } from './team-grid-portraits'
import styles from './team-grid.module.css'

/** One person on the team. Sample portraits are generated artwork and contact details are sample data. */
export type TeamPerson = {
  id: string
  name: string
  role: string
  location: string
  bio: string
  email: string
  phone: string
  /** Portrait image URL, roughly 4 by 5. Generated artwork is used when empty. */
  photo?: string
}

/** Layout of the section. */
export type TeamGridVariant = 'gallery' | 'filmstrip' | 'list'

export interface TeamGridProps {
  /** Layout of the section: portraits that open in a row, one large portrait over a thumbnail strip, or a directory of expanding rows. */
  variant?: TeamGridVariant
  /** People shown, in order. Sample data by default. */
  people?: TeamPerson[]
  /** Section heading. */
  heading?: string
  /** One line under the heading. Pass an empty string to hide it. */
  description?: string
  /** Called when a person is chosen. */
  onPersonSelect?: (person: TeamPerson) => void
  /** Extra class on the section. */
  className?: string
}

const sample: TeamPerson[] = [
  { id: 'mina', name: 'Mina Rahal', role: 'Design lead', location: 'Lisbon', bio: 'Mina looks after the first five minutes of a new workspace.', email: 'mina@northline.example', phone: '+1 (202) 555-0141', photo: portrait(0) },
  { id: 'theo', name: 'Theo Watts', role: 'Platform engineer', location: 'Manchester', bio: 'Theo keeps deploys boring and the billing service quick.', email: 'theo@northline.example', phone: '+1 (202) 555-0142', photo: portrait(1) },
  { id: 'june', name: 'June Park', role: 'Product writer', location: 'Seoul', bio: 'June writes the words in the product and the docs that explain them.', email: 'june@northline.example', phone: '+1 (202) 555-0143', photo: portrait(2) },
  { id: 'amara', name: 'Amara Okafor', role: 'Research', location: 'Lagos', bio: 'Amara runs customer calls and turns them into the next quarter of work.', email: 'amara@northline.example', phone: '+1 (202) 555-0144', photo: portrait(3) },
  { id: 'priya', name: 'Priya Shah', role: 'Operations', location: 'Pune', bio: 'Priya runs finance, hiring and everything that has a renewal date.', email: 'priya@northline.example', phone: '+1 (202) 555-0145', photo: portrait(4) },
]

const first = (name: string) => name.split(' ')[0]
const photoOf = (p: TeamPerson) => p.photo || portrait(p.name)

function Details({ person, titleAs: Title = 'h3' }: { person: TeamPerson; titleAs?: 'h3' | 'h4' | null }) {
  return (
    <div className={styles.details}>
      {Title && <Title className={styles.personName}>{person.name}</Title>}
      {Title && <p className={styles.meta}>{person.role}<span><MapPin size={iconSize.sm} aria-hidden="true" />{person.location}</span></p>}
      <p className={styles.bio}>{person.bio}</p>
      <ul className={styles.contacts}>
        <li>
          <Mail size={iconSize.md} aria-hidden="true" /><span>{person.email}</span>
          <CopyButton value={person.email} iconOnly variant="plain" label={`Copy ${first(person.name)}'s email`} />
        </li>
        <li>
          <Phone size={iconSize.md} aria-hidden="true" /><span>{person.phone}</span>
          <CopyButton value={person.phone} iconOnly variant="plain" label={`Copy ${first(person.name)}'s phone number`} />
        </li>
      </ul>
    </div>
  )
}

/** A team introduction with portraits in three layouts. Profiles open in place, with copyable contact details. */
export function TeamGrid({ variant = 'gallery', people = sample, heading = 'Meet the team', description = 'The people who build and support Northline.', onPersonSelect, className }: TeamGridProps) {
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
    const node = refs.current[index]
    const strip = node?.parentElement
    // Scroll the strip only, never the page around it.
    if (node && strip && strip.scrollWidth > strip.clientWidth) strip.scrollTo?.({ left: node.offsetLeft - (strip.clientWidth - node.offsetWidth) / 2, behavior: reduced ? 'auto' : 'smooth' })
  }, [index, reduced])

  if (!person) return null
  const select = (i: number) => {
    const next = (i + count) % count
    touched.current = true
    setAt(next)
    onPersonSelect?.(people[next])
  }
  const onKey = (event: KeyboardEvent) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const next = (index + step + count) % count
    select(next)
    refs.current[next]?.focus({ preventScroll: true })
  }
  const change = reduced ? { initial: false as const, exit: { opacity: 0, transition: transitions.instant } } : swap(1)

  return (
    <section className={cx(styles.root, className)} aria-label={heading} data-house="">
      <header className={styles.head}>
        <div>
          <h2>{heading}</h2>
          {description && <p>{description}</p>}
        </div>
        {variant === 'list' ? <span className={styles.tally}>{count} {count === 1 ? 'person' : 'people'}</span> : (
          <div className={styles.pager}>
            <Button type="button" variant="secondary" size="sm" iconOnly aria-label="Previous person" onClick={() => select(index - 1)}><ArrowLeft size={iconSize.md} aria-hidden="true" /></Button>
            <span className={styles.pageCount} aria-hidden="true">{index + 1} / {count}</span>
            <Button type="button" variant="secondary" size="sm" iconOnly aria-label="Next person" onClick={() => select(index + 1)}><ArrowRight size={iconSize.md} aria-hidden="true" /></Button>
          </div>
        )}
      </header>

      {variant === 'gallery' && (
        <>
          <div className={styles.gallery} role="group" aria-label="Team members" onKeyDown={onKey}>
            {people.map((p, i) => (
              // reuse-ok: a portrait tile with its caption is one hit area
              <motion.button key={p.id} ref={(node) => { refs.current[i] = node }} type="button" className={styles.tile} aria-pressed={i === index} onClick={() => select(i)} initial={false} animate={{ flexGrow: i === index ? 2.2 : 1 }} transition={reduced ? transitions.instant : transitions.layout}>
                <span className={styles.photo}><img src={photoOf(p)} alt="" /></span>
                <span className={styles.name}>{p.name}</span>
                <span className={styles.role}>{p.role}</span>
              </motion.button>
            ))}
          </div>
          <div className={styles.below}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div key={person.id} {...change}><Details person={person} /></motion.div>
            </AnimatePresence>
          </div>
        </>
      )}

      {variant === 'filmstrip' && (
        <>
          <div className={styles.feature}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div key={person.id} className={styles.featureInner} {...change}>
                <img className={styles.big} src={photoOf(person)} alt={`Portrait of ${person.name}`} />
                <Details person={person} />
              </motion.div>
            </AnimatePresence>
          </div>
          <div className={styles.strip} role="group" aria-label="Team members" onKeyDown={onKey}>
            <ElasticIndicator selector='[aria-pressed="true"]' className={styles.ring} />
            {people.map((p, i) => (
              // reuse-ok: a portrait thumbnail is one hit area in the strip
              <button key={p.id} ref={(node) => { refs.current[i] = node }} type="button" className={styles.thumb} aria-pressed={i === index} aria-label={`${p.name}, ${p.role}`} onClick={() => select(i)}>
                <img src={photoOf(p)} alt="" />
              </button>
            ))}
          </div>
        </>
      )}

      {variant === 'list' && (
        <ul className={styles.list}>
          {people.map((p, i) => {
            const isOpen = open === p.id
            const region = `${uid}-${p.id}`
            return (
              <li key={p.id}>
                <h3>
                  {/* reuse-ok: whole expanding row with portrait and two lines; Accordion takes a string title and reports no open change */}
                  <button type="button" className={styles.row} aria-expanded={isOpen} aria-controls={region} onClick={() => { setOpen(isOpen ? null : p.id); if (!isOpen) { setAt(i); onPersonSelect?.(p) } }}>
                    <img src={photoOf(p)} alt="" />
                    <span className={styles.rowText}><span className={styles.name}>{p.name}</span><span className={styles.role}>{p.role}</span></span>
                    <span className={styles.place}>{p.location}</span>
                    <ChevronDown size={iconSize.md} className={styles.chevron} aria-hidden="true" />
                  </button>
                </h3>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div id={region} key="region" className={styles.region} {...collapse} transition={reduced ? transitions.instant : collapse.transition}>
                      <div className={styles.regionInner}><Details person={p} titleAs={null} /></div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </li>
            )
          })}
        </ul>
      )}
      {variant !== 'list' && <p className={styles.srOnly} role="status" aria-live="polite">{person.name}, {person.role}, {index + 1} of {count}</p>}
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
          options={[{ value: 'gallery', label: 'Gallery' }, { value: 'filmstrip', label: 'Filmstrip' }, { value: 'list', label: 'Directory' }]}
        />
      </div>
      <TeamGrid key={variant} variant={variant} />
    </div>
  )
}
