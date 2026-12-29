/** Demos for the input components inline-edit to radio-group. Each control sits in the small product task it belongs to. */
import { iconSize } from '../design-system/tokens/tokens'
import { useEffect, useRef, useState, type ComponentType, type FormEvent, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUp, AtSign, CheckCircle2, CircleDashed, CircleDot, CircleSlash, Copy, Hash, SignalHigh, SignalLow, SignalMedium } from 'lucide-react'
import { enter } from '../design-system/motion/presets'
import { cx } from '../utilities/cx'
import { Button } from '../components/actions/button/button'
import { AnimatedCounter } from '../components/data-display/animated-counter/animated-counter'
import { Avatar } from '../components/data-display/avatar/avatar'
import { InlineEdit } from '../components/inputs/inline-edit/inline-edit'
import { Input } from '../components/inputs/input/input'
import { MentionInput, type MentionInputHandle, type MentionValue } from '../components/inputs/mention-input/mention-input'
import { MoneyInput } from '../components/inputs/money-input/money-input'
import { MorphSelect } from '../components/inputs/morph-select/morph-select'
import { MultiSelect } from '../components/inputs/multi-select/multi-select'
import { NumberField } from '../components/inputs/number-field/number-field'
import { PasswordField } from '../components/inputs/password-field/password-field'
import { PasswordStrength, type PasswordStrengthResult } from '../components/inputs/password-strength/password-strength'
import { PhoneInput, formatPhoneNumber } from '../components/inputs/phone-input/phone-input'
import { RadioCards } from '../components/inputs/radio-cards/radio-cards'
import { RadioGroup } from '../components/inputs/radio-group/radio-group'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { Switch } from '../components/inputs/switch/switch'
import { v2Avatar } from '../utilities/arc/v2-avatars'
import { Column, Foot, Muted, Surface } from './stage'
import m from './demo-inputs-b.module.css'

const later = (ms = 900) => new Promise<void>((resolve) => setTimeout(resolve, ms))
const usd = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const dot = (name: string) => <img className={m.dot} src={v2Avatar(name)} alt="" draggable={false} />

type Status = 'idle' | 'loading' | 'success'
/** Runs a simulated action: loading, a beat of success, then back to idle. */
const useSimulatedAction = (done?: () => void) => {
  const [status, setStatus] = useState<Status>('idle')
  const run = () => {
    if (status !== 'idle') return
    setStatus('loading')
    void later(1100).then(() => { setStatus('success'); done?.() }).then(() => later(1700)).then(() => setStatus('idle'))
  }
  return [status, run] as const
}

/** One scene: the control at a comfortable width, an optional view switch, and the sample-data note. */
function Scene({ children, note, width = m.w440, states, state, onState }: { children: ReactNode; note: string; width?: string; states?: string[]; state?: string; onState?: (next: string) => void }) {
  return (
    <Column width="xl" className={cx(width, m.scene)}>
      {children}
      {states && state !== undefined && onState && (
        <div className={m.switcher}>
          <SegmentedControl label="Preview state" value={state} onValueChange={onState} options={states.map((value) => ({ value, label: value }))} />
        </div>
      )}
      <div className={m.note}><Muted>{note}</Muted></div>
    </Column>
  )
}

/** A card title with one quiet line under it. */
function Head({ title, detail, lead }: { title: ReactNode; detail?: ReactNode; lead?: ReactNode }) {
  return (
    <header className={m.head}>
      {lead}
      <div className={m.headText}>
        <h2 className={m.title}>{title}</h2>
        {detail && <p className={m.detail}>{detail}</p>}
      </div>
    </header>
  )
}

function InlineEditDemo() {
  const [name, setName] = useState('Billing portal')
  const [about, setAbout] = useState('Invoices, receipts and payment methods for workspace admins.')
  const [email, setEmail] = useState('billing@example.com')
  const [fail, setFail] = useState(false)
  const [saved, setSaved] = useState('Last edited by Daniel Kim')
  const save = (set: (v: string) => void, what: string) => (next: string) => later(900).then(() => {
    if (fail) throw new Error('Could not save')
    set(next)
    setSaved(`${what} saved just now`)
  })
  return (
    <Scene width={m.w520} note="Sample project. Saving is simulated.">
      <Surface width="xl" className={m.card}>
        <div className={m.group}>
          <span className={m.fieldName}>Project name</span>
          <InlineEdit label="Project name" value={name} as="h2" onSave={save(setName, 'Name')} validate={(next) => (next.trim() ? null : 'Enter a project name')} />
        </div>
        <div className={m.group}>
          <span className={m.fieldName}>Description</span>
          <InlineEdit label="Description" value={about} multiline variant="body" as="p" placeholder="Add a description" onSave={save(setAbout, 'Description')} />
        </div>
        <div className={m.group}>
          <span className={m.fieldName}>Support email</span>
          <InlineEdit label="Support email" value={email} variant="body" onSave={save(setEmail, 'Email')} validate={(next) => (/^\S+@\S+\.\S+$/.test(next.trim()) ? null : 'Enter a full email address')} />
        </div>
        <Foot>
          <Switch label="Fail the next save" checked={fail} onCheckedChange={setFail} />
          <span className={m.caption} data-push="" role="status">{saved}</span>
        </Foot>
      </Surface>
    </Scene>
  )
}

const takenSlugs = ['acme', 'admin', 'app', 'billing']
function InputDemo() {
  const [name, setName] = useState('Northwind Studio')
  const [slug, setSlug] = useState('northwind')
  const [checking, setChecking] = useState(false)
  const [status, create] = useSimulatedAction()
  useEffect(() => {
    if (!checking) return
    const timer = setTimeout(() => setChecking(false), 700)
    return () => clearTimeout(timer)
  }, [checking, slug])
  const taken = !checking && takenSlugs.includes(slug)
  const slugError = !slug ? 'Enter an address' : taken ? `${slug} is already taken` : undefined
  const free = !checking && !slugError
  return (
    <Scene note="Sample form. The address check is simulated.">
      <Surface width="xl" className={m.card}>
        <Head title="Create a workspace" detail="You can rename it later." />
        <Input label="Workspace name" value={name} maxLength={32} showCount clearable autoComplete="off" description="Shown to everyone you invite." error={name.trim() ? undefined : 'Enter a workspace name'} onChange={(e) => setName(e.target.value)} />
        <Input
          label="Workspace address" value={slug} trailing=".example.app" autoComplete="off" spellCheck={false} success={free} error={slugError}
          description={checking ? 'Checking availability' : 'This address is available'}
          onChange={(e) => { setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '')); setChecking(true) }}
        />
        <Button status={status} successLabel="Workspace created" disabled={!name.trim() || !free} onClick={create}>Create workspace</Button>
      </Surface>
    </Scene>
  )
}

const mentionPeople = [
  { id: 'priya', name: 'Priya Nair', role: 'Support lead', avatar: v2Avatar('Priya Nair') },
  { id: 'tom', name: 'Tom Becker', role: 'Backend', avatar: v2Avatar('Tom Becker') },
  { id: 'lena', name: 'Lena Ortiz', role: 'Product', avatar: v2Avatar('Lena Ortiz') },
  { id: 'sam', name: 'Sam Whitfield', role: 'Design', avatar: v2Avatar('Sam Whitfield') },
  { id: 'noor', name: 'Noor Haddad', role: 'Quality', avatar: v2Avatar('Noor Haddad') },
]
const mentionChannels = [
  { id: 'releases', name: 'releases', description: 'What ships and when', members: 24 },
  { id: 'billing', name: 'billing-bugs', description: 'Payment and invoice issues', members: 9 },
  { id: 'support', name: 'support-escalations', description: 'Tickets that need an engineer', members: 17 },
]

type Comment = { id: string; name: string; time: string; value: MentionValue }
/** Builds a mention value from plain text; `marks` lists each mention label in order of appearance. */
const say = (text: string, marks: { kind: 'person' | 'channel'; id: string; label: string }[]): Comment['value'] => {
  let from = 0
  const mentions = marks.map((mark) => {
    const start = text.indexOf(`${mark.kind === 'person' ? '@' : '#'}${mark.label}`, from)
    from = start + mark.label.length + 1
    return { kind: mark.kind, id: mark.id, label: mark.label, start, end: from }
  })
  return { text, mentions }
}

const seedComments: Comment[] = [
  { id: 'seed-1', name: 'Priya Nair', time: '2 hours ago', value: say('Refunds over $500 fail on retry. @Tom Becker can you check the webhook log?', [{ kind: 'person', id: 'tom', label: 'Tom Becker' }]) },
  { id: 'seed-2', name: 'Tom Becker', time: '1 hour ago', value: say('Found it, the retry reuses the old request key. The fix is queued for #releases.', [{ kind: 'channel', id: 'releases', label: 'releases' }]) },
]

/** Plain text with the mentions picked out in the accent colour, the way a posted comment renders them. */
function CommentBody({ value }: { value: MentionValue }) {
  const chunks: ReactNode[] = []
  let at = 0
  for (const mark of [...value.mentions].sort((a, b) => a.start - b.start)) {
    if (mark.start > at) chunks.push(value.text.slice(at, mark.start))
    chunks.push(<span key={mark.start} className={m.mention}>{value.text.slice(mark.start, mark.end)}</span>)
    at = mark.end
  }
  chunks.push(value.text.slice(at))
  return <p className={m.commentText}>{chunks}</p>
}

function MentionDemo() {
  const ref = useRef<MentionInputHandle>(null)
  const counter = useRef(0)
  const [value, setValue] = useState<MentionValue>({ text: '', mentions: [] })
  const [posts, setPosts] = useState<Comment[]>(seedComments)
  const notified = new Set(value.mentions.filter((mention) => mention.kind === 'person').map((mention) => mention.id)).size
  const post = () => {
    if (!value.text.trim()) return
    counter.current += 1
    setPosts([...posts, { id: `post-${counter.current}`, name: 'Lena Ortiz', time: 'Just now', value }].slice(-3))
    setValue({ text: '', mentions: [] })
  }
  return (
    <Scene width={m.w520} note="Sample ticket. Replies stay on this page and nobody is notified.">
      <Head title="Refund retries fail" detail="Ticket SUP-214, opened by Priya Nair" />
      <ul className={m.thread} aria-label="Replies">
        <AnimatePresence initial={false}>
          {posts.map((comment) => (
            <motion.li key={comment.id} layout="position" {...enter} className={m.comment}>
              <Avatar name={comment.name} src={v2Avatar(comment.name)} size="md" />
              <div className={m.commentBody}>
                <span className={m.commentHead}><strong>{comment.name}</strong><span>{comment.time}</span></span>
                <CommentBody value={comment.value} />
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      <MentionInput
        ref={ref} aria-label="Write a reply" placeholder="Reply. Type @ or # to mention" minRows={2} value={value} onChange={setValue} onSubmit={post} submitOnEnter people={mentionPeople} channels={mentionChannels}
        footer={<>
          <Button size="sm" variant="ghost" iconOnly aria-label="Mention a person" onClick={() => ref.current?.openSuggestions('person')}><AtSign size={iconSize.md} aria-hidden="true" /></Button>
          <Button size="sm" variant="ghost" iconOnly aria-label="Mention a channel" onClick={() => ref.current?.openSuggestions('channel')}><Hash size={iconSize.md} aria-hidden="true" /></Button>
          <span className={m.caption} role="status">{notified ? `Notifies ${notified} ${notified === 1 ? 'person' : 'people'}` : ''}</span>
          <Button className={m.post} size="sm" disabled={!value.text.trim()} onClick={post}><span className={m.inline}>Reply <ArrowUp size={iconSize.sm} aria-hidden="true" /></span></Button>
        </>}
      />
    </Scene>
  )
}

const balance = 315000
function MoneyDemo() {
  const [amount, setAmount] = useState<number | null>(45000)
  const [currency, setCurrency] = useState('USD')
  const [sent, setSent] = useState('')
  const total = amount ? new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount / (currency === 'JPY' ? 1 : 100)) : ''
  const [status, pay] = useSimulatedAction(() => setSent(`${total} sent to Lena Ortiz`))
  return (
    <Scene width={m.w520} note="Sample payment. No money moves.">
      <Surface width="xl" className={m.card}>
        <Head lead={<Avatar name="Lena Ortiz" src={v2Avatar('Lena Ortiz')} size="lg" />} title="Pay Lena Ortiz" detail="Design retainer for October" />
        <MoneyInput label="Amount" value={amount} onValueChange={(next) => { setAmount(next); setSent('') }} currency={currency} onCurrencyChange={(next) => { setCurrency(next); setSent('') }} min={100} max={balance} quickAdd={[50, 100, 500]} currencies={['USD', 'EUR', 'GBP', 'JPY']} />
        <Foot>
          <span className={m.balance} role="status">{sent || <>Balance <strong>$3,150.00</strong></>}</span>
          <span data-push=""><Button status={status} successLabel="Sent" disabled={!amount || amount < 100} onClick={pay}>{total ? `Pay ${total}` : 'Pay'}</Button></span>
        </Foot>
      </Surface>
    </Scene>
  )
}

const statusItems = [
  {
    label: 'Open', options: [
      { value: 'new', label: 'New', icon: <CircleDashed size={iconSize.md} aria-hidden="true" /> },
      { value: 'progress', label: 'In progress', icon: <CircleDot size={iconSize.md} aria-hidden="true" /> },
    ],
  },
  {
    label: 'Closed', options: [
      { value: 'resolved', label: 'Resolved', icon: <CheckCircle2 size={iconSize.md} aria-hidden="true" /> },
      { value: 'duplicate', label: 'Duplicate', icon: <Copy size={iconSize.md} aria-hidden="true" /> },
      { value: 'wontfix', label: 'Not planned', icon: <CircleSlash size={iconSize.md} aria-hidden="true" /> },
    ],
  },
]
const person = (name: string, open: number) => ({ value: name, label: name, icon: dot(name), meta: `${open} open` })
const assigneeItems = [
  { label: 'Support', options: [person('Priya Nair', 6), person('Noor Haddad', 2)] },
  { label: 'Engineering', options: [person('Tom Becker', 3), person('Daniel Kim', 5)] },
]
const priorityItems = [
  { value: 'urgent', label: 'Urgent', icon: <SignalHigh size={iconSize.md} aria-hidden="true" />, meta: '4 h' },
  { value: 'high', label: 'High', icon: <SignalHigh size={iconSize.md} aria-hidden="true" />, meta: '1 day' },
  { value: 'medium', label: 'Medium', icon: <SignalMedium size={iconSize.md} aria-hidden="true" />, meta: '3 days' },
  { value: 'low', label: 'Low', icon: <SignalLow size={iconSize.md} aria-hidden="true" />, meta: '1 week' },
]
const ticketRows = [
  { label: 'Status', start: 'progress', items: statusItems, searchable: false },
  { label: 'Assignee', start: 'Tom Becker', items: assigneeItems, searchable: true },
  { label: 'Priority', start: 'high', items: priorityItems, searchable: false },
]
function MorphDemo() {
  const [changed, setChanged] = useState('Updated 20 minutes ago by Priya Nair')
  return (
    <Scene note="Sample ticket. Changes are not saved.">
      <Surface width="xl" className={m.card}>
        <Head title="Refund retries fail" detail="Ticket SUP-214" />
        <div className={m.propertyRows}>
          {ticketRows.map((r) => (
            <div key={r.label} className={m.line}><span>{r.label}</span><MorphSelect label={r.label} hideLabel align="end" searchable={r.searchable} searchPlaceholder={r.searchable ? 'Find a teammate' : undefined} items={r.items} defaultValue={r.start} onValueChange={(_, option) => setChanged(`You set ${r.label.toLowerCase()} to ${option.label}`)} /></div>
          ))}
        </div>
        <p className={m.caption} role="status">{changed}</p>
      </Surface>
    </Scene>
  )
}

const webhookEvents = ['Invoice paid', 'Invoice failed', 'Refund issued', 'Member invited', 'Member removed', 'Deploy succeeded', 'Deploy failed', 'API key rotated']
/** Sample deliveries a day for each event, so the line under the field follows the selection. */
const perDay: Record<string, number> = { 'Invoice paid': 140, 'Invoice failed': 12, 'Refund issued': 8, 'Member invited': 21, 'Member removed': 4, 'Deploy succeeded': 63, 'Deploy failed': 7, 'API key rotated': 2 }

function MultiSelectDemo() {
  const [events, setEvents] = useState(['Invoice paid', 'Invoice failed', 'Refund issued'])
  const [status, save] = useSimulatedAction()
  const count = events.reduce((sum, event) => sum + (perDay[event] ?? 0), 0)
  return (
    <Scene width={m.w520} note="Sample endpoint. Nothing is delivered.">
      <Surface width="xl" className={cx(m.card, m.roomy)}>
        <Head title="Webhook endpoint" detail="https://api.example.com/hooks/billing" />
        <MultiSelect
          label="Events to send" options={webhookEvents.map((event) => ({ value: event, label: event }))} value={events}
          onValueChange={setEvents} placeholder="Choose events"
          error={events.length ? undefined : 'Pick at least one event'}
          description={`About ${count} deliveries a day`}
        />
        <Button status={status} successLabel="Saved" disabled={!events.length} onClick={save}>Save endpoint</Button>
      </Surface>
    </Scene>
  )
}

const seatPrice = 12
const minuteBlock = 5
function NumberDemo() {
  const [seats, setSeats] = useState(8)
  const [minutes, setMinutes] = useState(2000)
  const [status, update] = useSimulatedAction()
  const total = seats * seatPrice + (minutes / 1000) * minuteBlock
  return (
    <Scene note="Sample plan. No payment is taken.">
      <Surface width="xl" className={m.card}>
        <Head title="Change your plan" detail="Billed monthly. Takes effect today." />
        <div className={m.fill}>
          <NumberField label="Seats" size="lg" value={seats} onValueChange={setSeats} min={1} max={25} suffix={(n) => (n === 1 ? ' seat' : ' seats')} scrub description={`${usd(seatPrice)} per seat each month`} />
          <NumberField label="Build minutes" size="lg" value={minutes} onValueChange={setMinutes} min={0} max={10000} step={500} largeStep={2000} description={`${usd(minuteBlock)} per 1,000 minutes`} />
        </div>
        <Foot>
          <span className={m.total}><span className={m.caption}>Due monthly</span><AnimatedCounter value={total} prefix="$" decimals={2} /></span>
          <span data-push=""><Button status={status} successLabel="Updated" onClick={update}>Update plan</Button></span>
        </Foot>
      </Surface>
    </Scene>
  )
}

function PasswordFieldDemo() {
  const [password, setPassword] = useState('maple-river-9041')
  const [error, setError] = useState('')
  const [status, signIn] = useSimulatedAction()
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (password.length < 8) setError('That password does not match this account')
    else signIn()
  }
  return (
    <Scene width={m.w380} note="Sample sign in. Nothing is checked or sent.">
      <Surface width="xl" className={m.card}>
        <Head title="Sign in" detail="daniel.kim@example.com" />
        <form className={m.fill} onSubmit={submit} noValidate>
          <PasswordField label="Password" value={password} autoComplete="current-password" error={error || undefined} onChange={(e) => { setPassword(e.target.value); setError('') }} />
          <Button type="submit" status={status} successLabel="Signed in">Sign in</Button>
        </form>
      </Surface>
    </Scene>
  )
}

/** Fixed examples, so the preview behaves the same on every visit. A product would generate these. */
const suggestions = ['Quartz-Meadow-Lantern-58', 'Copper.Harbor.Signal-73', 'Violet!Anchor!Pine!26']
function PasswordDemo() {
  const [value, setValue] = useState('')
  const [level, setLevel] = useState(0)
  const next = useRef(0)
  const [status, update] = useSimulatedAction()
  return (
    <Scene width={m.w380} note="Sample form. Suggestions are fixed examples and nothing is saved.">
      <Surface width="xl" className={m.card}>
        <Head title="Change password" detail="You stay signed in on this device." />
        <PasswordStrength label="New password" value={value} onValueChange={(v, strength: PasswordStrengthResult) => { setValue(v); setLevel(strength.level) }} suggest={() => suggestions[next.current++ % suggestions.length]!} />
        <Button status={status} successLabel="Password updated" disabled={level < 3} onClick={update}>Update password</Button>
      </Surface>
    </Scene>
  )
}

function PhoneDemo() {
  const [phone, setPhone] = useState({ value: '', valid: false })
  const [sent, setSent] = useState('')
  const [status, send] = useSimulatedAction(() => setSent(formatPhoneNumber(phone.value)))
  return (
    <Scene width={m.w380} note="Sample verification. No text is sent.">
      <Surface width="xl" className={cx(m.card, m.roomy)}>
        <Head title="Add a recovery phone" detail="Used only if you lose your authenticator." />
        <PhoneInput label="Phone number" onValueChange={(value, details) => { setPhone({ value, valid: details.valid }); setSent('') }} />
        <Button status={status} successLabel="Code sent" disabled={!phone.valid} onClick={send}>{sent ? 'Send again' : 'Text me a code'}</Button>
        <p className={cx(m.caption, m.sent)} role="status">{sent ? `Simulated code sent to ${sent}` : ''}</p>
      </Surface>
    </Scene>
  )
}

const databases = [
  { value: 'hobby', label: 'Hobby', description: '1 GB storage, pauses when idle', price: 0 },
  { value: 'starter', label: 'Starter', description: '10 GB storage, daily backups', price: 19 },
  { value: 'growth', label: 'Growth', description: '50 GB storage, hourly backups', price: 49 },
  { value: 'dedicated', label: 'Dedicated', description: '200 GB storage', price: 199, disabledReason: 'Not offered in Frankfurt' },
]
function RadioCardsDemo() {
  const [size, setSize] = useState('starter')
  const [layout, setLayout] = useState('Grid')
  const price = databases.find((d) => d.value === size)?.price ?? 0
  return (
    <Scene width={m.w520} note="Sample project. Nothing is provisioned or charged." states={['Grid', 'List']} state={layout} onState={setLayout}>
      <Head title={<span id="database-size">Database size</span>} detail="Frankfurt region. You can resize later." />
      <RadioCards aria-labelledby="database-size" layout={layout === 'Grid' ? 'grid' : 'list'} value={size} onValueChange={setSize} options={databases.map((d) => ({
        value: d.value, label: d.label, description: d.description, disabled: Boolean(d.disabledReason), disabledReason: d.disabledReason,
        meta: <>${d.price}<span className={m.per}> /month</span></>,
      }))} />
      <div className={m.summary} role="status"><span>Project total</span><span className={m.summaryValue}><AnimatedCounter value={20 + price} prefix="$" suffix=" /month" /></span></div>
    </Scene>
  )
}

function RadioGroupDemo() {
  const [access, setAccess] = useState('team')
  const [state, setState] = useState('Ready')
  return (
    <Scene note="Sample dashboard. Nothing is shared." states={['Ready', 'Error', 'Disabled']} state={state} onState={setState}>
      <RadioGroup label="Who can open Revenue overview" value={access} onValueChange={(next) => { setAccess(next); setState('Ready') }} disabled={state === 'Disabled'} invalid={state === 'Error'}
        description={state === 'Error' ? 'Your admin turned this choice off. Pick another.' : 'Changes apply as soon as you choose.'}
        options={[
          { value: 'private', label: 'Only me', description: 'Hidden from search and lists', meta: '1 person' },
          { value: 'team', label: 'Finance team', description: 'Members can view and comment', meta: '12 people' },
          { value: 'workspace', label: 'Whole workspace', description: 'Everyone can view', meta: '86 people' },
        ]} />
    </Scene>
  )
}

export const inputDemosB: Record<string, ComponentType> = {
  'inline-edit': InlineEditDemo,
  input: InputDemo,
  'mention-input': MentionDemo,
  'money-input': MoneyDemo,
  'morph-select': MorphDemo,
  'multi-select': MultiSelectDemo,
  'number-field': NumberDemo,
  'password-field': PasswordFieldDemo,
  'password-strength': PasswordDemo,
  'phone-input': PhoneDemo,
  'radio-cards': RadioCardsDemo,
  'radio-group': RadioGroupDemo,
}
