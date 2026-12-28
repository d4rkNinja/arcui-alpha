/** Demos for the first group of vendored input components, each composed as a small product scene. */
import { iconSize } from '../design-system/tokens/tokens'
import { useMemo, useState, type ComponentType } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Archive, Check, Clock, Folder, Plane, User, Volume1, Volume2 } from 'lucide-react'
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
import { Input } from '../components/inputs/input/input'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { art } from '../utilities/art'
import { cx } from '../utilities/cx'
import { v2Avatar } from '../utilities/arc/v2-avatars'
import { useToday } from '../utilities/arc/use-today'
import { Center, Foot, Lines, Meta, Muted, Row, Surface, Title, Window } from './stage'
import s from './stage.module.css'
import d from './demo-inputs-a.module.css'

const usd = (n: number) => `$${n.toLocaleString('en-US')}`
const person = (name: string) => <Avatar name={name} src={v2Avatar(name)} size="sm" />
const addDays = (date: Date, n: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + n)
const later = (ms = 900) => new Promise<void>((resolve) => setTimeout(resolve, ms))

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

const plans = [
  { name: 'Solo', note: 'Personal', price: 10 },
  { name: 'Team', note: '20 seats', price: 20 },
  { name: 'Company', note: 'SSO and audit logs', price: 40 },
] as const

function BillingDemo() {
  const [period, setPeriod] = useState('yearly')
  const [current, setCurrent] = useState<string>('Team')
  const [plan, setPlan] = useState<string>('Company')
  const [status, run, resetStatus] = useSampleAction()
  const yearly = period === 'yearly'
  const chosen = plan === current
  return (
    <Center width="lg">
      <Window title="Billing" width="lg" className={d.wide}>
        <div className={d.controls}>
          <Title detail="Sample pricing">Plans</Title>
          <BillingToggle value={period} onValueChange={setPeriod} />
        </div>
        <ul className={d.plans}>
          {plans.map(({ name, note, price }) => (
            <li key={name}>
              <button type="button" className={d.planRow} aria-pressed={plan === name} onClick={() => { setPlan(name); resetStatus() }}>
                <span className={d.pick} data-on={plan === name || undefined} aria-hidden="true">{plan === name && <Check size={iconSize.xs} />}</span>
                <Title detail={note}>{name}</Title>
                {name === current && <span className={d.tag}>Current</span>}
                <span className={d.price}>
                  <BillingPrice amount={yearly ? price * 0.8 : price} was={yearly ? price : undefined} period="/ mo" />
                  <span>{yearly ? `${usd(price * 0.8 * 12)} billed yearly` : 'Billed monthly'}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <Foot>
          <Meta>Cancel anytime</Meta>
          <span data-push="">
            <Button status={status} successLabel="Switched" disabled={chosen} onClick={() => run(() => setCurrent(plan))}>
              {chosen ? 'Current plan' : `Switch to ${plan}`}
            </Button>
          </span>
        </Foot>
      </Window>
      <Muted>Sample pricing. No plan changes here.</Muted>
    </Center>
  )
}

function CalendarDemo() {
  const today = useToday()
  const [picked, setPicked] = useState<Date | undefined>(undefined)
  const [status, run, resetStatus] = useSampleAction()
  const day = picked ?? (today ? addDays(today, 3) : undefined)
  const fmt = useMemo(() => new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' }), [])
  return (
    <Center width="md">
      <Window title="Book a visit" width="md">
        <Meta><Clock size={iconSize.sm} aria-hidden="true" /> 50 minute session · Sample availability</Meta>
        <Calendar value={day} onChange={(next) => { setPicked(next); resetStatus() }} minDate={today} showToday />
        <Foot>
          <span className={d.dateOut}>{day ? fmt.format(day) : 'Pick a day'}</span>
          <span data-push="">
            <Button status={status} successLabel="Requested" disabled={!day} onClick={() => run()}>Request time</Button>
          </span>
        </Foot>
      </Window>
      <Muted>Sample schedule. Nothing is booked.</Muted>
    </Center>
  )
}

const topics = ['Typography', 'Color', 'Motion', 'Accessibility', 'Layout', 'Components', 'Icons', 'Research', 'Prototyping', 'Writing', 'Performance']
const orbs = [art.coast, art.dusk, art.mountains, art.stone]
const reads = [
  { title: 'Spring motion cheat sheet', topic: 'Motion', kind: 'Template' },
  { title: 'Reduced motion patterns', topic: 'Motion', kind: 'Guide' },
  { title: 'Prototyping gestures in Framer', topic: 'Motion', kind: 'Video' },
  { title: 'Easing curves explained', topic: 'Motion', kind: 'Article' },
  { title: 'A type scale that holds', topic: 'Typography', kind: 'Article' },
  { title: 'Contrast in both themes', topic: 'Color', kind: 'Guide' },
  { title: 'Focus without rings', topic: 'Accessibility', kind: 'Video' },
  { title: 'Grids for dense tables', topic: 'Layout', kind: 'Guide' },
]

function ChipDemo() {
  const [value, setValue] = useState(['Motion'])
  const [mode, setMode] = useState('any')
  const multiple = mode === 'any'
  const matches = reads.filter((r) => !value.length || value.includes(r.topic))
  const shown = matches.slice(0, 3)
  const hidden = matches.length - shown.length
  const changeMode = (next: string) => {
    setMode(next)
    if (next === 'one') setValue((v) => v.slice(0, 1))
  }
  return (
    <Center width="lg">
      <Window title="Library" width="lg" className={d.wide}>
        <ChipGroup label="Topics" multiple={multiple} options={topics.map((t) => ({ value: t, label: t }))} value={value} onValueChange={setValue} maxVisible={6} />
        <ul className={d.reads}>
          <AnimatePresence initial={false} mode="popLayout">
            {shown.map((r, i) => (
              <motion.li key={r.title} layout="position" {...enter} className={d.read}>
                <span className={d.orb} aria-hidden="true"><img src={orbs[i % orbs.length]} alt="" draggable={false} /></span>
                <span>{r.title}</span><span>{r.kind}</span>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        {hidden > 0 && <div className={d.more}>+{hidden} more</div>}
        {!shown.length && <div className={d.more}>Nothing for these topics yet.</div>}
        <Foot>
          <SegmentedControl label="Selection mode" value={mode} onValueChange={changeMode} options={[{ value: 'any', label: 'Any topic' }, { value: 'one', label: 'One topic' }]} />
          <span data-push=""><Button variant="ghost" disabled={!value.length} onClick={() => setValue([])}>Clear</Button></span>
        </Foot>
      </Window>
      <Muted>Sample reading list.</Muted>
    </Center>
  )
}

const owners = ['Emma Collins', 'Marcus Johnson', 'Ava Mitchell', 'Sofia Ramirez', 'Daniel Kim'].map((n) => ({ value: n, label: n, icon: person(n) }))

const archiveScopes = ['Projects', 'Files', 'Comments']

function ArchiveDemo() {
  const [picked, setPicked] = useState(['Projects'])
  const [status, run] = useSampleAction()
  const all = picked.length === archiveScopes.length
  return (
    <Center width="md">
      <Window title="Export archive" width="md">
        <Meta><Archive size={iconSize.sm} aria-hidden="true" /> Archived work stays read only in the export.</Meta>
        <div className={d.group} role="group" aria-label="Include in the export">
          <Checkbox label="Include everything archived" checked={all ? true : picked.length ? 'indeterminate' : false} onCheckedChange={() => setPicked(all ? [] : archiveScopes)} />
          <div className={d.indent}>
            {archiveScopes.map((scope) => <Checkbox key={scope} label={`Include archived ${scope.toLowerCase()}`} checked={picked.includes(scope)} onCheckedChange={(on) => setPicked(on === true ? [...picked, scope] : picked.filter((entry) => entry !== scope))} />)}
          </div>
        </div>
        <Foot>
          <Meta>{picked.length} of {archiveScopes.length} types included</Meta>
          <span data-push="" style={{ display: 'inline-flex', gap: 'var(--space-2)' }}>
            <Button variant="ghost" disabled={!picked.length} onClick={() => setPicked([])}>Reset</Button>
            <Button status={status} successLabel="Exported" disabled={!picked.length} onClick={() => run()}>Export</Button>
          </span>
        </Foot>
      </Window>
      <Muted>Sample export. Nothing is downloaded.</Muted>
    </Center>
  )
}

function ColorDemo() {
  const [hex, setHex] = useState('#2563EB') // token-ok: the sample colour is data passed through the picker, not a design value
  return (
    <Center width="md">
      <Window title="Appearance" width="md" className={d.roomy}>
        <div className={d.setrow}>
          <Title detail="Follows the device">Theme</Title>
          <span className={d.setval}>System</span>
        </div>
        <div className={d.setrow}>
          <Title detail="Links, focus and highlights">Accent</Title>
          <ColorPicker label="Accent" value={hex} onValueChange={setHex} />
        </div>
        <div className={d.previewBox}>
          <span className={d.previewLabel}>Preview</span>
          <p className={d.previewText}>The report is ready. <span className={d.previewLink} style={{ color: `color-mix(in oklab, ${hex} 72%, var(--foreground))` }}>Open the report</span> or share it with the team.</p>
          <span className={d.previewBtn} style={{ background: hex, color: `oklch(from ${hex} clamp(0, (0.66 - l) * 1000, 1) 0 0)` }}>{/* token-ok: black or white chosen from the picked colour */}Sample action</span>
        </div>
      </Window>
      <Muted>Sample settings. Nothing is applied.</Muted>
    </Center>
  )
}

function OwnerDemo() {
  const [status, run] = useSampleAction()
  return (
    <Center width="md">
      <Window title="New project" width="md" className={d.roomy}>
        <Input label="Project name" defaultValue="Atlas web app" />
        <Combobox label="Owner" options={owners} defaultValue="Emma Collins" description="The owner can manage billing and settings." />
        <Foot>
          <span data-push="" style={{ display: 'inline-flex', gap: 'var(--space-2)' }}>
            <Button variant="ghost">Cancel</Button>
            <Button status={status} successLabel="Created" onClick={() => run()}>Create project</Button>
          </span>
        </Foot>
      </Window>
      <Muted>Sample form. Nothing is created.</Muted>
    </Center>
  )
}

function TripDemo() {
  const today = useToday()
  const [picked, setPicked] = useState<Date | undefined>(undefined)
  const date = picked ?? (today ? addDays(today, 3) : undefined)
  return (
    <Center width="md">
      <Window title="Book a trip" width="md" className={d.roomy}>
        <Meta><Plane size={iconSize.sm} aria-hidden="true" /> Porto to New York · One way · 1 adult</Meta>
        <DatePicker label="Departure" value={date} onChange={setPicked} showToday presets={today ? [{ label: 'Tomorrow', date: addDays(today, 1) }, { label: 'In a week', date: addDays(today, 7) }, { label: 'In 30 days', date: addDays(today, 30) }] : undefined} />
        <Foot>
          <Meta>Economy · 1 bag included</Meta>
          <span data-push=""><Button>Search flights</Button></span>
        </Foot>
      </Window>
      <Muted>Sample search. No flights are booked.</Muted>
    </Center>
  )
}

function RangeDemo() {
  const today = useToday()
  const [picked, setPicked] = useState<DateRange | null | undefined>(undefined)
  const initial = useMemo<DateRange | null>(() => (today ? { start: addDays(today, -6), end: today } : null), [today])
  const range = picked === undefined ? initial : picked
  const days = range ? Math.round((range.end.getTime() - range.start.getTime()) / 86_400_000) + 1 : 0
  return (
    <Center width="lg">
      <Window title="Analytics" width="lg" className={cx(d.wide, d.roomy)}>
        <Row between>
          <Title detail={days ? `${days} days in range` : 'No range selected'}>Traffic</Title>
          <DateRangePicker value={range} onChange={setPicked} />
        </Row>
        <div className={d.stats}>
          {([['Visitors', days * 1783], ['Signups', days * 172], ['Projects started', days * 41]] as const).map(([label, n]) => (
            <div key={label} className={d.stat}>
              <strong>{n.toLocaleString('en-US')}</strong>
              <span>{label}</span>
            </div>
          ))}
        </div>
        <Lines count={2} />
      </Window>
      <Muted>Sample numbers. They scale with the range you pick.</Muted>
    </Center>
  )
}

function ElasticDemo() {
  const [v, set] = useState(64)
  return (
    <Center width="md">
      <Surface width="md">
        <div className={d.playerHead}>
          <span className={d.thumb} aria-hidden="true"><img src={art.dusk} alt="" draggable={false} /></span>
          <Title detail="Amber Meridian · sample album">Night Drive</Title>
          <span className={d.time}>2:41</span>
        </div>
        <div className={d.progress} aria-hidden="true"><div className={d.progressFill} /></div>
        <ElasticSlider label="Volume" value={v} onValueChange={set} format={(n) => `${n}%`} showValue startIcon={<Volume1 size={iconSize.md} aria-hidden="true" />} endIcon={<Volume2 size={iconSize.md} aria-hidden="true" />} />
      </Surface>
      <Muted>Sample player. Nothing plays.</Muted>
    </Center>
  )
}

const projects = [
  { id: '1', title: 'Atlas web app', meta: 'Updated today', group: 'Projects' },
  { id: '2', title: 'Borealis mobile', meta: 'Updated Monday', group: 'Projects' },
  { id: '3', title: 'Checkout redesign', meta: 'In review', group: 'Projects' },
  { id: '4', title: 'Brand guidelines', meta: 'Document', group: 'Files' },
  { id: '5', title: 'Launch notes', meta: 'Document', group: 'Files' },
]

function SearchDemo() {
  return (
    <Center width="lg">
      <Surface width="lg" className={d.wide}>
        <div className={d.bar}>
          <div className={d.barTitle}><Title detail="Sample workspace">Recent work</Title></div>
          <span className={d.searchHome}>
            <ExpandingSearch anchor="end" label="Search projects" items={projects} suggestions={projects.slice(0, 3)} />
          </span>
        </div>
        <ul className={s.list}>
          {projects.map((p) => (
            <li key={p.id} className={s.item}>
              <Avatar name={p.title} shape="square" size="sm" />
              <span>{p.title}</span>
              <span>{p.meta}</span>
            </li>
          ))}
        </ul>
      </Surface>
      <Muted>Sample projects. Search goes nowhere.</Muted>
    </Center>
  )
}

function DropzoneDemo() {
  const [status, run] = useSampleAction()
  return (
    <Center width="lg">
      <Window title="Upload assets" width="lg" className={d.wide}>
        <Meta><Folder size={iconSize.sm} aria-hidden="true" /> Adding to the brand kit</Meta>
        <FileDropzone
          description="Drop, paste or browse"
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
            { id: 'a', name: 'lounge.webp', size: 1_890_000, status: 'uploaded', preview: art.chair },
            { id: 'b', name: 'brand-guidelines.pdf', size: 2_520_000, status: 'uploaded' },
            { id: 'c', name: 'launch-video.mov', size: 9_010_000, status: 'failed', error: 'Connection lost', retryable: true },
          ]}
        />
        <Foot>
          <span data-push="" style={{ display: 'inline-flex', gap: 'var(--space-2)' }}>
            <Button variant="ghost">Cancel</Button>
            <Button status={status} successLabel="Attached" onClick={() => run()}>Attach files</Button>
          </span>
        </Foot>
      </Window>
      <Muted>Sample upload. Files never leave this page.</Muted>
    </Center>
  )
}

function FormFieldDemo() {
  const [name, setName] = useState('')
  const [state, setState] = useState<'idle' | 'error' | 'saved'>('idle')
  const submit = () => setState(/^\w{3,}$/.test(name) ? 'saved' : 'error')
  return (
    <Center width="md">
      <Window title="Profile" width="md">
        <div className={d.personRow}>
          <Avatar name="Chloe Nguyen" src={v2Avatar('Chloe Nguyen')} size="lg" />
          <Title detail="chloe@example.com · sample account">Chloe Nguyen</Title>
        </div>
        <form className={d.inlineForm} onSubmit={(e) => { e.preventDefault(); submit() }}>
          <FormField label="Username" required hint="Letters, numbers and underscores" error={state === 'error' ? 'Use at least 3 letters, numbers or underscores' : undefined} success={state === 'saved' ? 'Saved in this demo' : undefined}>
            {/* reuse-ok: this demo shows FormField dressing a native control */}
            <input value={name} placeholder="chloe_n" onChange={(e) => { setName(e.target.value); setState('idle') }} />
          </FormField>
          <Foot>
            <span data-push="" style={{ display: 'inline-flex', gap: 'var(--space-2)' }}>
              <Button type="button" variant="ghost">Cancel</Button>
              <Button type="submit"><User size={iconSize.md} aria-hidden="true" /> Save username</Button>
            </span>
          </Foot>
        </form>
      </Window>
      <Muted>Sample profile. Nothing is saved.</Muted>
    </Center>
  )
}

export const inputDemosA: Record<string, ComponentType> = {
  'billing-toggle': BillingDemo,
  calendar: CalendarDemo,
  checkbox: ArchiveDemo,
  'chip-group': ChipDemo,
  'color-picker': ColorDemo,
  combobox: OwnerDemo,
  'date-picker': TripDemo,
  'date-range-picker': RangeDemo,
  'elastic-slider': ElasticDemo,
  'expanding-search': SearchDemo,
  'file-dropzone': DropzoneDemo,
  'form-field': FormFieldDemo,
}
