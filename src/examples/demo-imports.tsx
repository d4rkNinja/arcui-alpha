/** Demos for the vendored input components. */
import { iconSize } from '../design-system/tokens/tokens'
import { useRef, useState, type ComponentType, type KeyboardEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { AlignCenter, AlignLeft, AlignRight, Bold, Code2, Eye, EyeOff, Italic, KeyRound, Megaphone, Package, Pencil, RefreshCw, Search, Store, Truck, Underline, Volume1, Volume2, X, Zap } from 'lucide-react'
import { enter } from '../design-system/motion/presets'
import { Button } from '../components/actions/button/button'
import { Avatar } from '../components/data-display/avatar/avatar'
import { BillingPrice, BillingToggle } from '../components/inputs/billing-toggle/billing-toggle'
import { Calendar } from '../components/inputs/calendar/calendar'
import { Checkbox } from '../components/inputs/checkbox/checkbox'
import { ChipGroup } from '../components/inputs/chip-group/chip-group'
import { ColorPicker } from '../components/inputs/color-picker/color-picker'
import { Combobox } from '../components/inputs/combobox/combobox'
import { DatePicker } from '../components/inputs/date-picker/date-picker'
import { DateRangePicker, type DateRange } from '../components/inputs/date-range-picker/date-range-picker'
import { ElasticSlider } from '../components/inputs/elastic-slider/elastic-slider'
import { ExpandingSearch } from '../components/inputs/expanding-search/expanding-search'
import { FileDropzone } from '../components/inputs/file-dropzone/file-dropzone'
import { FormField } from '../components/inputs/form-field/form-field'
import { InlineEdit } from '../components/inputs/inline-edit/inline-edit'
import { Input } from '../components/inputs/input/input'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupCopyButton, InputGroupInput, InputGroupKbd, InputGroupSelect } from '../components/inputs/input-group/input-group'
import { MentionInput, type MentionValue } from '../components/inputs/mention-input/mention-input'
import { MoneyInput } from '../components/inputs/money-input/money-input'
import { MorphSelect } from '../components/inputs/morph-select/morph-select'
import { MultiSelect } from '../components/inputs/multi-select/multi-select'
import { NumberField } from '../components/inputs/number-field/number-field'
import { PasswordField } from '../components/inputs/password-field/password-field'
import { PasswordStrength } from '../components/inputs/password-strength/password-strength'
import { PhoneInput } from '../components/inputs/phone-input/phone-input'
import { RadioCards } from '../components/inputs/radio-cards/radio-cards'
import { RadioGroup } from '../components/inputs/radio-group/radio-group'
import { RangeHistogramSlider } from '../components/inputs/range-histogram-slider/range-histogram-slider'
import { Rating } from '../components/inputs/rating/rating'
import { RichTextEditor } from '../components/inputs/rich-text-editor/rich-text-editor'
import { RulerSlider } from '../components/inputs/ruler-slider/ruler-slider'
import { ScrubInput } from '../components/inputs/scrub-input/scrub-input'
import { SearchField } from '../components/inputs/search-field/search-field'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { Select } from '../components/inputs/select/select'
import { ShortcutList, ShortcutRecorder } from '../components/inputs/shortcut-recorder/shortcut-recorder'
import { SignaturePad } from '../components/inputs/signature-pad/signature-pad'
import { Slider } from '../components/inputs/slider/slider'
import { Switch } from '../components/inputs/switch/switch'
import { TagInput } from '../components/inputs/tag-input/tag-input'
import { Textarea } from '../components/inputs/textarea/textarea'
import { TimePicker } from '../components/inputs/time-picker/time-picker'
import { ToggleGroup, ToggleGroupItem } from '../components/inputs/toggle-group/toggle-group'
import { v2Avatar } from '../utilities/arc/v2-avatars'
import { Center, Column, Muted, Row, Surface, Title } from './stage'
import s from './stage.module.css'
import d from './demo-imports.module.css'

const later = (ms = 900) => new Promise<void>((resolve) => setTimeout(resolve, ms))
const usd = (n: number) => `$${n.toLocaleString('en-US')}`
const person = (name: string) => <Avatar name={name} src={v2Avatar(name)} size="sm" />

function BillingDemo() {
  const [period, setPeriod] = useState('yearly')
  const yearly = period === 'yearly'
  return (
    <Surface>
      <Row between><Title>Plans</Title><BillingToggle value={period} onValueChange={setPeriod} /></Row>
      <ul className={s.list}>
        {([['Solo', 'Personal', 10], ['Team', 'Up to 20 seats', 20], ['Company', 'SSO and audit logs', 40]] as const).map(([name, note, price]) => (
          <li key={name} className={s.item}>
            <Title detail={note}>{name}</Title>
            <span><BillingPrice amount={yearly ? price * 0.8 : price} was={yearly ? price : undefined} period="/ mo" /></span>
          </li>
        ))}
      </ul>
    </Surface>
  )
}

function CalendarDemo() {
  const [day, setDay] = useState<Date | undefined>(undefined)
  return (
    <Surface>
      <Calendar value={day} onChange={setDay} showToday />
    </Surface>
  )
}

const topics = ['Typography', 'Color', 'Motion', 'Accessibility', 'Layout', 'Components', 'Icons', 'Research']
const reads = [
  { title: 'Spring motion cheat sheet', topic: 'Motion', kind: 'Template' },
  { title: 'Reduced motion patterns', topic: 'Motion', kind: 'Guide' },
  { title: 'A type scale that holds', topic: 'Typography', kind: 'Article' },
  { title: 'Contrast in both themes', topic: 'Color', kind: 'Guide' },
  { title: 'Focus without rings', topic: 'Accessibility', kind: 'Video' },
  { title: 'Grids for dense tables', topic: 'Layout', kind: 'Guide' },
]
function ChipDemo() {
  const [value, setValue] = useState(['Motion'])
  const shown = reads.filter((r) => !value.length || value.includes(r.topic)).slice(0, 4)
  return (
    <Column width="lg">
      <ChipGroup label="Topics" options={topics.map((t) => ({ value: t, label: t }))} value={value} onValueChange={setValue} maxVisible={6} />
      <Surface width="lg">
        <ul className={s.list}>
          <AnimatePresence initial={false} mode="popLayout">
            {shown.map((r) => (
              <motion.li key={r.title} layout="position" {...enter} className={s.item}><span>{r.title}</span><span>{r.kind}</span></motion.li>
            ))}
          </AnimatePresence>
        </ul>
        {!shown.length && <Muted>Nothing for these topics yet.</Muted>}
      </Surface>
    </Column>
  )
}

const owners = ['Emma Collins', 'Marcus Johnson', 'Ava Mitchell', 'Sofia Ramirez', 'Daniel Kim'].map((n) => ({ value: n, label: n, icon: person(n) }))
const teams = [{ value: 'design', label: 'Design', icon: <Pencil size={iconSize.sm} /> }, { value: 'eng', label: 'Engineering', icon: <Code2 size={iconSize.sm} /> }, { value: 'growth', label: 'Growth', icon: <Megaphone size={iconSize.sm} /> }]

function RangeDemo() {
  const [range, setRange] = useState<DateRange | null>(() => ({ start: new Date(2026, 8, 20), end: new Date(2026, 8, 26) }))
  const days = range ? Math.round((range.end.getTime() - range.start.getTime()) / 86_400_000) + 1 : 0
  return (
    <Center>
      <DateRangePicker value={range} onChange={setRange} />
      <Muted>{days ? `${days} days selected` : 'Pick a start and an end, or a preset'}</Muted>
    </Center>
  )
}

function LaunchDateDemo() {
  const [date, setDate] = useState<Date | undefined>(() => new Date(2026, 8, 28))
  return <Column width="sm"><DatePicker label="Launch date" description="Weekends are fine." value={date} onChange={setDate} showToday /></Column>
}

function NotesDemo() {
  const start = '## Release notes\n\nVersion 2.4 ships **Thursday**.\n\n- Export _one million_ rows\n- Save filters in shared views\n- Comment on [dashboards](https://example.com/changelog)'
  const [markdown, setMarkdown] = useState(start)
  return (
    <Surface width="lg">
      <RichTextEditor aria-label="Release notes" defaultMarkdown={start} onChange={(v) => setMarkdown(v.markdown)} />
      <Muted>Markdown output</Muted>
      <pre className={s.output} tabIndex={0} aria-label="Markdown output">{markdown}</pre>
    </Surface>
  )
}

function ElasticDemo() {
  const [v, set] = useState(64)
  return (
    <Column>
      <ElasticSlider label="Volume" value={v} onValueChange={set} format={(n) => `${n}%`} startIcon={<Volume1 size={iconSize.md} />} endIcon={<Volume2 size={iconSize.md} />} marks={[0, 50, 100]} />
    </Column>
  )
}

const projects = [
  { id: '1', title: 'Atlas web app', meta: 'Updated today', group: 'Projects' },
  { id: '2', title: 'Borealis mobile', meta: 'Updated Monday', group: 'Projects' },
  { id: '3', title: 'Checkout redesign', meta: 'In review', group: 'Projects' },
  { id: '4', title: 'Brand guidelines', meta: 'Document', group: 'Files' },
  { id: '5', title: 'Launch notes', meta: 'Document', group: 'Files' },
]

function DropzoneDemo() {
  return (
    <Column>
      <FileDropzone
        note="PDF, images or video up to 10 MB"
        maxSize={10 * 1024 * 1024}
        onUpload={(item, { onProgress, signal }) => new Promise<void>((resolve, reject) => {
          let done = 0
          const timer = setInterval(() => {
            done += 20
            onProgress(done)
            if (done >= 100) { clearInterval(timer); resolve() }
          }, 180)
          signal.addEventListener('abort', () => { clearInterval(timer); reject(new Error('cancelled')) })
          void item
        })}
        defaultItems={[
          { id: 'a', name: 'lounge.webp', size: 1_890_000, status: 'uploaded' },
          { id: 'b', name: 'brand-guidelines.pdf', size: 2_520_000, status: 'uploaded' },
          { id: 'c', name: 'launch-video.mov', size: 9_010_000, status: 'failed', error: 'Connection lost', retryable: true },
        ]}
      />
    </Column>
  )
}

function FormFieldDemo() {
  const [name, setName] = useState('')
  const [state, setState] = useState<'idle' | 'error' | 'saved'>('idle')
  const submit = () => setState(/^\w{3,}$/.test(name) ? 'saved' : 'error')
  return (
    <Surface>
      <FormField label="Username" required hint="Letters, numbers and underscores" error={state === 'error' ? 'Use at least 3 letters, numbers or underscores' : undefined} success={state === 'saved' ? 'Saved in this demo' : undefined}>
        {/* reuse-ok: this demo shows FormField dressing a native control */}
        <input value={name} placeholder="chloe_n" onChange={(e) => { setName(e.target.value); setState('idle') }} />
      </FormField>
      <Button onClick={submit}>Save username</Button>
    </Surface>
  )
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
    <Surface>
      <Muted>Project name</Muted>
      <InlineEdit label="Project name" value={name} onSave={save(setName)} />
      <Muted>Description</Muted>
      <InlineEdit label="Description" value={note} multiline variant="body" as="p" onSave={save(setNote)} />
      <Switch label="Fail the next save" checked={fail} onCheckedChange={setFail} />
    </Surface>
  )
}

function InputDemo() {
  const [v, set] = useState('Arc launch')
  return (
    <Column>
      <Input label="Project name" value={v} onChange={(e) => set(e.target.value)} description="Shown to teammates." error={v.trim() ? undefined : 'Enter a project name'} />
    </Column>
  )
}

const SAMPLE_KEY = 'sk_live_4f8a2c91d7be3f9a'

function InputGroupDemo() {
  const searchRef = useRef<HTMLInputElement>(null)
  const [protocol, setProtocol] = useState('https')
  const [site, setSite] = useState('arc.dev/pricing')
  const [currency, setCurrency] = useState('usd')
  const [amount, setAmount] = useState('1,250.00')
  const [query, setQuery] = useState('')
  const [revealed, setRevealed] = useState(false)
  const symbol = { usd: '$', eur: '€', gbp: '£' }[currency]
  const masked = `${SAMPLE_KEY.slice(0, 8)}${'•'.repeat(12)}${SAMPLE_KEY.slice(-4)}`
  return (
    <Surface width="lg">
      <div
        className={d.stack}
        onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => {
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); searchRef.current?.focus() }
        }}
      >
      <div className={d.field}>
        <label className={d.label} htmlFor="ig-site">Website</label>
        <InputGroup>
          <InputGroupSelect aria-label="Protocol" value={protocol} onValueChange={setProtocol} options={[{ value: 'https', label: 'https://' }, { value: 'http', label: 'http://' }]} />
          <InputGroupInput id="ig-site" value={site} onChange={(e) => setSite(e.target.value)} placeholder="yourcompany.com" />
        </InputGroup>
        <p className={d.hint}>Links open at {protocol}://{site}</p>
      </div>
      <div className={d.field}>
        <label className={d.label} htmlFor="ig-amount">Amount</label>
        <InputGroup>
          <InputGroupAddon>{symbol}</InputGroupAddon>
          <InputGroupInput id="ig-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" />
          <InputGroupSelect aria-label="Currency" value={currency} onValueChange={setCurrency} options={[{ value: 'usd', label: 'US dollar', short: 'USD' }, { value: 'eur', label: 'Euro', short: 'EUR' }, { value: 'gbp', label: 'British pound', short: 'GBP' }]} />
        </InputGroup>
      </div>
      <div className={d.field}>
        <label className={d.label} htmlFor="ig-search">Search docs</label>
        <InputGroup>
          <InputGroupAddon><Search size={iconSize.md} aria-hidden="true" /></InputGroupAddon>
          <InputGroupInput id="ig-search" ref={searchRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Components, blocks and tokens" />
          {query
            ? <InputGroupButton iconOnly aria-label="Clear search" onClick={() => { setQuery(''); searchRef.current?.focus() }}><X size={iconSize.sm} /></InputGroupButton>
            : <InputGroupAddon><InputGroupKbd>Ctrl K</InputGroupKbd></InputGroupAddon>}
        </InputGroup>
        <p className={d.hint}>Press Ctrl K from any field here to jump to search</p>
      </div>
      <div className={d.field}>
        <label className={d.label} htmlFor="ig-key">Secret key</label>
        <InputGroup>
          <InputGroupAddon><KeyRound size={iconSize.md} aria-hidden="true" /></InputGroupAddon>
          <InputGroupInput id="ig-key" className={d.mono} readOnly value={revealed ? SAMPLE_KEY : masked} />
          <InputGroupButton iconOnly aria-label={revealed ? 'Hide key' : 'Reveal key'} aria-pressed={revealed} onClick={() => setRevealed((r) => !r)}>
            {revealed ? <EyeOff size={iconSize.md} /> : <Eye size={iconSize.md} />}
          </InputGroupButton>
          <InputGroupCopyButton value={() => SAMPLE_KEY} />
        </InputGroup>
        <p className={d.hint}>Sample key for this demo. Copy puts the full key on your clipboard.</p>
      </div>
      </div>
    </Surface>
  )
}

const mentionPeople = [
  { id: 'emma', name: 'Emma Collins', role: 'Design', avatar: v2Avatar('Emma Collins') },
  { id: 'marcus', name: 'Marcus Johnson', role: 'Engineering', avatar: v2Avatar('Marcus Johnson') },
  { id: 'ava', name: 'Ava Mitchell', role: 'Product', avatar: v2Avatar('Ava Mitchell') },
]
function MentionDemo() {
  const [value, setValue] = useState<MentionValue>({ text: '', mentions: [] })
  const [posts, setPosts] = useState<string[]>([])
  const post = () => {
    if (!value.text.trim()) return
    setPosts([value.text, ...posts].slice(0, 3))
    setValue({ text: '', mentions: [] })
  }
  return (
    <Surface width="lg">
      <MentionInput aria-label="Write an update" placeholder="Write an update, type @ or #" value={value} onChange={setValue} onSubmit={post} submitOnEnter people={mentionPeople} channels={[{ id: 'design', name: 'design', members: 12 }, { id: 'launch', name: 'launch', members: 8 }]} />
      <Row between><Muted>Enter posts the update</Muted><Button size="sm" disabled={!value.text.trim()} onClick={post}>Post</Button></Row>
      <AnimatePresence initial={false}>
        {posts.map((p, i) => <motion.p key={`${posts.length - i}-${p}`} layout="position" {...enter} className={s.item}>{p}</motion.p>)}
      </AnimatePresence>
    </Surface>
  )
}

function MoneyDemo() {
  const [amount, setAmount] = useState<number | null>(6000)
  const [paid, setPaid] = useState(false)
  return (
    <Surface>
      <Row>{person('Jasmine Brooks')}<Title detail="Simulated transfer">Pay Jasmine Brooks</Title></Row>
      <MoneyInput label="Amount" value={amount} onValueChange={(v) => { setAmount(v); setPaid(false) }} min={100} max={248000} quickAdd={[10, 50, 100]} currencies={['USD', 'EUR', 'GBP', 'JPY']} />
      <Row between>
        <Muted>Balance $2,480.00</Muted>
        <Button size="sm" disabled={!amount || paid} onClick={() => setPaid(true)}>{paid ? 'Sent' : `Pay ${usd((amount ?? 0) / 100)}`}</Button>
      </Row>
    </Surface>
  )
}

function MorphDemo() {
  const rows = [
    { label: 'Status', start: 'progress', items: [{ value: 'todo', label: 'Todo' }, { value: 'progress', label: 'In progress' }, { value: 'review', label: 'In review' }, { value: 'done', label: 'Done' }] },
    { label: 'Assignee', start: 'Marcus Johnson', items: owners },
    { label: 'Priority', start: 'high', items: [{ value: 'urgent', label: 'Urgent' }, { value: 'high', label: 'High' }, { value: 'medium', label: 'Medium' }, { value: 'low', label: 'Low' }] },
  ]
  return (
    <Surface>
      <Title detail="Emma Collins opened this issue">Checkout stalls in Safari</Title>
      {rows.map((r) => (
        <Row key={r.label} between><Muted>{r.label}</Muted><MorphSelect label={r.label} hideLabel align="end" items={r.items} defaultValue={r.start} /></Row>
      ))}
    </Surface>
  )
}

function NumberDemo() {
  const [seats, setSeats] = useState(8)
  return (
    <Column width="sm">
      <NumberField label="Seats" value={seats} onValueChange={setSeats} min={1} max={50} suffix=" seats" scrub description={`${usd(seats * 12)} per month`} />
      <NumberField label="Guest passes" defaultValue={1} min={0} max={3} description="$4 each, up to 3" />
    </Column>
  )
}

function PasswordDemo() {
  const [value, setValue] = useState('')
  const [saved, setSaved] = useState(false)
  return (
    <Column>
      <PasswordStrength label="New password" value={value} onValueChange={(v) => { setValue(v); setSaved(false) }} />
      <Row between>
        <Button size="sm" variant="secondary" onClick={() => { setValue('Harbor-Violet-Cedar-42'); setSaved(false) }}>Suggest</Button>
        <Button size="sm" disabled={value.length < 12} onClick={() => setSaved(true)}>{saved ? 'Saved' : 'Save'}</Button>
      </Row>
    </Column>
  )
}

function PhoneDemo() {
  const [valid, setValid] = useState(false)
  const [sent, setSent] = useState(false)
  return (
    <Column>
      <PhoneInput label="Mobile number" description="Demo only. No text will be sent." onValueChange={(_, d) => { setValid(d.valid); setSent(false) }} />
      <Button disabled={!valid} onClick={() => setSent(true)}>{sent ? 'Code sent (simulated)' : 'Send code'}</Button>
    </Column>
  )
}

function RadioGroupDemo() {
  const [v, set] = useState('focused')
  return (
    <Column>
      <RadioGroup label="Review mode" value={v} onValueChange={set} options={[{ value: 'focused', label: 'Focused', description: 'One reviewer at a time' }, { value: 'open', label: 'Open', description: 'Everyone comments together' }, { value: 'async', label: 'Async review', description: 'Reviewers respond in their own time' }]} />
    </Column>
  )
}

const random = (i: number) => Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1
// A skewed bell: most stays cluster near $120 with a long expensive tail.
const prices = Array.from({ length: 480 }, (_, i) => Math.round(Math.min(500, 40 + 90 * (random(i) + random(i + 911)) + 340 * random(i + 373) ** 6)))
function HistogramDemo() {
  const [range, setRange] = useState<[number, number]>([80, 260])
  const count = prices.filter((p) => p >= range[0] && p <= range[1]).length
  return (
    <Column>
      <RangeHistogramSlider label="Price per night" data={prices} min={40} max={500} step={10} value={range} onValueChange={setRange} format={usd} />
      <Row between><Muted>Lisbon stays</Muted><Muted>{count} of {prices.length}</Muted></Row>
    </Column>
  )
}

function RatingDemo() {
  return (
    <Surface>
      <Row>{person('Emma Collins')}<Title detail="shared checkout specs">Emma Collins</Title></Row>
      <Rating label="How was the handoff?" valueLabels={['Poor', 'Fair', 'Good', 'Great', 'Excellent']} allowHalf />
    </Surface>
  )
}

function ScrubDemo() {
  const base = { x: 0, y: 0, w: 176, h: 132, r: 0, c: 16 }
  const [v, set] = useState(base)
  const field = (key: keyof typeof base, label: string, min: number, max: number, unit = 'px') => (
    <ScrubInput label={label} size="sm" min={min} max={max} unit={unit} track value={v[key]} onValueChange={(n) => set((p) => ({ ...p, [key]: n }))} />
  )
  return (
    <Surface>
      <div className={s.board}>
        <div className={s.shape} style={{ width: v.w * 0.7, height: v.h * 0.7, borderRadius: v.c, transform: `translate(${v.x}px, ${v.y}px) rotate(${v.r}deg)` }} />
      </div>
      <div className={s.pair}>
        {field('x', 'X', -80, 80)}
        {field('y', 'Y', -40, 40)}
        {field('w', 'W', 24, 280)}
        {field('h', 'H', 24, 220)}
        {field('r', 'Angle', -180, 180, 'deg')}
        {field('c', 'Radius', 0, 80)}
      </div>
      <Row between><Muted>Drag a label to adjust</Muted><Button size="sm" variant="ghost" onClick={() => set(base)}><RefreshCw size={iconSize.sm} /> Reset</Button></Row>
    </Surface>
  )
}

function SearchDemo() {
  const [v, set] = useState('')
  const hits = projects.filter((p) => p.title.toLowerCase().includes(v.toLowerCase())).slice(0, 4)
  return (
    <Column>
      <SearchField label="Search projects" placeholder="Project name" value={v} onValueChange={set} />
      <ul className={s.list}>
        <AnimatePresence initial={false} mode="popLayout">
          {hits.map((h) => <motion.li key={h.id} layout="position" {...enter} className={s.item}><span>{h.title}</span><span>{h.meta}</span></motion.li>)}
        </AnimatePresence>
      </ul>
      {!hits.length && <Muted>No project matches {v}.</Muted>}
    </Column>
  )
}

function SegmentedDemo() {
  const copy: Record<string, string> = { review: '2 changes wait for review', activity: '14 events this week', files: '31 files, 4 shared' }
  const [v, set] = useState('review')
  return (
    <Center>
      <SegmentedControl label="View" value={v} onValueChange={set} options={[{ value: 'review', label: 'Review' }, { value: 'activity', label: 'Activity' }, { value: 'files', label: 'Files' }]} />
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div key={v} {...enter}><Muted>{copy[v]}</Muted></motion.div>
      </AnimatePresence>
    </Center>
  )
}

function ShortcutDemo() {
  return (
    <Surface width="lg">
      <Title>Shortcuts</Title>
      <ShortcutRecorder label="Command menu" defaultValue="mod+k" />
      <ShortcutRecorder label="Create issue" defaultValue="alt+n" />
      <ShortcutRecorder label="Toggle sidebar" defaultValue="mod+." />
      <ShortcutList searchable={false} groups={[{ label: 'Editor', items: [{ label: 'Save', shortcut: 'mod+s' }, { label: 'Duplicate', shortcut: 'mod+d' }] }]} />
    </Surface>
  )
}

function SliderDemo() {
  const [mode, setMode] = useState('range')
  const [range, setRange] = useState<[number, number]>([2000, 8000])
  const [one, setOne] = useState(5000)
  const count = mode === 'range' ? Math.round((range[1] - range[0]) / 260) : Math.round(one / 310)
  return (
    <Column>
      <Row><SegmentedControl label="Slider type" value={mode} onValueChange={setMode} options={[{ value: 'range', label: 'Range' }, { value: 'single', label: 'Single' }]} /></Row>
      {mode === 'range'
        ? <Slider<[number, number]> key="range" label="Budget" min={0} max={10000} step={100} value={range} onValueChange={setRange} format={usd} />
        : <Slider<number> key="single" label="Budget" min={0} max={10000} step={100} value={one} onValueChange={setOne} format={usd} />}
      <Muted>{count} of 32 studios in range</Muted>
    </Column>
  )
}

function ToggleDemo() {
  const [styles, setStyles] = useState<string[]>(['bold'])
  const [align, setAlign] = useState('left')
  return (
    <Column width="lg">
      <Row>
        <ToggleGroup type="multiple" value={styles} onValueChange={setStyles} label="Text style">
          <ToggleGroupItem value="bold" label="Bold"><Bold size={iconSize.md} /></ToggleGroupItem>
          <ToggleGroupItem value="italic" label="Italic"><Italic size={iconSize.md} /></ToggleGroupItem>
          <ToggleGroupItem value="underline" label="Underline"><Underline size={iconSize.md} /></ToggleGroupItem>
        </ToggleGroup>
        <ToggleGroup type="single" value={align} onValueChange={(v) => v && setAlign(v)} label="Alignment">
          <ToggleGroupItem value="left" label="Align left"><AlignLeft size={iconSize.md} /></ToggleGroupItem>
          <ToggleGroupItem value="center" label="Align center"><AlignCenter size={iconSize.md} /></ToggleGroupItem>
          <ToggleGroupItem value="right" label="Align right"><AlignRight size={iconSize.md} /></ToggleGroupItem>
        </ToggleGroup>
      </Row>
      <Surface width="lg">
        <p style={{ margin: 0, textAlign: align as 'left', fontWeight: styles.includes('bold') ? 'var(--weight-medium)' : undefined, fontStyle: styles.includes('italic') ? 'italic' : undefined, textDecoration: styles.includes('underline') ? 'underline' : undefined }}>
          Search is faster and the sidebar remembers where you left off. Both changes are in the spring release.
        </p>
      </Surface>
    </Column>
  )
}

export const inputDemos: Record<string, ComponentType> = {
  'billing-toggle': BillingDemo,
  calendar: CalendarDemo,
  checkbox: () => <Center><Checkbox label="Include archived projects" description="Archived work stays read only." defaultChecked /></Center>,
  'chip-group': ChipDemo,
  'color-picker': () => <Center><ColorPicker label="Accent" /></Center>,
  combobox: () => <Column><Combobox label="Owner" options={owners} defaultValue="Emma Collins" /></Column>,
  'date-picker': LaunchDateDemo,
  'date-range-picker': RangeDemo,
  'elastic-slider': ElasticDemo,
  'expanding-search': () => <Center><ExpandingSearch anchor="center" label="Search projects" items={projects} suggestions={projects.slice(0, 3)} /></Center>,
  'file-dropzone': DropzoneDemo,
  'form-field': FormFieldDemo,
  'inline-edit': InlineEditDemo,
  input: InputDemo,
  'input-group': InputGroupDemo,
  'mention-input': MentionDemo,
  'money-input': MoneyDemo,
  'morph-select': MorphDemo,
  'multi-select': () => <Column><MultiSelect label="Focus areas" options={topics.map((t) => ({ value: t, label: t }))} defaultValue={['Motion']} description="Choose as many as you like." /></Column>,
  'number-field': NumberDemo,
  'password-field': () => <Column width="sm"><PasswordField label="Access key" defaultValue="sample-access-key" /></Column>,
  'password-strength': PasswordDemo,
  'phone-input': PhoneDemo,
  'radio-cards': () => (
    <Column width="lg">
      <RadioCards aria-label="Delivery method" layout="grid" defaultValue="standard" options={[
        { value: 'standard', label: 'Standard', description: '5 to 7 business days', meta: 'Free', icon: <Package size={iconSize.md} /> },
        { value: 'express', label: 'Express', description: '2 business days', meta: '$12', icon: <Truck size={iconSize.md} /> },
        { value: 'overnight', label: 'Overnight', description: 'Tomorrow by 10 am', meta: '$29', icon: <Zap size={iconSize.md} /> },
        { value: 'pickup', label: 'Pickup', description: 'Unavailable nearby', meta: 'Free', icon: <Store size={iconSize.md} />, disabled: true },
      ]} />
    </Column>
  ),
  'radio-group': RadioGroupDemo,
  'range-histogram-slider': HistogramDemo,
  rating: RatingDemo,
  'rich-text-editor': NotesDemo,
  'ruler-slider': () => <Column><RulerSlider label="Height" min={120} max={220} defaultValue={172} unit="cm" /></Column>,
  'scrub-input': ScrubDemo,
  'search-field': SearchDemo,
  'segmented-control': SegmentedDemo,
  select: () => <Column><Select label="Team" defaultValue="design" options={teams} /></Column>,
  'shortcut-recorder': ShortcutDemo,
  'signature-pad': () => <Column width="lg"><SignaturePad signer="Emma Collins" /></Column>,
  slider: SliderDemo,
  switch: () => <Center><Switch label="Weekly digest" defaultChecked /><Switch label="Product news" /></Center>,
  'tag-input': () => <Column><TagInput label="Project tags" defaultValue={['release', 'web']} description="Enter adds, Backspace twice removes." /></Column>,
  textarea: () => <Column><Textarea label="Project note" rows={4} defaultValue="Review the new checkout flow on Friday." /></Column>,
  'time-picker': () => <Column width="sm"><TimePicker label="Review time" defaultValue="09:30" /></Column>,
  'toggle-group': ToggleDemo,
}
