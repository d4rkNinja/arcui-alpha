/** Demos for the input components inline-edit to radio-group, each composed as a small scene from a product. */
import { iconSize } from '../design-system/tokens/tokens'
import { useRef, useState, type ComponentType, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUp, AtSign, CheckCircle2, CircleDashed, CircleDot, Eye, FileText, Hash, Newspaper, Package, ShieldCheck, SignalHigh, SignalLow, SignalMedium, Store, Truck, WandSparkles, Zap } from 'lucide-react'
import { enter } from '../design-system/motion/presets'
import { cx } from '../utilities/cx'
import { Button } from '../components/actions/button/button'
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
import { PhoneInput } from '../components/inputs/phone-input/phone-input'
import { RadioCards } from '../components/inputs/radio-cards/radio-cards'
import { RadioGroup } from '../components/inputs/radio-group/radio-group'
import { Switch } from '../components/inputs/switch/switch'
import { v2Avatar } from '../utilities/arc/v2-avatars'
import { Center, Foot, Meta, Muted, Surface, Title, Window } from './stage'
import m from './demo-inputs-b.module.css'

const later = (ms = 900) => new Promise<void>((resolve) => setTimeout(resolve, ms))
const usd = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const dot = (name: string) => <img className={m.dot} src={v2Avatar(name)} alt="" draggable={false} />

type Status = 'idle' | 'loading' | 'success'
/** Runs a simulated action: loading, a beat of success, then back to idle. */
const useSimulatedAction = () => {
  const [status, setStatus] = useState<Status>('idle')
  const run = () => {
    if (status !== 'idle') return
    setStatus('loading')
    void later(1100).then(() => setStatus('success')).then(() => later(1700)).then(() => setStatus('idle'))
  }
  return [status, run] as const
}

function InlineEditDemo() {
  const [name, setName] = useState('Atlas web app')
  const [note, setNote] = useState('Field notes that sync when you reconnect.')
  const [fail, setFail] = useState(false)
  const save = (set: (v: string) => void) => (next: string) => later(900).then(() => {
    if (fail) throw new Error('Could not save')
    set(next)
  })
  return (
    <Center width="xl">
      <Surface className={m.w440}>
        <div className={m.panelHead}>
          <Avatar name="Atlas web app" shape="square" size="md" />
          <Title>Project settings</Title>
        </div>
        <div className={m.group}>
          <Muted>Name</Muted>
          <InlineEdit label="Project name" value={name} onSave={save(setName)} />
        </div>
        <div className={m.group}>
          <Muted>Description</Muted>
          <InlineEdit label="Description" value={note} multiline variant="body" as="p" onSave={save(setNote)} />
        </div>
        <Foot>
          <Meta><img className={m.dot} src={v2Avatar('Emma Collins')} alt="" draggable={false} /> Edited by Emma Collins</Meta>
        </Foot>
      </Surface>
      <Switch label="Fail the next save" checked={fail} onCheckedChange={setFail} />
      <Muted>Sample project. Saving is simulated.</Muted>
    </Center>
  )
}

function InputDemo() {
  const [name, setName] = useState('Arc launch')
  const [status, create] = useSimulatedAction()
  const valid = name.trim().length > 3
  return (
    <Center width="xl">
      <Window title="New project" className={m.w520}>
        <Input
          label="Project name" value={name} maxLength={32} showCount clearable
          success={valid} description="Shown to teammates."
          error={name.trim() ? undefined : 'Enter a project name'}
          onChange={(e) => setName(e.target.value)}
        />
        <Input label="Monthly budget" leading="$" trailing="USD" inputMode="numeric" defaultValue="4,200" description="Optional." />
        <Foot>
          <Button status={status} successLabel="Created" disabled={!valid} onClick={create}>Create project</Button>
          <Button variant="ghost">Cancel</Button>
        </Foot>
      </Window>
      <Muted>Sample form. Nothing is created.</Muted>
    </Center>
  )
}

const mentionPeople = [
  { id: 'emma', name: 'Emma Collins', role: 'Design', avatar: v2Avatar('Emma Collins') },
  { id: 'marcus', name: 'Marcus Johnson', role: 'Engineering', avatar: v2Avatar('Marcus Johnson') },
  { id: 'ava', name: 'Ava Mitchell', role: 'Product', avatar: v2Avatar('Ava Mitchell') },
]

type Comment = { id: string; name: string; time: string; value: MentionValue }
/** Builds a mention value from plain text; `marks` lists each mention label in order of appearance. */
const say = (text: string, marks: { kind: 'person' | 'channel'; id: string; label: string }[]): Comment['value'] => {
  let from = 0
  const mentions = marks.map((mark) => {
    const start = text.indexOf(`@${mark.label}`, from)
    const at = start >= 0 ? start : text.indexOf(`#${mark.label}`, from)
    from = at + mark.label.length + 1
    return { kind: mark.kind, id: mark.id, label: mark.label, start: at, end: at + mark.label.length + 1 }
  }).filter((mark) => mark.start >= 0)
  return { text, mentions }
}

const seedComments: Comment[] = [
  { id: 'seed-1', name: 'Marcus Johnson', time: '2 hours ago', value: say('Empty states are in. @Ava Mitchell can you check the copy before Thursday?', [{ kind: 'person', id: 'ava', label: 'Ava Mitchell' }]) },
  { id: 'seed-2', name: 'Ava Mitchell', time: '1 hour ago', value: say('On it. Posting the shorter version to #launch once the hero is final.', [{ kind: 'channel', id: 'launch', label: 'launch' }]) },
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
  const post = () => {
    if (!value.text.trim()) return
    counter.current += 1
    setPosts([{ id: `post-${counter.current}`, name: 'Emma Collins', time: 'Just now', value }, ...posts].slice(0, 4))
    setValue({ text: '', mentions: [] })
  }
  return (
    <Center width="xl">
      <Window title="Homepage refresh" className={m.w560}>
        <ul className={m.thread}>
          <AnimatePresence initial={false}>
            {posts.map((comment) => (
              <motion.li key={comment.id} layout="position" {...enter} className={m.comment}>
                <Avatar name={comment.name} src={v2Avatar(comment.name)} size="sm" />
                <div className={m.commentBody}>
                  <span className={m.commentHead}><strong>{comment.name}</strong><span>{comment.time}</span></span>
                  <CommentBody value={comment.value} />
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        <div className={m.composer}>
          <MentionInput ref={ref} aria-label="Write a reply" placeholder="Write a reply..." value={value} onChange={setValue} onSubmit={post} submitOnEnter people={mentionPeople} channels={[{ id: 'design', name: 'design', members: 12 }, { id: 'launch', name: 'launch', members: 8 }]} />
          <div className={m.toolbar}>
            <Button size="sm" variant="ghost" iconOnly aria-label="Mention a person" onClick={() => ref.current?.openSuggestions('person')}><AtSign size={iconSize.md} aria-hidden="true" /></Button>
            <Button size="sm" variant="ghost" iconOnly aria-label="Mention a channel" onClick={() => ref.current?.openSuggestions('channel')}><Hash size={iconSize.md} aria-hidden="true" /></Button>
            <Button className={m.post} size="sm" disabled={!value.text.trim()} onClick={post}><span className={m.postLabel}>Post <ArrowUp size={iconSize.sm} aria-hidden="true" /></span></Button>
          </div>
        </div>
      </Window>
      <Muted>Sample thread. Replies stay on this page.</Muted>
    </Center>
  )
}

function MoneyDemo() {
  const [amount, setAmount] = useState<number | null>(6000)
  const [status, setStatus] = useState<Status>('idle')
  const pay = () => {
    setStatus('loading')
    void later(1100).then(() => setStatus('success')).then(() => later(1700)).then(() => setStatus('idle'))
  }
  return (
    <Center width="xl">
      <Surface className={cx(m.w460, m.card)}>
        <div className={m.panelHead}>
          <Avatar name="Jasmine Brooks" src={v2Avatar('Jasmine Brooks')} size="md" />
          <Title detail="Bakeshop team">Pay Jasmine Brooks</Title>
        </div>
        <MoneyInput label="Amount" value={amount} onValueChange={(v) => { setAmount(v); setStatus('idle') }} min={100} max={248000} quickAdd={[10, 50, 100]} currencies={['USD', 'EUR', 'GBP', 'JPY']} />
        <Foot>
          <span className={m.balance}>Balance <strong>$2,480.00</strong></span>
          <span data-push=""><Button status={status} successLabel="Sent" disabled={!amount} onClick={pay}>Pay {amount ? `$${(amount / 100).toFixed(2)}` : ''}</Button></span>
        </Foot>
      </Surface>
      <Muted>Sample transfer. No money moves.</Muted>
    </Center>
  )
}

const assignees = ['Emma Collins', 'Marcus Johnson', 'Ava Mitchell', 'Sofia Ramirez', 'Daniel Kim'].map((n) => ({ value: n, label: n, icon: dot(n) }))
const issueRows = [
  {
    label: 'Status', start: 'progress', items: [
      { value: 'todo', label: 'Todo', icon: <CircleDashed size={iconSize.md} aria-hidden="true" /> },
      { value: 'progress', label: 'In progress', icon: <CircleDot size={iconSize.md} aria-hidden="true" /> },
      { value: 'review', label: 'In review', icon: <Eye size={iconSize.md} aria-hidden="true" /> },
      { value: 'done', label: 'Done', icon: <CheckCircle2 size={iconSize.md} aria-hidden="true" /> },
    ],
  },
  { label: 'Assignee', start: 'Marcus Johnson', items: assignees },
  {
    label: 'Priority', start: 'high', items: [
      { value: 'urgent', label: 'Urgent', icon: <SignalHigh size={iconSize.md} aria-hidden="true" /> },
      { value: 'high', label: 'High', icon: <SignalHigh size={iconSize.md} aria-hidden="true" /> },
      { value: 'medium', label: 'Medium', icon: <SignalMedium size={iconSize.md} aria-hidden="true" /> },
      { value: 'low', label: 'Low', icon: <SignalLow size={iconSize.md} aria-hidden="true" /> },
    ],
  },
]
function MorphDemo() {
  return (
    <Center width="xl">
      <Surface className={cx(m.w520, m.card)}>
        <div className={m.issueHead}>
          <span className={m.issueKey}>ENG-142</span>
          <h2 className={m.issueTitle}>Checkout stalls in Safari</h2>
          <Meta><img className={m.dot} src={v2Avatar('Emma Collins')} alt="" draggable={false} /> Opened by Emma Collins</Meta>
        </div>
        <div className={m.propertyRows}>
          {issueRows.map((r) => (
            <div key={r.label} className={m.line}><span>{r.label}</span><MorphSelect label={r.label} hideLabel align="end" items={r.items} defaultValue={r.start} /></div>
          ))}
        </div>
      </Surface>
      <Muted>Sample issue. Changes are not saved.</Muted>
    </Center>
  )
}

const focusAreas = ['Typography', 'Color', 'Motion', 'Accessibility', 'Layout', 'Components', 'Icons', 'Research']
/** Sample article counts per topic, so the digest line reacts honestly to the selection. */
const perTopic: Record<string, number> = { Typography: 3, Color: 2, Motion: 4, Accessibility: 2, Layout: 3, Components: 5, Icons: 1, Research: 2 }

function MultiSelectDemo() {
  const [topics, setTopics] = useState(['Motion', 'Typography', 'Accessibility'])
  const [status, save] = useSimulatedAction()
  const count = topics.reduce((sum, topic) => sum + (perTopic[topic] ?? 0), 0)
  return (
    <Center width="xl">
      <Surface className={cx(m.w480, m.card)}>
        <Title detail="Once a week, in your inbox">Design digest</Title>
        <MultiSelect label="Topics" options={focusAreas.map((t) => ({ value: t, label: t }))} value={topics} onValueChange={setTopics} description="Articles, guides and videos. Choose as many as you like." />
        <Meta><Newspaper size={iconSize.sm} aria-hidden="true" /> {topics.length ? `${count} articles in this week's sample issue` : 'Pick a topic to fill the digest'}</Meta>
        <Foot>
          <Button status={status} successLabel="Saved" disabled={!topics.length} onClick={save}>Save topics</Button>
        </Foot>
      </Surface>
      <Muted>Sample preferences. Nothing is subscribed.</Muted>
    </Center>
  )
}

function NumberDemo() {
  const [seats, setSeats] = useState(8)
  const [passes, setPasses] = useState(1)
  const [status, update] = useSimulatedAction()
  return (
    <Center width="xl">
      <Surface className={cx(m.w460, m.card, m.fill)}>
        <Title detail="Team plan">Seats and passes</Title>
        <NumberField label="Seats" value={seats} onValueChange={setSeats} min={1} max={50} suffix=" seats" scrub description={`${usd(12.5)} each per month`} />
        <NumberField label="Guest passes" size="sm" value={passes} onValueChange={setPasses} min={0} max={3} description={`${usd(4)} each · Up to 3`} />
        <div className={m.invoice}>
          <div className={m.invoiceRow}><span>{seats} {seats === 1 ? 'seat' : 'seats'} × {usd(12.5)}</span><span>{usd(seats * 12.5)}</span></div>
          <div className={m.invoiceRow}><span>{passes} guest {passes === 1 ? 'pass' : 'passes'} × {usd(4)}</span><span>{usd(passes * 4)}</span></div>
          <div className={cx(m.invoiceRow, m.invoiceTotal)}><span>Due monthly</span><span>{usd(seats * 12.5 + passes * 4)}</span></div>
        </div>
        <Foot>
          <Button status={status} successLabel="Updated" onClick={update}>Update billing</Button>
        </Foot>
      </Surface>
      <Muted>Sample billing. No payment is taken.</Muted>
    </Center>
  )
}

function PasswordFieldDemo() {
  const [status, signIn] = useSimulatedAction()
  return (
    <Center width="xl">
      <Surface className={cx(m.w380, m.card)}>
        <Title detail="Sign in to the Atlas workspace">Welcome back</Title>
        <Input label="Email" type="email" defaultValue="emma@atlas.example" autoComplete="username" />
        <PasswordField label="Password" defaultValue="harbor-violet-cedar" autoComplete="current-password" />
        <Foot>
          <Button status={status} successLabel="Signed in" onClick={signIn}>Sign in</Button>
          <span data-push=""><Button variant="ghost">Forgot password</Button></span>
        </Foot>
      </Surface>
      <Muted>Sample sign in. Nothing is checked.</Muted>
    </Center>
  )
}

function PasswordDemo() {
  const [value, setValue] = useState('')
  const [level, setLevel] = useState(0)
  const [status, create] = useSimulatedAction()
  const strongEnough = level >= 3
  return (
    <Center width="xl">
      <Surface className={cx(m.w440, m.card)}>
        <Title detail="Join the Atlas workspace">Create your account</Title>
        <Input label="Email" type="email" placeholder="you@example.com" autoComplete="username" />
        <PasswordStrength label="New password" value={value} onValueChange={(v, strength: PasswordStrengthResult) => { setValue(v); setLevel(strength.level) }} />
        <Foot>
          <Button variant="secondary" onClick={() => { setValue('Harbor-Violet-Cedar-42'); setLevel(4) }}><span className={m.suggest}><WandSparkles size={iconSize.md} aria-hidden="true" />Suggest</span></Button>
          <span data-push=""><Button status={status} successLabel="Account created" disabled={!strongEnough} onClick={create}>Create account</Button></span>
        </Foot>
      </Surface>
      <Muted>Sample form. Nothing is submitted.</Muted>
    </Center>
  )
}

function PhoneDemo() {
  const [valid, setValid] = useState(false)
  const [status, setStatus] = useState<Status>('idle')
  const send = () => {
    setStatus('loading')
    void later(1100).then(() => setStatus('success')).then(() => later(1700)).then(() => setStatus('idle'))
  }
  return (
    <Center width="xl">
      <Surface className={cx(m.w440, m.card)}>
        <div className={m.panelHead}>
          <span className={m.iconTile} aria-hidden="true"><ShieldCheck size={iconSize.md} /></span>
          <Title detail="One-time codes by text message">Two-step verification</Title>
        </div>
        <PhoneInput label="Mobile number" description="We text a code when you sign in on a new device." onValueChange={(_, d) => { setValid(d.valid); setStatus('idle') }} />
        <Foot>
          <Button status={status} successLabel="Code sent" disabled={!valid} onClick={send}>Send code</Button>
        </Foot>
      </Surface>
      <Muted>Sample verification. No text is sent.</Muted>
    </Center>
  )
}

const shippingCost: Record<string, number> = { standard: 0, express: 12, overnight: 29, pickup: 0 }
function RadioCardsDemo() {
  const [method, setMethod] = useState('standard')
  const subtotal = 86
  const total = subtotal + (shippingCost[method] ?? 0)
  return (
    <Center width="xl">
      <Surface className={cx(m.w520, m.card)}>
        <Title detail="Order 1042 · 2 items">Checkout</Title>
        <div className={m.groupWide}>
          <span id="delivery-method" className={m.heading}>Delivery method</span>
          <RadioCards aria-labelledby="delivery-method" layout="grid" value={method} onValueChange={setMethod} options={[
            { value: 'standard', label: 'Standard', description: '5–7 business days', meta: 'Free', icon: <Package size={iconSize.md} aria-hidden="true" /> },
            { value: 'express', label: 'Express', description: '2 business days', meta: '$12', icon: <Truck size={iconSize.md} aria-hidden="true" /> },
            { value: 'overnight', label: 'Overnight', description: 'Tomorrow by 10 am', meta: '$29', icon: <Zap size={iconSize.md} aria-hidden="true" /> },
            { value: 'pickup', label: 'Pickup', description: 'Unavailable nearby', meta: 'Free', icon: <Store size={iconSize.md} aria-hidden="true" />, disabled: true },
          ]} />
        </div>
        <div className={m.invoice}>
          <div className={m.invoiceRow}><span>Subtotal</span><span>{usd(subtotal)}</span></div>
          <div className={m.invoiceRow}><span>Shipping</span><span>{shippingCost[method] ? usd(shippingCost[method]) : 'Free'}</span></div>
          <div className={cx(m.invoiceRow, m.invoiceTotal)}><span>Total</span><span>{usd(total)}</span></div>
        </div>
        <Foot>
          <span data-push=""><Button>Continue to payment</Button></span>
        </Foot>
      </Surface>
      <Muted>Sample checkout. Nothing is charged.</Muted>
    </Center>
  )
}

function RadioGroupDemo() {
  const [v, set] = useState('focused')
  const [status, start] = useSimulatedAction()
  return (
    <Center width="xl">
      <Surface className={cx(m.w480, m.card)}>
        <div className={m.panelHead}>
          <span className={m.iconTile} aria-hidden="true"><FileText size={iconSize.md} /></span>
          <Title detail="14 pages · Uploaded by Marcus Johnson">Q3 brand refresh.pdf</Title>
        </div>
        <RadioGroup label="Review mode" value={v} onValueChange={set} options={[{ value: 'focused', label: 'Focused', description: 'One reviewer at a time', meta: '1 seat' }, { value: 'open', label: 'Open', description: 'Everyone comments together', meta: '8 seats' }, { value: 'async', label: 'Async review', description: 'Reviewers respond in their own time', meta: 'No limit' }]} />
        <Foot>
          <Button status={status} successLabel="Review started" onClick={start}>Start review</Button>
        </Foot>
      </Surface>
      <Muted>Sample review. Nothing is shared.</Muted>
    </Center>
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
