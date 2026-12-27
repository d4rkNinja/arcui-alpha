/** Demos for the first group of vendored input components, matched to the reference previews. */
import { iconSize } from '../design-system/tokens/tokens'
import { useMemo, useState, type ComponentType } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { User, Volume1, Volume2 } from 'lucide-react'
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
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { art } from '../utilities/art'
import { v2Avatar } from '../utilities/arc/v2-avatars'
import { useToday } from '../utilities/arc/use-today'
import { Center, Column, Surface, Title } from './stage'
import d from './demo-inputs-a.module.css'

const usd = (n: number) => `$${n.toLocaleString('en-US')}`
const person = (name: string) => <Avatar name={name} src={v2Avatar(name)} size="sm" />
const addDays = (date: Date, n: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + n)

function BillingDemo() {
  const [period, setPeriod] = useState('yearly')
  const yearly = period === 'yearly'
  return (
    <Surface width="lg" style={{ maxWidth: 'calc(var(--unit) * 144)' }}>
      <div className={d.controls}><Title>Plans</Title><BillingToggle value={period} onValueChange={setPeriod} /></div>
      <ul className={d.plans}>
        {([['Solo', 'Personal', 10], ['Team', 'Up to 20 seats', 20], ['Company', 'SSO and audit logs', 40]] as const).map(([name, note, price]) => (
          <li key={name} className={d.plan}>
            <Title detail={note}>{name}</Title>
            <div className={d.price}>
              <BillingPrice amount={yearly ? price * 0.8 : price} was={yearly ? price : undefined} period="/ mo" />
              <span>{yearly ? `${usd(price * 0.8 * 12)} billed yearly` : 'Billed monthly'}</span>
            </div>
          </li>
        ))}
      </ul>
    </Surface>
  )
}

function CalendarDemo() {
  const today = useToday()
  const [picked, setPicked] = useState<Date | undefined>(undefined)
  const day = picked ?? (today ? addDays(today, 3) : undefined)
  return (
    <Center>
      <Surface width="sm" style={{ maxWidth: 'calc(var(--unit) * 94)' }}>
        <Calendar value={day} onChange={setPicked} minDate={today} showToday />
      </Surface>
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
    <Column width="lg" style={{ maxWidth: 'calc(var(--unit) * 144)' }}>
      <ChipGroup label="Topics" multiple={multiple} options={topics.map((t) => ({ value: t, label: t }))} value={value} onValueChange={setValue} maxVisible={6} />
      <Surface width="lg" style={{ maxWidth: 'calc(var(--unit) * 144)', padding: 'var(--space-2) var(--space-3)' }}>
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
      </Surface>
      <div className={d.controls}>
        <SegmentedControl label="Selection mode" value={mode} onValueChange={changeMode} options={[{ value: 'any', label: 'Any topic' }, { value: 'one', label: 'One topic' }]} />
        <Button variant="ghost" onClick={() => setValue([])}>Clear</Button>
      </div>
    </Column>
  )
}

const owners = ['Emma Collins', 'Marcus Johnson', 'Ava Mitchell', 'Sofia Ramirez', 'Daniel Kim'].map((n) => ({ value: n, label: n, icon: person(n) }))

const archiveScopes = ['Projects', 'Files', 'Comments']

function ArchiveDemo() {
  const [picked, setPicked] = useState(['Projects'])
  const all = picked.length === archiveScopes.length
  return (
    <Center>
      <Column width="sm">
        <Checkbox label="Include everything archived" description="Archived work stays read only." checked={all ? true : picked.length ? 'indeterminate' : false} onCheckedChange={() => setPicked(all ? [] : archiveScopes)} />
        {archiveScopes.map((scope) => <Checkbox key={scope} label={`Include archived ${scope.toLowerCase()}`} checked={picked.includes(scope)} onCheckedChange={(on) => setPicked(on === true ? [...picked, scope] : picked.filter((entry) => entry !== scope))} />)}
      </Column>
    </Center>
  )
}

function LaunchDateDemo() {
  const today = useToday()
  const [picked, setPicked] = useState<Date | undefined>(undefined)
  const date = picked ?? (today ? addDays(today, 3) : undefined)
  return <Column width="md" className={d.top} style={{ maxWidth: 'calc(var(--unit) * 85)' }}><DatePicker label="Launch date" value={date} onChange={setPicked} showToday presets={today ? [{ label: 'Tomorrow', date: addDays(today, 1) }, { label: 'In a week', date: addDays(today, 7) }, { label: 'In 30 days', date: addDays(today, 30) }] : undefined} /></Column>
}

function RangeDemo() {
  const today = useToday()
  const [picked, setPicked] = useState<DateRange | null | undefined>(undefined)
  const initial = useMemo<DateRange | null>(() => (today ? { start: addDays(today, -6), end: today } : null), [today])
  const range = picked === undefined ? initial : picked
  const days = range ? Math.round((range.end.getTime() - range.start.getTime()) / 86_400_000) + 1 : 0
  return (
    <Center className={d.top}>
      <DateRangePicker value={range} onChange={setPicked} />
      <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>{days ? `${days} days selected` : 'Pick a start and an end, or a preset'}</p>
    </Center>
  )
}

function ElasticDemo() {
  const [v, set] = useState(64)
  return (
    <Column width="md" style={{ maxWidth: 'calc(var(--unit) * 95)' }}>
      <ElasticSlider label="Volume" value={v} onValueChange={set} format={(n) => `${n}%`} startIcon={<Volume1 size={iconSize.lg} />} endIcon={<Volume2 size={iconSize.lg} />} />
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
    <Column width="lg" style={{ maxWidth: 'calc(var(--unit) * 136)' }}>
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
    </Column>
  )
}

function FormFieldDemo() {
  const [name, setName] = useState('')
  const [state, setState] = useState<'idle' | 'error' | 'saved'>('idle')
  const submit = () => setState(/^\w{3,}$/.test(name) ? 'saved' : 'error')
  return (
    <Surface className={d.narrow}>
      <FormField label="Username" required hint="Letters, numbers and underscores" error={state === 'error' ? 'Use at least 3 letters, numbers or underscores' : undefined} success={state === 'saved' ? 'Saved in this demo' : undefined}>
        {/* reuse-ok: this demo shows FormField dressing a native control */}
        <input value={name} placeholder="chloe_n" onChange={(e) => { setName(e.target.value); setState('idle') }} />
      </FormField>
      <Button onClick={submit}><User size={iconSize.md} /> Save username</Button>
    </Surface>
  )
}

export const inputDemosA: Record<string, ComponentType> = {
  'billing-toggle': BillingDemo,
  calendar: CalendarDemo,
  checkbox: ArchiveDemo,
  'chip-group': ChipDemo,
  'color-picker': () => <Column width="md" style={{ maxWidth: 'calc(var(--unit) * 75)' }}><div className={d.top}><ColorPicker label="Accent" /></div></Column>,
  combobox: () => <Column width="lg" style={{ maxWidth: 'calc(var(--unit) * 135)' }}><Combobox label="Owner" options={owners} defaultValue="Emma Collins" /></Column>,
  'date-picker': LaunchDateDemo,
  'date-range-picker': RangeDemo,
  'elastic-slider': ElasticDemo,
  'expanding-search': () => <Center><ExpandingSearch anchor="center" label="Search projects" items={projects} suggestions={projects.slice(0, 3)} /></Center>,
  'file-dropzone': DropzoneDemo,
  'form-field': FormFieldDemo,
}
