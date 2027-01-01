'use client'
import { motion } from 'motion/react'
import { CalendarDays, Link2, MapPin, MessageSquare, Pencil, Plus, Rocket, Share2, Star, ThumbsUp, type LucideIcon } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { Button } from '../../components/actions/button/button'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/disclosure/tabs/tabs'
import { Input } from '../../components/inputs/input/input'
import { Textarea } from '../../components/inputs/textarea/textarea'
import { Drawer, DrawerContent } from '../../components/overlays/drawer/drawer'
import { pressIcon, success } from '../../design-system/motion/presets'
import { duration, iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { useCopyFeedback } from '../../utilities/arc/use-copy-feedback'
import { cx } from '../../utilities/cx'
import { profileArt } from './member-profile-art'
import styles from './member-profile.module.css'

export type ProfileTab = 'activity' | 'projects'
export type ProfileDetails = {
  name: string
  handle: string
  headline: string
  location: string
  website: string
  bio: string
  /** Portrait image URL. Initials are drawn when empty. */
  avatar?: string
  /** Banner image URL. Generated landscape artwork is used when empty. */
  cover?: string
  joined: string
}
export type ProfileStat = { id: string; label: string; value: number }
export type ProfileActivity = { id: string; kind: 'shipped' | 'commented' | 'created' | 'reviewed' | 'starred'; action: string; target: string; detail?: string; time: string; group: string }
export type ProfileProject = { id: string; name: string; description: string; cover?: string; visibility: 'Public' | 'Private'; updated: string; stars: number; starred?: boolean }

export interface MemberProfileProps {
  /** Name, handle, headline, location, website, bio, images and the label for when the person joined. */
  profile?: ProfileDetails
  /** Up to three headline counts. */
  stats?: ProfileStat[]
  /** Recent activity, grouped by each entry's group heading. */
  activity?: ProfileActivity[]
  /** Projects shown in the second tab. */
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

const sampleProfile: ProfileDetails = { name: 'Mina Rahal', handle: 'mina', headline: 'Design lead at Northline', location: 'Lisbon, Portugal', website: 'minarahal.example', bio: 'I design product workflows and keep the component library honest.', joined: 'March 2022' }
const sampleStats: ProfileStat[] = [{ id: 'shipped', label: 'Shipped', value: 37 }, { id: 'reviews', label: 'Reviews', value: 214 }, { id: 'projects', label: 'Projects', value: 12 }]
const sampleActivity: ProfileActivity[] = [
  { id: 'a1', kind: 'shipped', action: 'shipped', target: 'the new checkout flow', detail: 'Three steps instead of five, with saved cards.', time: '2h', group: 'This week' },
  { id: 'a2', kind: 'commented', action: 'commented on', target: 'Empty states', detail: 'Lead with the action, then explain.', time: 'Yesterday', group: 'This week' },
  { id: 'a3', kind: 'reviewed', action: 'approved', target: 'Table density toggle', time: 'Tue', group: 'This week' },
  { id: 'a4', kind: 'created', action: 'created', target: 'Onboarding audit', detail: 'Notes from six first-run sessions.', time: '14 May', group: 'Earlier' },
  { id: 'a5', kind: 'starred', action: 'starred', target: 'Billing migration', time: '2 May', group: 'Earlier' },
]
const sampleProjects: ProfileProject[] = [
  { id: 'p1', name: 'Checkout redesign', description: 'Fewer steps from basket to confirmation.', cover: profileArt.checkout, visibility: 'Public', updated: '2h ago', stars: 128, starred: true },
  { id: 'p2', name: 'Billing migration', description: 'Move every account to the new invoicing service.', cover: profileArt.billing, visibility: 'Private', updated: 'yesterday', stars: 24 },
  { id: 'p3', name: 'Mobile onboarding', description: 'A first project in under two minutes.', cover: profileArt.mobile, visibility: 'Public', updated: 'Tuesday', stars: 61 },
  { id: 'p4', name: 'Design system', description: 'Tokens, components and the docs that go with them.', cover: profileArt.system, visibility: 'Public', updated: '30 April', stars: 203 },
]

const kindIcon: Record<ProfileActivity['kind'], LucideIcon> = { shipped: Rocket, commented: MessageSquare, created: Plus, reviewed: ThumbsUp, starred: Star }
const BIO_MAX = 200
const fields = ['name', 'headline', 'location', 'website', 'bio'] as const

/** A person's profile: cover, identity, facts and counts, activity and project tabs, and an edit sheet that writes back into the page. Sample data. */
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
  const [saved, setSaved] = useState<string[]>([])
  const clipboard = useCopyFeedback(duration.considered * 6000)
  const [announce, setAnnounce] = useState('')
  const [root, setRoot] = useState<HTMLElement | null>(null)
  const editButton = useRef<HTMLButtonElement>(null)

  const url = profileUrl ?? `https://northline.example/@${profile.handle}`
  const first = profile.name.split(' ')[0]
  const dirty = fields.some((f) => draft[f] !== profile[f])
  const share = clipboard.state === 'copied' ? 'Copied' : clipboard.state === 'error' ? 'Failed' : 'Share'

  const copy = async () => setAnnounce((await clipboard.copy(url)) ? 'Profile link copied.' : 'Could not copy the link.')
  const openEdit = () => { setDraft(profile); setErrors({}); setSaveError(''); setOpen(true) }
  const save = async (e: FormEvent) => {
    e.preventDefault()
    const next: typeof errors = {}
    if (!draft.name.trim()) next.name = 'Enter a name.'
    if (draft.website && /\s/.test(draft.website.trim())) next.website = 'A website cannot contain spaces.'
    setErrors(next)
    if (Object.keys(next).length) {
      // The errors render first, then focus moves to the first field that has one.
      const form = e.currentTarget as HTMLFormElement
      window.requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    setSaving(true)
    setSaveError('')
    try {
      if (onSave) await onSave(draft)
      else await new Promise<void>((resolve) => later(resolve, duration.considered * 2000))
      const changed = fields.filter((f) => draft[f] !== profile[f])
      setProfile(draft)
      setOpen(false)
      setSaved(changed)
      later(() => setSaved([]), duration.considered * 5000)
      setAnnounce('Profile saved.')
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not save your profile.')
    } finally {
      setSaving(false)
    }
  }
  const star = (p: ProfileProject) => {
    const starred = !p.starred
    setProjects((all) => all.map((x) => (x.id === p.id ? { ...x, starred, stars: x.stars + (starred ? 1 : -1) } : x)))
    onStarChange?.(p.id, starred)
  }
  const lit = (f: (typeof fields)[number]) => (saved.includes(f) ? '' : undefined)
  const groups = Array.from(new Set(activity.map((a) => a.group)))
  const edit = (key: (typeof fields)[number]) => (e: { target: { value: string } }) => setDraft((d) => ({ ...d, [key]: e.target.value }))

  return (
    <section className={cx(styles.root, className)} data-house="" ref={setRoot} aria-label={`${profile.name} profile`}>
      <div className={styles.scroll} tabIndex={-1}>
        <div className={styles.cover} aria-hidden="true" style={{ backgroundImage: `url("${profile.cover ?? profileArt.cover}")` }} />
        <div className={styles.body}>
          <div className={styles.top}>
            <span className={styles.portrait}><Avatar name={profile.name} src={profile.avatar} size="xl" /></span>
            <div className={styles.actions}>
              <Button variant="secondary" size="sm" onClick={copy}><Share2 size={iconSize.md} aria-hidden="true" />{share}</Button>
              {editable && <Button ref={editButton} size="sm" onClick={openEdit}><Pencil size={iconSize.md} aria-hidden="true" />Edit profile</Button>}
            </div>
          </div>

          <h2 className={styles.name} data-saved={lit('name')}>{profile.name}</h2>
          <p className={styles.handle}>@{profile.handle} · <span data-saved={lit('headline')}>{profile.headline}</span></p>
          <p className={styles.bio} data-saved={lit('bio')}>{profile.bio}</p>
          <ul className={styles.facts}>
            <li data-saved={lit('location')}><MapPin size={iconSize.md} aria-hidden="true" />{profile.location}</li>
            <li data-saved={lit('website')}><Link2 size={iconSize.md} aria-hidden="true" /><a href={`https://${profile.website.replace(/^https?:\/\//, '')}`} target="_blank" rel="noreferrer">{profile.website}</a></li>
            <li><CalendarDays size={iconSize.md} aria-hidden="true" />Joined {profile.joined}</li>
          </ul>
          <dl className={styles.stats}>
            {stats.slice(0, 3).map((s) => (
              <div key={s.id}><dt>{s.label}</dt><dd><AnimatedCounter value={s.value} animateOnView /></dd></div>
            ))}
          </dl>

          <Tabs value={tab} onValueChange={(next) => { setTab(next as ProfileTab); onTabChange?.(next as ProfileTab) }}>
            <TabsList variant="line" aria-label="Profile sections">
              <TabsTrigger value="activity" count={activity.length}>Activity</TabsTrigger>
              <TabsTrigger value="projects" count={projects.length}>Projects</TabsTrigger>
            </TabsList>
            <TabsContent value="activity" className={styles.panel}>
              {groups.map((group) => (
                <div key={group}>
                  <h3 className={styles.group}>{group}</h3>
                  <ul className={styles.feed}>
                    {activity.filter((a) => a.group === group).map((a) => {
                      const Icon = kindIcon[a.kind]
                      return (
                        <li key={a.id}>
                          <span className={styles.kind} data-kind={a.kind} aria-hidden="true"><Icon size={iconSize.md} /></span>
                          <span className={styles.entry}>
                            <span>{first} {a.action} <span className={styles.target}>{a.target}</span></span>
                            {a.detail && <span className={styles.detail}>{a.detail}</span>}
                          </span>
                          <span className={styles.time}>{a.time}</span>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ))}
              {activity.length === 0 && <p className={styles.empty}>No activity yet.</p>}
            </TabsContent>
            <TabsContent value="projects" className={styles.panel}>
              <ul className={styles.projects}>
                {projects.map((p) => (
                  <li key={p.id}>
                    <div className={styles.projectCover} aria-hidden="true" style={{ backgroundImage: `url("${p.cover ?? profileArt.cover}")` }} />
                    <div className={styles.projectBody}>
                      <h3>{p.name}</h3>
                      <p>{p.description}</p>
                      <div className={styles.projectFoot}>
                        <span>{p.visibility}, updated {p.updated}</span>
                        <motion.span {...(reduced ? {} : pressIcon)}>
                          <Button type="button" variant="ghost" size="sm" className={cx(styles.star, p.starred && styles.starOn)} aria-pressed={!!p.starred} aria-label={`Star ${p.name}, ${p.stars} stars`} onClick={() => star(p)}>
                            <motion.span key={String(p.starred)} className={styles.starIcon} {...(p.starred && !reduced ? success : {})}><Star size={iconSize.md} fill={p.starred ? 'currentColor' : 'none'} aria-hidden="true" /></motion.span>
                            <AnimatedCounter value={p.stars} />
                          </Button>
                        </motion.span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              {projects.length === 0 && <p className={styles.empty}>No projects yet.</p>}
            </TabsContent>
          </Tabs>
        </div>
      </div>

      <Drawer open={open} onOpenChange={(o) => { if (!saving) setOpen(o) }}>
        <DrawerContent data-house="" title="Edit profile" container={root} aria-describedby={undefined} onCloseAutoFocus={(e) => { e.preventDefault(); editButton.current?.focus() }}>
          <form className={styles.form} onSubmit={save} noValidate>
            <Input label="Name" value={draft.name} error={errors.name} onChange={edit('name')} />
            <Input label="Headline" value={draft.headline} onChange={edit('headline')} />
            <Input label="Location" value={draft.location} onChange={edit('location')} />
            <Input label="Website" value={draft.website} error={errors.website} onChange={edit('website')} />
            <Textarea label="Bio" description={`${BIO_MAX - draft.bio.length} left`} maxLength={BIO_MAX} value={draft.bio} onChange={edit('bio')} />
            {saveError && <p role="alert" className={styles.error}>{saveError}</p>}
            <div className={styles.footer}>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={!dirty || saving} loading={saving}>Save changes</Button>
            </div>
          </form>
        </DrawerContent>
      </Drawer>
      <span className={styles.srOnly} role="status" aria-live="polite">{announce}</span>
    </section>
  )
}
