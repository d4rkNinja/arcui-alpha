/** Demos for the input components inline-edit to radio-group, laid out like the reference previews. */
import { iconSize } from '../design-system/tokens/tokens'
import { useRef, useState, type ComponentType } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUp, AtSign, CircleDashed, Hash, Package, Search, SignalHigh, Store, Truck, WandSparkles, Zap } from 'lucide-react'
import { enter } from '../design-system/motion/presets'
import { cx } from '../utilities/cx'
import { Button } from '../components/actions/button/button'
import { InlineEdit } from '../components/inputs/inline-edit/inline-edit'
import { Input } from '../components/inputs/input/input'
import { MentionInput, type MentionInputHandle, type MentionValue } from '../components/inputs/mention-input/mention-input'
import { MoneyInput } from '../components/inputs/money-input/money-input'
import { MorphSelect } from '../components/inputs/morph-select/morph-select'
import { MultiSelect } from '../components/inputs/multi-select/multi-select'
import { NumberField } from '../components/inputs/number-field/number-field'
import { PasswordField } from '../components/inputs/password-field/password-field'
import { PasswordStrength } from '../components/inputs/password-strength/password-strength'
import { PhoneInput } from '../components/inputs/phone-input/phone-input'
import { RadioCards } from '../components/inputs/radio-cards/radio-cards'
import { RadioGroup } from '../components/inputs/radio-group/radio-group'
import { Switch } from '../components/inputs/switch/switch'
import { v2Avatar } from '../utilities/arc/v2-avatars'
import { Column, Muted, Surface, Title } from './stage'
import s from './stage.module.css'
import m from './demo-inputs-b.module.css'

const later = (ms = 900) => new Promise<void>((resolve) => setTimeout(resolve, ms))
const usd = (n: number) => `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
const dot = (name: string) => <img className={m.dot} src={v2Avatar(name)} alt="" draggable={false} />

function InlineEditDemo() {
  const [name, setName] = useState('Atlas web app')
  const [note, setNote] = useState('Field notes that sync when you reconnect.')
  const [fail, setFail] = useState(false)
  const save = (set: (v: string) => void) => (next: string) => later(900).then(() => {
    if (fail) throw new Error('Could not save')
    set(next)
  })
  return (
    <Surface className={cx(m.w440, m.card, m.cardEdit)}>
      <div className={m.group}>
        <Muted>Project name</Muted>
        <InlineEdit label="Project name" value={name} onSave={save(setName)} />
      </div>
      <div className={m.group}>
        <Muted>Description</Muted>
        <InlineEdit label="Description" value={note} multiline variant="body" as="p" onSave={save(setNote)} />
      </div>
      <div className={cx(m.group, m.rule)}>
        <Switch label="Fail the next save" checked={fail} onCheckedChange={setFail} />
        <p className={m.caption}>Edited by Emma Collins</p>
      </div>
    </Surface>
  )
}

function InputDemo() {
  const [v, set] = useState('Arc launch')
  const [query, setQuery] = useState('')
  return (
    <Column className={m.w540}>
      <Input label="Project name" value={v} onChange={(e) => set(e.target.value)} maxLength={32} showCount clearable success={v.trim().length > 3} description="Shown to teammates." error={v.trim() ? undefined : 'Enter a project name'} />
      <Input label="Find a project" leading={<Search size={iconSize.sm} aria-hidden="true" />} placeholder="Name or owner" value={query} onChange={(e) => setQuery(e.target.value)} clearable />
      <Input label="Monthly budget" leading="$" trailing="USD" inputMode="numeric" defaultValue="4,200" />
    </Column>
  )
}

const mentionPeople = [
  { id: 'emma', name: 'Emma Collins', role: 'Design', avatar: v2Avatar('Emma Collins') },
  { id: 'marcus', name: 'Marcus Johnson', role: 'Engineering', avatar: v2Avatar('Marcus Johnson') },
  { id: 'ava', name: 'Ava Mitchell', role: 'Product', avatar: v2Avatar('Ava Mitchell') },
]
function MentionDemo() {
  const ref = useRef<MentionInputHandle>(null)
  const [value, setValue] = useState<MentionValue>({ text: '', mentions: [] })
  const [posts, setPosts] = useState<string[]>([])
  const post = () => {
    if (!value.text.trim()) return
    setPosts([value.text, ...posts].slice(0, 3))
    setValue({ text: '', mentions: [] })
  }
  return (
    <Column className={m.w520}>
      <Surface className={cx(m.w520, m.tight)}>
        <MentionInput ref={ref} aria-label="Write an update" placeholder="Write an update..." value={value} onChange={setValue} onSubmit={post} submitOnEnter people={mentionPeople} channels={[{ id: 'design', name: 'design', members: 12 }, { id: 'launch', name: 'launch', members: 8 }]} />
        <div className={m.toolbar}>
          <Button size="sm" variant="ghost" iconOnly aria-label="Mention a person" onClick={() => ref.current?.openSuggestions('person')}><AtSign size={iconSize.md} /></Button>
          <Button size="sm" variant="ghost" iconOnly aria-label="Mention a channel" onClick={() => ref.current?.openSuggestions('channel')}><Hash size={iconSize.md} /></Button>
          <Button className={m.post} size="sm" disabled={!value.text.trim()} onClick={post}><span className={m.postLabel}>Post <ArrowUp size={iconSize.sm} aria-hidden="true" /></span></Button>
        </div>
      </Surface>
      <div className={m.posts}>
        <AnimatePresence initial={false}>
          {posts.map((p, i) => <motion.p key={`${posts.length - i}-${p}`} layout="position" {...enter} className={s.item}>{p}</motion.p>)}
        </AnimatePresence>
      </div>
    </Column>
  )
}

function MoneyDemo() {
  const [amount, setAmount] = useState<number | null>(6000)
  const [paid, setPaid] = useState(false)
  return (
    <Surface className={cx(m.w460, m.card, m.cardMoney)}>
      <div className={m.head}>
        <img className={m.avatar} src={v2Avatar('Jasmine Brooks')} alt="" draggable={false} />
        <Title detail="Simulated transfer">Pay Jasmine Brooks</Title>
      </div>
      <MoneyInput label="Amount" value={amount} onValueChange={(v) => { setAmount(v); setPaid(false) }} min={100} max={248000} quickAdd={[10, 50, 100]} currencies={['USD', 'EUR', 'GBP', 'JPY']} />
      <div className={m.payRow}>
        <span className={m.balance}>Balance <strong>$2,480.00</strong></span>
        <Button className={m.pay} disabled={!amount || paid} onClick={() => setPaid(true)}>{paid ? 'Sent' : `Pay $${((amount ?? 0) / 100).toFixed(2)}`}</Button>
      </div>
    </Surface>
  )
}

const assignees = ['Emma Collins', 'Marcus Johnson', 'Ava Mitchell', 'Sofia Ramirez', 'Daniel Kim'].map((n) => ({ value: n, label: n, icon: dot(n) }))
const issueRows = [
  { label: 'Status', start: 'progress', items: [{ value: 'todo', label: 'Todo', icon: <CircleDashed size={iconSize.md} /> }, { value: 'progress', label: 'In progress', icon: <CircleDashed size={iconSize.md} /> }, { value: 'review', label: 'In review', icon: <CircleDashed size={iconSize.md} /> }, { value: 'done', label: 'Done', icon: <CircleDashed size={iconSize.md} /> }] },
  { label: 'Assignee', start: 'Marcus Johnson', items: assignees },
  { label: 'Priority', start: 'high', items: [{ value: 'urgent', label: 'Urgent', icon: <SignalHigh size={iconSize.md} /> }, { value: 'high', label: 'High', icon: <SignalHigh size={iconSize.md} /> }, { value: 'medium', label: 'Medium', icon: <SignalHigh size={iconSize.md} /> }, { value: 'low', label: 'Low', icon: <SignalHigh size={iconSize.md} /> }] },
]
function MorphDemo() {
  return (
    <Surface className={cx(m.w560, m.card, m.morphCard)}>
      <div className={m.issue}>Checkout stalls in Safari</div>
      {issueRows.map((r) => (
        <div key={r.label} className={m.line}><span>{r.label}</span><MorphSelect label={r.label} hideLabel align="end" items={r.items} defaultValue={r.start} /></div>
      ))}
      <div className={m.foot}><p className={m.caption}>Emma Collins opened this issue</p></div>
    </Surface>
  )
}

const focusAreas = ['Typography', 'Color', 'Motion', 'Accessibility', 'Layout', 'Components', 'Icons', 'Research']

function NumberDemo() {
  const [seats, setSeats] = useState(8)
  return (
    <Column className={m.w232}>
      <NumberField label="Seats" value={seats} onValueChange={setSeats} min={1} max={50} suffix=" seats" scrub description={`${usd(seats * 12.5)} per month`} />
      <NumberField label="Guest passes" size="sm" defaultValue={1} min={0} max={3} description="$4 each · Up to 3" />
    </Column>
  )
}

function PasswordDemo() {
  const [value, setValue] = useState('')
  const [saved, setSaved] = useState(false)
  return (
    <Column className={m.w360}>
      <PasswordStrength label="New password" value={value} onValueChange={(v) => { setValue(v); setSaved(false) }} />
      <div className={m.actions}>
        <Button variant="secondary" onClick={() => { setValue('Harbor-Violet-Cedar-42'); setSaved(false) }}><span className={m.suggest}><WandSparkles size={iconSize.md} aria-hidden="true" />Suggest</span></Button>
        <Button className={m.save} onClick={() => setSaved(value.length >= 12)}>{saved ? 'Saved' : 'Save'}</Button>
      </div>
    </Column>
  )
}

function PhoneDemo() {
  const [valid, setValid] = useState(false)
  const [sent, setSent] = useState(false)
  return (
    <Column className={m.w380}>
      <PhoneInput label="Mobile number" description="Demo only. No text will be sent." onValueChange={(_, d) => { setValid(d.valid); setSent(false) }} />
      <Button disabled={!valid} onClick={() => setSent(true)}>{sent ? 'Code sent (simulated)' : 'Send code'}</Button>
    </Column>
  )
}

function RadioCardsDemo() {
  return (
    <Column className={m.w480}>
      <span id="delivery-method" className={m.heading}>Delivery method</span>
      <RadioCards aria-labelledby="delivery-method" layout="grid" defaultValue="standard" options={[
        { value: 'standard', label: 'Standard', description: '5–7 business days', meta: 'Free', icon: <Package size={iconSize.md} /> },
        { value: 'express', label: 'Express', description: '2 business days', meta: '$12', icon: <Truck size={iconSize.md} /> },
        { value: 'overnight', label: 'Overnight', description: 'Tomorrow by 10 am', meta: '$29', icon: <Zap size={iconSize.md} /> },
        { value: 'pickup', label: 'Pickup', description: 'Unavailable nearby', meta: 'Free', icon: <Store size={iconSize.md} />, disabled: true },
      ]} />
    </Column>
  )
}

function RadioGroupDemo() {
  const [v, set] = useState('focused')
  return (
    <Column className={m.w380}>
      <RadioGroup label="Review mode" value={v} onValueChange={set} options={[{ value: 'focused', label: 'Focused', description: 'One reviewer at a time', meta: '1 seat' }, { value: 'open', label: 'Open', description: 'Everyone comments together', meta: '8 seats' }, { value: 'async', label: 'Async review', description: 'Reviewers respond in their own time', meta: 'No limit' }]} />
    </Column>
  )
}

export const inputDemosB: Record<string, ComponentType> = {
  'inline-edit': InlineEditDemo,
  input: InputDemo,
  'mention-input': MentionDemo,
  'money-input': MoneyDemo,
  'morph-select': MorphDemo,
  'multi-select': () => <Column className={m.w540}><MultiSelect label="Focus areas" options={focusAreas.map((t) => ({ value: t, label: t }))} defaultValue={['Motion']} /></Column>,
  'number-field': NumberDemo,
  'password-field': () => <Column className={m.w218}><PasswordField label="Access key" defaultValue="sample-access-key-1" /></Column>,
  'password-strength': PasswordDemo,
  'phone-input': PhoneDemo,
  'radio-cards': RadioCardsDemo,
  'radio-group': RadioGroupDemo,
}
