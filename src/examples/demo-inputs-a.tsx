/** Demos for the first group of vendored input components, each composed as a small product scene. */
import { iconSize } from '../design-system/tokens/tokens'
import { useMemo, useRef, useState, type ComponentType, type CSSProperties } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { FileText, Folder, Volume, Volume1, Volume2, VolumeX } from 'lucide-react'
import { ElasticIndicator } from '../design-system/motion/indicator'
import { collapse, enter } from '../design-system/motion/presets'
import { AnimatedCounter } from '../components/data-display/animated-counter/animated-counter'
import { Button } from '../components/actions/button/button'
import { Avatar } from '../components/data-display/avatar/avatar'
import { BarChart } from '../components/charts/bar-chart/bar-chart'
import { BillingPrice, BillingToggle } from '../components/inputs/billing-toggle/billing-toggle'
import { Calendar } from '../components/inputs/calendar/calendar'
import { Checkbox } from '../components/inputs/checkbox/checkbox'
import { ChipGroup } from '../components/inputs/chip-group/chip-group'
import { ColorPicker } from '../components/inputs/color-picker/color-picker'
import { Combobox, type ComboboxOption } from '../components/inputs/combobox/combobox'
import { DatePicker } from '../components/inputs/date-picker/date-picker'
import { DateRangePicker, type DateRange } from '../components/inputs/date-range-picker/date-range-picker'
import { ElasticSlider } from '../components/inputs/elastic-slider/elastic-slider'
import { ExpandingSearch } from '../components/inputs/expanding-search/expanding-search'
import { FileDropzone } from '../components/inputs/file-dropzone/file-dropzone'
import { FormField } from '../components/inputs/form-field/form-field'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { art } from '../utilities/art'
import { cx } from '../utilities/cx'
import { v2Avatar } from '../utilities/arc/v2-avatars'
import { useToday } from '../utilities/arc/use-today'
import { Center, Muted, Surface } from './stage'
import d from './demo-inputs-a.module.css'

const usd = (n: number) => `$${n.toLocaleString('en-US')}`
const person = (name: string) => <Avatar name={name} src={v2Avatar(name)} size="sm" />
const addDays = (date: Date, n: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + n)
const later = (ms = 900) => new Promise<void>((resolve) => setTimeout(resolve, ms))
const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`

type Status = 'idle' | 'loading' | 'success'
/** The loading to success to idle morph every primary action in these sample scenes shares. */
function useSampleAction(ms = 1000): [Status, (after?: () => void) => void, () => void] {
  const [status, setStatus] = useState<Status>('idle')
  const run = (after?: () => void) => {
    setStatus('loading')
    void later(ms)
      .then(() => { after?.(); setStatus('success') })
      .then(() => later(1600))
      .then(() => setStatus('idle'))
  }
  return [status, run, () => setStatus('idle')]
}

/** The title block every card opens with. */
const Heading = ({ title, detail }: { title: string; detail?: React.ReactNode }) => (
  <div className={d.head}>
    <h2 className={d.heading}>{title}</h2>
    {detail && <p className={d.detail}>{detail}</p>}
  </div>
)

/* ---------------------------------------------------------------- billing-toggle */

const plans = [
  { name: 'Starter', note: '3 seats, 5 projects', price: 15 },
  { name: 'Growth', note: '15 seats, unlimited projects', price: 35 },
  { name: 'Scale', note: 'Single sign-on and audit log', price: 80 },
] as const

function BillingDemo() {
  const [period, setPeriod] = useState('yearly')
  const [current, setCurrent] = useState<string>('Starter')
  const [plan, setPlan] = useState<string>('Growth')
  const [status, run, resetStatus] = useSampleAction()
  const yearly = period === 'yearly'
  const chosen = plan === current
  const price = plans.find((p) => p.name === plan)!.price
  const total = yearly ? price * 0.8 * 12 : price * 12
  return (
    <Center width="lg">
      <Surface width="lg" className={d.card}>
        <div className={d.controls}>
          <Heading title="Workspace plan" />
          <BillingToggle size="lg" value={period} onValueChange={(next) => { setPeriod(next); resetStatus() }} />
        </div>
        <ul className={d.plans}>
          <ElasticIndicator selector='[aria-pressed="true"]' className={d.planMark} />
          {plans.map((p) => (
            <li key={p.name}>
              {/* reuse-ok: the whole plan row is one hit area */}
              <button type="button" className={d.planRow} aria-pressed={plan === p.name} onClick={() => { setPlan(p.name); resetStatus() }}>
                <span className={d.radio} aria-hidden="true" />
                <span className={d.planName}>
                  <span>{p.name}{p.name === current && <span className={d.tag}>Current</span>}</span>
                  <span>{p.note}</span>
                </span>
                <span className={d.price}>
                  <BillingPrice amount={yearly ? p.price * 0.8 : p.price} was={yearly ? p.price : undefined} period="/ month" />
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div className={d.total}>
          <p className={d.totalText}>
            <span className={d.totalValue}>$<AnimatedCounter value={total} /> a year</span>
            <span>{yearly ? `You save ${usd(price * 12 - total)} with yearly billing` : `Yearly billing would save ${usd(price * 12 * 0.2)}`}</span>
          </p>
          <Button status={status} successLabel="Switched" disabled={chosen} onClick={() => run(() => setCurrent(plan))}>
            {chosen ? 'Current plan' : `Switch to ${plan}`}
          </Button>
        </div>
      </Surface>
      <Muted>Sample pricing. No plan changes here.</Muted>
    </Center>
  )
}

/* ---------------------------------------------------------------- calendar */

/** Offsets from today, so the month on screen always has something in it. */
const events = [
  { in: -9, time: '09:00', title: 'Billing API 2.4 rollout', who: 'Priya Raman' },
  { in: -2, time: '15:00', title: 'Onboarding design review', who: 'Lena Fischer' },
  { in: 2, time: '10:00', title: 'Mobile app 5.1 release', who: 'Priya Raman' },
  { in: 2, time: '14:30', title: 'Status page migration', who: 'Kofi Mensah' },
  { in: 6, time: '11:00', title: 'Quarterly security review', who: 'Hana Sato' },
  { in: 13, time: '09:30', title: 'Docs site relaunch', who: 'Noah Lindqvist' },
]

function CalendarDemo() {
  const today = useToday()
  const [picked, setPicked] = useState<Date | undefined>(undefined)
  const day = picked ?? (today ? addDays(today, 2) : undefined)
  const fmt = useMemo(() => new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' }), [])
  const marked = today ? events.map((e) => addDays(today, e.in)) : []
  const onDay = today && day ? events.filter((e) => addDays(today, e.in).getTime() === day.getTime()) : []
  return (
    <Center width="md">
      <Surface width="md" className={cx(d.card, d.calendarCard)}>
        <Calendar value={day} onChange={setPicked} markedDates={marked} markedLabel="has a scheduled item" showToday />
        <div className={d.agenda}>
          <p className={d.agendaDay} role="status">{day ? fmt.format(day) : 'Pick a day'}</p>
          <AnimatePresence initial={false}>
            {onDay.map((e) => (
              <motion.div key={e.title} className={d.fold} {...collapse}>
                <div className={d.event}>
                  <span className={d.time}>{e.time}</span>
                  <span className={d.eventTitle}>{e.title}</span>
                  {person(e.who)}
                </div>
              </motion.div>
            ))}
            {day && !onDay.length && (
              <motion.div key="none" className={d.fold} {...collapse}>
                <p className={d.none}>Nothing scheduled.</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </Surface>
      <Muted>Sample schedule.</Muted>
    </Center>
  )
}

/* ---------------------------------------------------------------- checkbox */

const records = [
  { name: 'Projects', note: 'Briefs, boards and milestones', size: 48 },
  { name: 'Invoices', note: 'Issued and paid, with line items', size: 312 },
  { name: 'Support tickets', note: 'Replies and internal notes', size: 1204 },
]

function ExportDemo() {
  const [picked, setPicked] = useState(['Projects', 'Invoices'])
  const [agreed, setAgreed] = useState(false)
  const [tried, setTried] = useState(false)
  const [status, run] = useSampleAction()
  const all = picked.length === records.length
  const total = records.filter((r) => picked.includes(r.name)).reduce((sum, r) => sum + r.size, 0)
  const submit = () => { setTried(true); if (agreed) run() }
  return (
    <Center width="md">
      <Surface width="md" className={d.card}>
        <Heading title="Export workspace data" detail="A zip file with one CSV for each type you choose." />
        <div role="group" aria-label="Include in the export">
          <div className={d.parent}>
            <Checkbox label="All records" checked={all ? true : picked.length ? 'indeterminate' : false} onCheckedChange={() => setPicked(all ? [] : records.map((r) => r.name))} />
          </div>
          {records.map((r) => (
            <div key={r.name} className={d.record}>
              <Checkbox label={r.name} description={r.note} checked={picked.includes(r.name)} onCheckedChange={(on) => setPicked(on === true ? [...picked, r.name] : picked.filter((entry) => entry !== r.name))} />
              <span className={d.recordCount}>{r.size.toLocaleString('en-US')}</span>
            </div>
          ))}
        </div>
        <Checkbox label="I will keep this file private" checked={agreed} onCheckedChange={(on) => setAgreed(on === true)} error={tried && !agreed ? 'Tick this box to export' : undefined} />
        <div className={d.total}>
          <p className={d.totalText}>
            <span className={d.totalValue}><AnimatedCounter value={total} /></span>
            <span>{total === 1 ? 'record selected' : 'records selected'}</span>
          </p>
          <Button status={status} successLabel="Exported" disabled={!picked.length} onClick={submit}>Export data</Button>
        </div>
      </Surface>
      <Muted>Sample export. Nothing is downloaded.</Muted>
    </Center>
  )
}

/* ---------------------------------------------------------------- chip-group */

const tickets = [
  { id: 'T-482', title: 'Invoice PDF shows the wrong tax line', who: 'Priya Raman', age: '12 min', tags: ['Billing', 'Export'] },
  { id: 'T-479', title: 'Sign-in link expires before it arrives', who: 'Kofi Mensah', age: '40 min', tags: ['Login', 'Bug'] },
  { id: 'T-476', title: 'Board takes eight seconds to open', who: 'Hana Sato', age: '1 h', tags: ['Performance', 'Bug'] },
  { id: 'T-471', title: 'Push alerts repeat on Android', who: 'Noah Lindqvist', age: '2 h', tags: ['Mobile', 'Bug'] },
  { id: 'T-468', title: 'Rate limit headers missing on 429', who: 'Lena Fischer', age: '3 h', tags: ['API'] },
  { id: 'T-462', title: 'Card update fails for EU customers', who: 'Priya Raman', age: '5 h', tags: ['Billing', 'Bug'] },
  { id: 'T-455', title: 'Slack sync drops thread replies', who: 'Kofi Mensah', age: '1 d', tags: ['Integrations'] },
  { id: 'T-449', title: 'CSV export cuts long comments', who: 'Hana Sato', age: '1 d', tags: ['Export'] },
  { id: 'T-441', title: 'Invite screen hides the role picker', who: 'Lena Fischer', age: '2 d', tags: ['Onboarding', 'Accessibility'] },
  { id: 'T-433', title: 'Two-factor code rejected after reset', who: 'Noah Lindqvist', age: '3 d', tags: ['Login', 'Security'] },
]
const labels = ['Bug', 'Billing', 'Login', 'Performance', 'Mobile', 'API', 'Export', 'Integrations', 'Onboarding', 'Accessibility', 'Security']
const labelOptions = labels.map((label) => ({ value: label, label, count: tickets.filter((t) => t.tags.includes(label)).length }))

function ChipDemo() {
  const [value, setValue] = useState(['Billing'])
  const [mode, setMode] = useState('any')
  const multiple = mode === 'any'
  const matches = tickets.filter((t) => !value.length || t.tags.some((tag) => value.includes(tag)))
  const shown = matches.slice(0, 4)
  const hidden = matches.length - shown.length
  const changeMode = (next: string) => {
    setMode(next)
    if (next === 'one') setValue((v) => v.slice(0, 1))
  }
  return (
    <Center width="lg">
      <Surface width="lg" className={d.card}>
        <div className={d.controls}>
          <h2 className={d.heading}>Open tickets</h2>
          <p className={d.tally} role="status"><AnimatedCounter value={matches.length} /> of {tickets.length}</p>
        </div>
        <ChipGroup label="Labels" multiple={multiple} options={labelOptions} value={value} onValueChange={setValue} maxVisible={5} />
        <ul className={d.rows}>
          <AnimatePresence initial={false} mode="popLayout">
            {shown.map((t) => (
              <motion.li key={t.id} layout="position" {...enter} className={d.ticket}>
                {person(t.who)}
                <span className={d.ticketText}><span>{t.title}</span><span>{t.id}, {t.tags.join(', ')}</span></span>
                <span className={d.age}>{t.age}</span>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        {hidden > 0 && <p className={d.none}>{hidden} more {hidden === 1 ? 'ticket' : 'tickets'}</p>}
        <div className={d.controls}>
          <SegmentedControl label="Selection mode" value={mode} onValueChange={changeMode} options={[{ value: 'any', label: 'Any label' }, { value: 'one', label: 'One label' }]} />
          <Button variant="ghost" disabled={!value.length} onClick={() => setValue([])}>Clear</Button>
        </div>
      </Surface>
      <Muted>Sample tickets.</Muted>
    </Center>
  )
}

/* ---------------------------------------------------------------- color-picker */

const accentSwatches = ['#00695C', '#3B5BDB', '#7048E8', '#B4470F', '#B02A4C', '#2B2F33'].map((color) => ({ id: color, color })) // token-ok: sample saved colours, data for the picker

function ColorDemo() {
  const [hex, setHex] = useState('#00695C') // token-ok: the sample colour is data passed through the picker, not a design value
  const [tab, setTab] = useState('Overview')
  const brand = { '--brand': hex, '--brand-on': `oklch(from ${hex} clamp(0, (0.66 - l) * 1000, 1) 0 0)` } as CSSProperties // token-ok: black or white chosen from the picked colour
  return (
    <Center width="lg">
      <Surface width="lg" className={d.card}>
        <div className={d.controls}>
          <Heading title="Client portal" detail="Pick the accent your clients see." />
        </div>
        <ColorPicker label="Accent" value={hex} onValueChange={setHex} defaultSwatches={accentSwatches} />
        <div className={d.portal} style={brand}>
          <div className={d.portalTabs} role="group" aria-label="Preview section">
            <ElasticIndicator selector='[aria-pressed="true"]' className={d.portalMark} />
            {/* reuse-ok: these tabs wear the picked brand colour, so they cannot be the library control */}
            {['Overview', 'Invoices', 'Files'].map((name) => <button key={name} type="button" className={d.portalTab} aria-pressed={tab === name} onClick={() => setTab(name)}>{name}</button>)}
          </div>
          <div className={d.portalRow}>
            <span>Website redesign</span>
            <span className={d.portalMuted}>{tab === 'Files' ? '24 files' : tab === 'Invoices' ? '2 open' : '68% done'}</span>
          </div>
          <span className={d.meter} aria-hidden="true"><span /></span>
          <div className={d.portalRow}>
            <span className={d.portalLink}>View {tab.toLowerCase()}</span>
            <span className={d.portalAction}>Approve draft</span>
          </div>
        </div>
      </Surface>
      <Muted>Sample preview. Nothing is applied.</Muted>
    </Center>
  )
}

/* ---------------------------------------------------------------- combobox */

const teammates: ComboboxOption[] = [
  ['Priya Raman', 'Billing, on call'],
  ['Kofi Mensah', 'Platform'],
  ['Lena Fischer', 'Design'],
  ['Hana Sato', 'Security'],
  ['Noah Lindqvist', 'Mobile'],
].map(([name, role]) => ({ value: name!, label: name!, description: role, icon: person(name!) }))

function AssigneeDemo() {
  const [people, setPeople] = useState(teammates)
  const [value, setValue] = useState('Priya Raman')
  const [state, setState] = useState('ready')
  const invite = (name: string) => {
    setPeople((list) => [...list, { value: name, label: name, description: 'Invited', icon: person(name) }])
    return name
  }
  return (
    <Center width="md">
      <Surface width="md" className={d.card}>
        <Heading title="Duplicate invoice emails" detail="T-482, opened 12 minutes ago" />
        <Combobox label="Assignee" options={people} value={value} onValueChange={setValue} onCreate={invite} createLabel={(name) => `Invite “${name}”`}
          description={value ? `${value.split(' ')[0]} is notified of new replies.` : 'Nobody is assigned.'} loading={state === 'loading'} disabled={state === 'disabled'} />
      </Surface>
      <SegmentedControl label="Field state" value={state} onValueChange={setState} options={[{ value: 'ready', label: 'Ready' }, { value: 'loading', label: 'Loading' }, { value: 'disabled', label: 'Disabled' }]} />
      <Muted>Sample people. No email is sent.</Muted>
    </Center>
  )
}

/* ---------------------------------------------------------------- date-picker */

function DueDateDemo() {
  const today = useToday()
  const [picked, setPicked] = useState<Date | undefined | null>(null)
  const date = picked === null ? (today ? addDays(today, 3) : undefined) : picked
  const monday = today ? addDays(today, ((8 - today.getDay()) % 7) || 7) : undefined
  return (
    <Center width="md">
      <Surface width="md" className={d.card}>
        <Heading title="Ship the invoice fix" detail="Billing API, assigned to Priya Raman" />
        <DatePicker label="Due date" showRelative description={date ? 'Priya gets a reminder the day before.' : 'No reminder without a date.'} value={date} onChange={setPicked} minDate={today} showToday
          presets={today && monday ? [{ label: 'Tomorrow', date: addDays(today, 1) }, { label: 'Next Monday', date: monday }, { label: 'In 2 weeks', date: addDays(today, 14) }] : undefined} />
      </Surface>
      <Muted>Sample task. No reminder is sent.</Muted>
    </Center>
  )
}

/* ---------------------------------------------------------------- date-range-picker */

/** Deterministic daily sign-ups, quieter at weekends. */
const signups = (date: Date) => {
  const n = Math.floor(date.getTime() / 86_400_000)
  const base = 34 + ((n * 37) % 29) + ((n * 11) % 13)
  return date.getDay() % 6 === 0 ? Math.round(base * 0.55) : base
}

function buckets(range: DateRange) {
  const days = Math.round((range.end.getTime() - range.start.getTime()) / 86_400_000) + 1
  const size = days > 120 ? 30 : days > 45 ? 7 : 1
  const month = new Intl.DateTimeFormat('en-US', { month: 'short' })
  const day = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
  const out: { key: string; label: string; axisLabel: string; value: number }[] = []
  for (let at = 0, length = 0; at < days; at += length) {
    const from = addDays(range.start, at)
    // Long ranges group by calendar month, so a bar means one month rather than any thirty days.
    const span = size === 30 ? new Date(from.getFullYear(), from.getMonth() + 1, 0).getDate() - from.getDate() + 1 : size
    length = Math.min(span, days - at)
    let value = 0
    for (let i = 0; i < length; i += 1) value += signups(addDays(from, i))
    out.push({ key: from.toISOString().slice(0, 10), label: size === 1 ? day.format(from) : `${day.format(from)} to ${day.format(addDays(from, length - 1))}`, axisLabel: size === 30 ? month.format(from) : day.format(from), value })
  }
  return { out, days, size }
}

function RangeDemo() {
  const today = useToday()
  const [picked, setPicked] = useState<DateRange | null | undefined>(undefined)
  const initial = useMemo<DateRange | null>(() => (today ? { start: addDays(today, -13), end: today } : null), [today])
  const range = picked === undefined ? initial : picked
  const { out, days, size } = useMemo(() => (range ? buckets(range) : { out: [], days: 0, size: 1 }), [range])
  const previous = range && size === 1
    ? Array.from({ length: days }, (_, i) => signups(addDays(range.start, i - days))).reduce((a, b) => a + b, 0) / days
    : undefined
  const unit = size === 30 ? 'Monthly' : size === 7 ? 'Weekly' : 'Daily'
  return (
    <Center width="lg">
      <Surface width="lg" className={d.card}>
        <div className={d.controls}>
          <h2 className={d.heading}>Sign-ups</h2>
          <DateRangePicker value={range} onChange={setPicked} />
        </div>
        <BarChart data={out} label="Sign-ups" period={count(days, 'day')} previous={previous} averageLabel={`${unit} average`} valueLabel="Sign-ups" categoryLabel={size === 1 ? 'Day' : 'Period'} height={180} />
      </Surface>
      <Muted>Sample numbers.</Muted>
    </Center>
  )
}

/* ---------------------------------------------------------------- elastic-slider */

function ElasticDemo() {
  const [volume, setVolume] = useState(64)
  const Level = volume === 0 ? VolumeX : volume < 34 ? Volume : volume < 67 ? Volume1 : Volume2
  return (
    <Center width="md">
      <Surface width="md" className={cx(d.card, d.sliders)}>
        <Heading title="Call audio" />
        <ElasticSlider label="Speaker volume" value={volume} onValueChange={setVolume} format={(n) => `${n}%`} showValue startIcon={<Level size={iconSize.lg} aria-hidden="true" />} />
        <ElasticSlider label="Playback speed" defaultValue={1} min={0.5} max={2} step={0.25} marks={[0.5, 1, 1.5, 2].map((v) => ({ value: v, label: `${v}x` }))} format={(n) => `${n}x`} showValue />
        <ElasticSlider label="Microphone gain (muted)" defaultValue={30} format={(n) => `${n}%`} showValue disabled />
      </Surface>
      <Muted>Sample controls.</Muted>
    </Center>
  )
}

/* ---------------------------------------------------------------- expanding-search */

const doc = <FileText size={iconSize.md} aria-hidden="true" />
const folder = <Folder size={iconSize.md} aria-hidden="true" />
const files = [
  { id: '1', title: 'Billing API', meta: 'Project, 14 open tasks', group: 'Projects', icon: folder },
  { id: '2', title: 'Mobile app 5.1', meta: 'Project, ships Friday', group: 'Projects', icon: folder },
  { id: '3', title: 'Pricing review', meta: 'Edited by Lena, today', group: 'Documents', icon: doc },
  { id: '4', title: 'Webhook retry policy', meta: 'Edited by Kofi, Monday', group: 'Documents', icon: doc },
  { id: '5', title: 'Support playbook', meta: 'Edited by Hana, last week', group: 'Documents', icon: doc },
]

function SearchDemo() {
  const [opened, setOpened] = useState('3')
  return (
    <Center width="lg">
      <Surface width="lg" className={cx(d.card, d.searchCard)}>
        <div className={d.bar}>
          <h2 className={d.heading}>Library</h2>
          <span className={d.searchHome}>
            <ExpandingSearch anchor="end" label="Search the library" placeholder="Search the library" shortcut="/" items={files} suggestions={files.slice(2, 5)} onSelect={(item) => setOpened(item.id)} />
          </span>
        </div>
        <ul className={d.rows}>
          {files.map((f) => (
            <li key={f.id} className={d.file} data-open={opened === f.id || undefined}>
              <span className={d.fileIcon}>{f.icon}</span>
              <span className={d.ticketText}><span>{f.title}</span><span>{f.meta}</span></span>
              {opened === f.id && <span className={d.tag}>Opened</span>}
            </li>
          ))}
        </ul>
      </Surface>
      <Muted>Sample library. Press / to search.</Muted>
    </Center>
  )
}

/* ---------------------------------------------------------------- file-dropzone */

function DropzoneDemo() {
  return (
    <Center width="lg">
      <div className={d.bare}>
        <FileDropzone
          label="Attach to this ticket"
          description="Drop, paste or browse"
          note="Images, PDF or video, up to 10 MB each"
          maxSize={10 * 1024 * 1024}
          showSummary
          onUpload={(_item, { onProgress, signal }) => new Promise<void>((resolve, reject) => {
            let done = 0
            const timer = setInterval(() => {
              done += 20
              onProgress(done)
              if (done >= 100) { clearInterval(timer); resolve() }
            }, 180)
            signal.addEventListener('abort', () => { clearInterval(timer); reject(new Error('cancelled')) })
          })}
          defaultItems={[
            { id: 'a', name: 'checkout-error.png', size: 640_000, status: 'uploaded', preview: art.coast },
            { id: 'b', name: 'invoice-0482.pdf', size: 212_000, status: 'uploaded' },
            { id: 'c', name: 'screen-recording.mp4', size: 7_340_000, status: 'failed', error: 'Upload timed out', retryable: true },
          ]}
        />
      </div>
      <Muted>Sample upload. Files never leave this page.</Muted>
    </Center>
  )
}

/* ---------------------------------------------------------------- form-field */

const taken = ['admin', 'acme', 'support', 'northwind']
type Check = 'idle' | 'checking' | 'free' | 'taken' | 'invalid'

function FormFieldDemo() {
  const [address, setAddress] = useState('')
  const [about, setAbout] = useState('')
  const [check, setCheck] = useState<Check>('idle')
  const [status, run] = useSampleAction()
  const timer = useRef<number | undefined>(undefined)
  const shape = /^[a-z0-9-]{3,}$/
  const change = (next: string) => {
    setAddress(next)
    window.clearTimeout(timer.current)
    if (!shape.test(next)) return setCheck('idle')
    setCheck('checking')
    timer.current = window.setTimeout(() => setCheck(taken.includes(next) ? 'taken' : 'free'), 800)
  }
  const submit = () => {
    if (!shape.test(address)) return setCheck('invalid')
    if (check === 'free') run()
  }
  const error = check === 'invalid' ? 'Use at least 3 lowercase letters, numbers or hyphens' : check === 'taken' ? `${address} is taken. Try ${address}-hq.` : undefined
  return (
    <Center width="md">
      <Surface width="md" className={d.card}>
        <Heading title="Create a workspace" />
        <form className={d.form} noValidate onSubmit={(e) => { e.preventDefault(); submit() }}>
          <FormField label="Workspace address" required hint="Lowercase letters, numbers and hyphens" validating={check === 'checking'} validatingText="Checking availability" error={error} success={check === 'free' ? `${address} is available` : undefined}>
            {/* reuse-ok: this demo shows FormField dressing a native control */}
            <input value={address} placeholder="maple-studio" autoComplete="off" spellCheck={false} onChange={(e) => change(e.target.value)} />
          </FormField>
          <FormField label="What you work on" optional maxLength={80} hint="Shown to people you invite">
            {/* reuse-ok: this demo shows FormField dressing a native control */}
            <textarea rows={3} value={about} placeholder="Client websites and brand systems" onChange={(e) => setAbout(e.target.value)} />
          </FormField>
          <Button type="submit" status={status} successLabel="Created">Create workspace</Button>
        </form>
      </Surface>
      <Muted>Sample form. “acme” and “admin” are taken.</Muted>
    </Center>
  )
}

export const inputDemosA: Record<string, ComponentType> = {
  'billing-toggle': BillingDemo,
  calendar: CalendarDemo,
  checkbox: ExportDemo,
  'chip-group': ChipDemo,
  'color-picker': ColorDemo,
  combobox: AssigneeDemo,
  'date-picker': DueDateDemo,
  'date-range-picker': RangeDemo,
  'elastic-slider': ElasticDemo,
  'expanding-search': SearchDemo,
  'file-dropzone': DropzoneDemo,
  'form-field': FormFieldDemo,
}
