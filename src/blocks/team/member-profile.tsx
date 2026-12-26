'use client'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { CalendarDays, Link2, MapPin, MessageSquare, Pencil, Rocket, Share2, Star, ThumbsUp, Plus, type LucideIcon } from 'lucide-react'
import { useId, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Button } from '../../components/actions/button/button'
import { InlineCounter } from '../../components/kit/kit'
import { Drawer, DrawerContent } from '../../components/overlays/drawer/drawer'
import { transitions } from '../../design-system/motion/presets'
import { duration, easing, spring } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { art } from '../../utilities/art'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { cx } from '../../utilities/cx'
import styles from './member-profile.module.css'

export type ProfileTab = 'activity' | 'projects'
export type ProfileDetails = {
  name: string
  handle: string
  headline: string
  location: string
  website: string
  bio: string
  /** Avatar image URL. A generated avatar is used when empty. */
  avatar?: string
  /** Cover image URL. Generated artwork is used when empty. */
  cover?: string
  joined: string
}
export type ProfileStat = { id: string; label: string; value: number }
export type ProfileActivity = { id: string; kind: 'shipped' | 'commented' | 'created' | 'reviewed' | 'starred'; action: string; target: string; detail?: string; time: string; group: string }
export type ProfileProject = { id: string; name: string; description: string; cover?: string; visibility: 'Public' | 'Private'; updated: string; stars: number; starred?: boolean }

export interface MemberProfileProps {
  /** Name, handle, headline, location, website, bio, images and joined label. */
  profile?: ProfileDetails
  /** Up to three counts shown under the bio. */
  stats?: ProfileStat[]
  /** Activity items, grouped by their group heading. */
  activity?: ProfileActivity[]
  /** Project cards. */
  projects?: ProfileProject[]
  /** Controlled tab. Pair with onTabChange. */
  tab?: ProfileTab
  /** Tab shown on mount when uncontrolled. */
  defaultTab?: ProfileTab
  /** Called when the tab changes. */
  onTabChange?: (tab: ProfileTab) => void
  /** Persists edited details. Throw an Error to keep the sheet open and show its message. */
  onSave?: (profile: ProfileDetails) => void | Promise<void>
  /** Called when a project star is toggled. */
  onStarChange?: (projectId: string, starred: boolean) => void
  /** Public link copied by Share. */
  profileUrl?: string
  /** Shows Edit profile. Set false when someone views another person's profile. */
  editable?: boolean
  /** Extra class on the root. */
  className?: string
}

const sampleProfile: ProfileDetails = { name: 'Jasmine Brooks', handle: 'jasmine', headline: 'Design lead at Northwind', location: 'Lisbon, Portugal', website: 'jasminebrooks.design', bio: 'I design tools and write about design systems.', joined: 'March 2021' }
const sampleStats: ProfileStat[] = [{ id: 'followers', label: 'Followers', value: 2418 }, { id: 'following', label: 'Following', value: 186 }, { id: 'shipped', label: 'Shipped', value: 37 }]
const sampleActivity: ProfileActivity[] = [
  { id: 'a1', kind: 'shipped', action: 'shipped', target: 'Tokens v4', detail: 'New color and spacing tokens for dark mode.', time: '2h', group: 'This week' },
  { id: 'a2', kind: 'commented', action: 'commented on', target: 'Checkout empty states', detail: 'Lead with the action.', time: 'Yesterday', group: 'This week' },
  { id: 'a3', kind: 'reviewed', action: 'approved', target: 'Table density toggle', time: 'Tue', group: 'This week' },
  { id: 'a4', kind: 'created', action: 'created', target: 'Onboarding checklist', detail: 'A first draft of the setup steps.', time: 'Nov 2', group: 'Earlier' },
  { id: 'a5', kind: 'starred', action: 'starred', target: 'Motion guide', time: 'Oct 28', group: 'Earlier' },
]
const sampleProjects: ProfileProject[] = [
  { id: 'p1', name: 'Tokens', description: 'Color, spacing and motion tokens shared by every product.', cover: art.mountains, visibility: 'Public', updated: 'Updated 2h ago', stars: 128, starred: true },
  { id: 'p2', name: 'Checkout', description: 'Empty, error and success states for the payment flow.', cover: art.dusk, visibility: 'Private', updated: 'Updated yesterday', stars: 24 },
  { id: 'p3', name: 'Table density', description: 'Compact and comfortable rows for every data table.', cover: art.desk, visibility: 'Public', updated: 'Updated Tue', stars: 61 },
  { id: 'p4', name: 'Motion guide', description: 'When to animate, and how long each kind of change takes.', cover: art.coast, visibility: 'Public', updated: 'Updated Oct 28', stars: 203 },
]

const kindIcon: Record<ProfileActivity['kind'], LucideIcon> = { shipped: Rocket, commented: MessageSquare, created: Plus, reviewed: ThumbsUp, starred: Star }
const BIO_MAX = 200
const fields = ['name', 'headline', 'location', 'website', 'bio'] as const

/** A profile page: cover, avatar, details, stats and Activity and Projects tabs, with an edit sheet that writes back into the page. */
export function MemberProfile({
  profile: profileProp = sampleProfile,
  stats = sampleStats,
  activity = sampleActivity,
  projects: projectsProp = sampleProjects,
  tab: tabProp,
  defaultTab = 'activity',
  onTabChange,
  onSave,
  onStarChange,
  profileUrl,
  editable = true,
  className,
}: MemberProfileProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const [profile, setProfile] = useState(profileProp)
  const [tabState, setTab] = useState<ProfileTab>(defaultTab)
  const tab = tabProp ?? tabState
  const [projects, setProjects] = useState(projectsProp)
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(profile)
  const [errors, setErrors] = useState<Partial<Record<(typeof fields)[number], string>>>({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [glow, setGlow] = useState<string[]>([])
  const [share, setShare] = useState<'Share' | 'Copied' | 'Failed'>('Share')
  const [announce, setAnnounce] = useState('')
  const [root, setRoot] = useState<HTMLElement | null>(null)

  const url = profileUrl ?? `https://northwind.app/@${profile.handle}`
  const first = profile.name.split(' ')[0]
  const dirty = fields.some((f) => draft[f] !== profile[f])

  const pickTab = (t: ProfileTab) => { setTab(t); onTabChange?.(t) }
  const onTabKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault()
      const next = tab === 'activity' ? 'projects' : 'activity'
      pickTab(next)
      document.getElementById(`${uid}-tab-${next}`)?.focus()
    }
  }
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setShare('Copied'); setAnnounce('Profile link copied.') } catch { setShare('Failed'); setAnnounce('Could not copy the link.') }
    later(() => setShare('Share'), 1800)
  }
  const openEdit = () => { setDraft(profile); setErrors({}); setSaveError(''); setOpen(true) }
  const save = async (e: FormEvent) => {
    e.preventDefault()
    const next: typeof errors = {}
    if (!draft.name.trim()) next.name = 'Enter a name.'
    if (draft.website && /\s/.test(draft.website.trim())) next.website = 'A website cannot contain spaces.'
    setErrors(next)
    if (Object.keys(next).length) return
    setSaving(true)
    setSaveError('')
    try {
      if (onSave) await onSave(draft)
      else await new Promise<void>((resolve) => later(resolve, 500))
      const changed = fields.filter((f) => draft[f] !== profile[f])
      setProfile(draft)
      setOpen(false)
      setGlow(changed)
      later(() => setGlow([]), 1600)
      setAnnounce('Profile saved.')
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not save your profile.')
    } finally {
      setSaving(false)
    }
  }
  const star = (p: ProfileProject) => {
    const starred = !p.starred
    setProjects(projects.map((x) => (x.id === p.id ? { ...x, starred, stars: x.stars + (starred ? 1 : -1) } : x)))
    onStarChange?.(p.id, starred)
  }
  const g = (f: (typeof fields)[number]) => (glow.includes(f) ? styles.glow : undefined)
  const groups = Array.from(new Set(activity.map((a) => a.group)))
  const tabs: { id: ProfileTab; label: string; count: number }[] = [{ id: 'activity', label: 'Activity', count: activity.length }, { id: 'projects', label: 'Projects', count: projects.length }]
  const panelIn = reduced ? { opacity: 1 } : { opacity: 0, y: 6 }

  return (
    <section className={cx(styles.root, className)} ref={setRoot} aria-label={`${profile.name} profile`}>
      <div className={styles.scroll}>
        <div className={styles.cover} role="img" aria-label="Cover" style={{ backgroundImage: `url("${profile.cover ?? art.coast}")` }} />
        <div className={styles.header}>
          <img className={styles.avatar} src={profile.avatar ?? v2Avatar(profile.name, 192)} alt={profile.name} />
          <div className={styles.actions}>
            <Button variant="secondary" className={styles.share} onClick={copy}><Share2 size={16} aria-hidden />{share}</Button>
            {editable && <Button onClick={openEdit}><Pencil size={16} aria-hidden />Edit profile</Button>}
          </div>
          <div className={styles.identity}>
            <h2 className={cx(styles.name, g('name'))}>{profile.name}</h2>
            <p className={styles.handle}>@{profile.handle} <span aria-hidden>·</span> <span className={g('headline')}>{profile.headline}</span></p>
          </div>
          <p className={cx(styles.bio, g('bio'))}>{profile.bio}</p>
          <ul className={styles.facts}>
            <li className={cx(styles.fact, g('location'))}><MapPin size={16} aria-hidden />{profile.location}</li>
            <li className={cx(styles.fact, g('website'))}><Link2 size={16} aria-hidden /><a className={styles.link} href={`https://${profile.website.replace(/^https?:\/\//, '')}`} target="_blank" rel="noreferrer">{profile.website}</a></li>
            <li className={styles.fact}><CalendarDays size={16} aria-hidden />Joined {profile.joined}</li>
          </ul>
          <dl className={styles.stats}>
            {stats.slice(0, 3).map((s) => (
              <div key={s.id} className={styles.stat}>
                <dt className={styles.statLabel}>{s.label}</dt>
                <dd className={styles.statValue}><InlineCounter value={s.value} /></dd>
              </div>
            ))}
          </dl>
        </div>

        <LayoutGroup id={uid}>
          <div className={styles.tabs} role="tablist" aria-label="Profile sections" onKeyDown={onTabKey}>
            {tabs.map((t) => (
              <button key={t.id} id={`${uid}-tab-${t.id}`} type="button" role="tab" aria-selected={tab === t.id} aria-controls={`${uid}-panel`} tabIndex={tab === t.id ? 0 : -1} className={cx(styles.tab, tab === t.id && styles.tabOn)} onClick={() => pickTab(t.id)}>
                {t.label}<span className={styles.tabCount}>{t.count}</span>
                {tab === t.id && <motion.span layoutId="underline" className={styles.underline} transition={reduced ? transitions.instant : transitions.morph} />}
              </button>
            ))}
          </div>
        </LayoutGroup>
        <div className={styles.panel} id={`${uid}-panel`} role="tabpanel" aria-labelledby={`${uid}-tab-${tab}`}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={tab} initial={panelIn} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: reduced ? 0 : duration.instant } }} transition={reduced ? transitions.instant : { duration: duration.standard, ease: easing.enter }}>
              {tab === 'activity' ? groups.map((group) => (
                <div key={group}>
                  <h3 className={styles.group}>{group}</h3>
                  <ul className={styles.feed}>
                    {activity.filter((a) => a.group === group).map((a) => {
                      const Icon = kindIcon[a.kind]
                      return (
                        <li key={a.id} className={styles.item}>
                          <Icon className={cx(styles.itemIcon, a.kind === 'shipped' && styles.shipped)} size={16} aria-hidden />
                          <span>{first} {a.action} <span className={styles.itemTarget}>{a.target}</span>{a.detail && <span className={styles.itemDetail}>{a.detail}</span>}</span>
                          <span className={styles.time}>{a.time}</span>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )) : (
                <ul className={cx(styles.feed, styles.projects)}>
                  {projects.map((p) => (
                    <li key={p.id} className={styles.project}>
                      <div className={styles.projectCover} role="img" aria-label={`${p.name} cover`} style={{ backgroundImage: `url("${p.cover ?? art.stone}")` }} />
                      <div className={styles.projectBody}>
                        <h3 className={styles.projectName}>{p.name}</h3>
                        <p className={styles.projectDesc}>{p.description}</p>
                        <div className={styles.projectFoot}>
                          <span>{p.visibility}, {p.updated}</span>
                          <button type="button" className={cx(styles.star, p.starred && styles.starOn)} aria-pressed={!!p.starred} aria-label={`Star ${p.name}, ${p.stars} stars`} onClick={() => star(p)}>
                            <motion.span key={String(p.starred)} style={{ display: 'inline-flex' }} initial={p.starred && !reduced ? { scale: 0.7 } : false} animate={{ scale: 1 }} transition={spring.playful}><Star size={14} fill={p.starred ? 'currentColor' : 'none'} aria-hidden /></motion.span>
                            {p.stars}
                          </button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <Drawer open={open} onOpenChange={(o) => { if (!saving) setOpen(o) }}>
        <DrawerContent title="Edit profile" container={root}>
          <form className={styles.form} onSubmit={save} noValidate>
            <label className={styles.field}>Name
              <input className={styles.input} value={draft.name} aria-invalid={!!errors.name} aria-describedby={errors.name ? `${uid}-e-name` : undefined} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              {errors.name && <p id={`${uid}-e-name`} className={styles.error}>{errors.name}</p>}
            </label>
            <label className={styles.field}>Headline
              <input className={styles.input} value={draft.headline} onChange={(e) => setDraft({ ...draft, headline: e.target.value })} />
            </label>
            <div className={styles.pair}>
              <label className={styles.field}>Location
                <input className={styles.input} value={draft.location} onChange={(e) => setDraft({ ...draft, location: e.target.value })} />
              </label>
              <label className={styles.field}>Website
                <input className={styles.input} value={draft.website} aria-invalid={!!errors.website} aria-describedby={errors.website ? `${uid}-e-web` : undefined} onChange={(e) => setDraft({ ...draft, website: e.target.value })} />
                {errors.website && <p id={`${uid}-e-web`} className={styles.error}>{errors.website}</p>}
              </label>
            </div>
            <label className={styles.field}>
              <span className={styles.fieldHead}><span>Bio</span><span aria-live="polite">{BIO_MAX - draft.bio.length} left</span></span>
              <textarea className={styles.input} maxLength={BIO_MAX} value={draft.bio} onChange={(e) => setDraft({ ...draft, bio: e.target.value })} />
            </label>
            {saveError && <p role="alert" className={styles.error}>{saveError}</p>}
            <div className={styles.footer}>
              <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={!dirty || saving} loading={saving}>Save changes</Button>
            </div>
          </form>
        </DrawerContent>
      </Drawer>
      <span className={styles.live} role="status" aria-live="polite">{announce}</span>
    </section>
  )
}
