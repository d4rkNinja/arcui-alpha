/** Demos for the input components histogram-slider to toggle-group, each composed as a fragment of a real product. */
import { iconSize } from '../design-system/tokens/tokens'
import { useEffect, useRef, useState, type ComponentType } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { AlignCenter, AlignLeft, AlignRight, Blend, Bold, Calendar, Check, ChevronDown, Code2, Copy, FileText, Italic, Keyboard, MapPin, Megaphone, Pencil, Redo2, RotateCcw, RotateCw, SquareRoundCorner, TextAlignJustify, Underline, Undo2 } from 'lucide-react'
import { enter } from '../design-system/motion/presets'
import { Button } from '../components/actions/button/button'
import { Avatar } from '../components/data-display/avatar/avatar'
import { RangeHistogramSlider } from '../components/inputs/range-histogram-slider/range-histogram-slider'
import { Rating } from '../components/inputs/rating/rating'
import { RichTextEditor, type RichTextEditorHandle } from '../components/inputs/rich-text-editor/rich-text-editor'
import { RulerSlider } from '../components/inputs/ruler-slider/ruler-slider'
import { ScrubInput } from '../components/inputs/scrub-input/scrub-input'
import { SearchField } from '../components/inputs/search-field/search-field'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { Select } from '../components/inputs/select/select'
import { ShortcutKeys, ShortcutList, ShortcutRecorder, usePressedKeys, type Platform } from '../components/inputs/shortcut-recorder/shortcut-recorder'
import { SignaturePad, type InkStroke } from '../components/inputs/signature-pad/signature-pad'
import { Slider } from '../components/inputs/slider/slider'
import { Switch } from '../components/inputs/switch/switch'
import { TagInput } from '../components/inputs/tag-input/tag-input'
import { Textarea } from '../components/inputs/textarea/textarea'
import { TimePicker } from '../components/inputs/time-picker/time-picker'
import { ToggleGroup, ToggleGroupItem } from '../components/inputs/toggle-group/toggle-group'
import { art } from '../utilities/art'
import { v2Avatar } from '../utilities/arc/v2-avatars'
import { Center, Column, Foot, Lines, Meta, Muted, Row, Surface, Title, Window } from './stage'
import c from './demo-inputs-c.module.css'

const later = (ms = 900) => new Promise<void>((resolve) => setTimeout(resolve, ms))
const usd = (n: number) => `$${n.toLocaleString('en-US')}`

/** A save that goes nowhere, so buttons can show their loading and success states honestly. */
function useSimulatedSave() {
  const [status, setStatus] = useState<'idle' | 'loading' | 'success'>('idle')
  const save = () => {
    setStatus('loading')
    void later(1000).then(() => setStatus('success')).then(() => later(1600)).then(() => setStatus('idle'))
  }
  return { status, save }
}

/* range-histogram-slider: a skewed distribution of 480 nightly prices, one fixed count per bar. */
const BARS = [0, 7, 30, 38, 56, 74, 68, 52, 36, 18, 20, 19, 17, 11, 8, 10, 9, 10, 12, 5, 4, 7, 7, 7, 4, 0, 6, 4, 4, 4, 4, 4, 4, 4, 0, 3, 0, 0, 0, 3]
const HIST_MIN = 30
const HIST_MAX = 600
const prices = (() => {
  const total = BARS.reduce((a, b) => a + b, 0)
  const counts = BARS.map((h) => Math.round((h * 480) / total))
  counts[5] += 480 - counts.reduce((a, b) => a + b, 0)
  const width = (HIST_MAX - HIST_MIN) / BARS.length
  return counts.flatMap((n, i) => Array.from({ length: n }, (_, k) => HIST_MIN + width * (i + (k + 0.5) / n)))
})()
const HIST_HOME: [number, number] = [80, 260]

function HistogramDemo() {
  const [range, setRange] = useState<[number, number]>(HIST_HOME)
  const count = prices.filter((p) => p >= range[0] && p <= range[1]).length
  const home = range[0] === HIST_HOME[0] && range[1] === HIST_HOME[1]
  return (
    <Center width="lg">
      <Window title="Stays in Lisbon" width="lg">
        <Meta><MapPin size={iconSize.sm} aria-hidden="true" /> Sep 12 to 19 · 2 guests · 480 sample stays</Meta>
        <RangeHistogramSlider label="Price per night" data={prices} min={HIST_MIN} max={HIST_MAX} step={10} bins={BARS.length} value={range} onValueChange={setRange} format={usd} />
        <Foot>
          <Muted><strong className={c.ink}>{count}</strong> of {prices.length} stays in range</Muted>
          <span data-push="" className={c.actions}>
            <Button variant="ghost" size="sm" disabled={home} onClick={() => setRange(HIST_HOME)}><RotateCcw size={iconSize.sm} aria-hidden="true" /> Reset</Button>
            <Button size="sm">Show {count} stays</Button>
          </span>
        </Foot>
      </Window>
      <Muted>Sample listings. The buttons go nowhere.</Muted>
    </Center>
  )
}

function RatingDemo() {
  const [value, setValue] = useState(0)
  const [sent, setSent] = useState(false)
  return (
    <Center width="lg">
      <Surface width="md">
        <Row>
          <span className={c.thumb}><img src={art.vase} alt="" draggable={false} /></span>
          <Title detail="Order 4821 · delivered Sep 12">Cobalt stoneware vase</Title>
        </Row>
        <div className={c.rule} />
        <Rating label="How was your order?" value={value} onChange={(v) => { setValue(v); setSent(false) }} valueLabels={['Poor', 'Fair', 'Good', 'Great', 'Excellent']} emptyLabel="Not rated" showValue allowHalf />
        <Foot>
          <Muted>Sample review</Muted>
          <span data-push=""><Button size="sm" disabled={!value || sent} onClick={() => setSent(true)}>{sent ? 'Thank you' : 'Submit review'}</Button></span>
        </Foot>
      </Surface>
      <Muted>Sample order. The review is not stored.</Muted>
    </Center>
  )
}

const noteStart = '# Release notes\n\nVersion 2.4 ships **Thursday**.\n\n- Export _one million_ rows\n- Save filters in shared views\n- Comment on [dashboards](https://example.com/changelog)'

function NotesDemo() {
  const editor = useRef<RichTextEditorHandle>(null)
  const [doc, setDoc] = useState({ html: '', markdown: noteStart, text: '' })
  const [history, setHistory] = useState({ canUndo: false, canRedo: false })
  const [format, setFormat] = useState('markdown')
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    const handle = editor.current
    if (handle) setDoc({ html: handle.getHTML(), markdown: handle.getMarkdown(), text: handle.getText() })
  }, [])
  const words = doc.text.split(/\s+/).filter(Boolean).length
  const output = format === 'markdown' ? doc.markdown : doc.html
  const copy = () => {
    void navigator.clipboard?.writeText(output).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500) }, () => undefined)
  }
  return (
    <Column width="xl">
      <div className={c.editorCard}>
        <div className={c.editorHead}>
          <FileText size={iconSize.sm} aria-hidden="true" />
          <Title detail="Draft · edited by Emma Collins">Release notes</Title>
          <span className={c.words}>{words} {words === 1 ? 'word' : 'words'}</span>
        </div>
        <div className={c.editorBar}>
          <Button variant="ghost" size="sm" aria-label="Undo" disabled={!history.canUndo} onClick={() => editor.current?.undo()}><Undo2 size={iconSize.md} /></Button>
          <Button variant="ghost" size="sm" aria-label="Redo" disabled={!history.canRedo} onClick={() => editor.current?.redo()}><Redo2 size={iconSize.md} /></Button>
          <Button variant="ghost" size="sm" aria-label="Reset to the starting notes" onClick={() => editor.current?.setMarkdown(noteStart)}><RotateCcw size={iconSize.md} /></Button>
        </div>
        <div className={c.editorBody}>
          <RichTextEditor ref={editor} aria-label="Release notes" defaultMarkdown={noteStart} onChange={(v) => setDoc({ html: v.html, markdown: v.markdown, text: v.text })} onHistoryChange={setHistory} />
        </div>
        <div className={c.outputBar}>
          <SegmentedControl label="Output format" value={format} onValueChange={setFormat} options={[{ value: 'markdown', label: 'Markdown' }, { value: 'html', label: 'HTML' }]} />
          <Button variant="ghost" size="sm" onClick={copy}>{copied ? <Check size={iconSize.md} /> : <Copy size={iconSize.md} />} {copied ? 'Copied' : 'Copy'}</Button>
        </div>
        <pre className={c.outputPre} tabIndex={0} aria-label="Output">{output}</pre>
      </div>
      <Muted>Sample document. Copy uses your real clipboard.</Muted>
    </Column>
  )
}

function RulerDemo() {
  const [cm, setCm] = useState(172)
  const { status, save } = useSimulatedSave()
  const inches = Math.round(cm / 2.54)
  return (
    <Center width="lg">
      <Surface width="md">
        <Row>
          <Avatar name="Emma Collins" src={v2Avatar('Emma Collins')} size="sm" />
          <Title detail="Used for size recommendations">Fit profile</Title>
        </Row>
        <div className={c.rule} />
        <RulerSlider label="Height" min={120} max={220} value={cm} onValueChange={setCm} unit="cm" />
        <Muted>{Math.floor(inches / 12)} ft {inches % 12} in</Muted>
        <Foot>
          <Muted>Drag the tape or use arrow keys</Muted>
          <span data-push=""><Button size="sm" status={status} successLabel="Saved" onClick={save}>Save</Button></span>
        </Foot>
      </Surface>
      <Muted>Sample profile. Nothing is stored.</Muted>
    </Center>
  )
}

function ScrubDemo() {
  const base = { x: 0, y: 0, w: 176, h: 132, r: 0, c: 18, o: 100 }
  const [v, set] = useState(base)
  const put = (key: keyof typeof base) => (n: number) => set((p) => ({ ...p, [key]: n }))
  const dirty = (Object.keys(base) as (keyof typeof base)[]).some((k) => v[k] !== base[k])
  return (
    <Center width="xl">
      <Window title="Inspector · Lounge chair" width="xl">
        <div className={c.scrubGrid}>
          <div className={c.scrubBoard}>
            <img className={c.scrubImage} src={art.chair} alt="Sample render of a lounge chair" draggable={false} style={{ width: v.w, height: v.h, borderRadius: v.c, opacity: v.o / 100, transform: `translate(${v.x}px, ${v.y}px) rotate(${v.r}deg)` }} />
            <span className={c.scrubChip}>{Math.round(v.w)} × {Math.round(v.h)}</span>
          </div>
          <div className={c.scrubPanel}>
            <ScrubInput label="X" size="sm" min={-80} max={80} unit="px" track value={v.x} onValueChange={put('x')} />
            <ScrubInput label="Y" size="sm" min={-80} max={80} unit="px" track value={v.y} onValueChange={put('y')} />
            <ScrubInput label="W" size="sm" min={24} max={280} unit="px" track value={v.w} onValueChange={put('w')} />
            <ScrubInput label="H" size="sm" min={24} max={220} unit="px" track value={v.h} onValueChange={put('h')} />
            <ScrubInput label={<RotateCw size={iconSize.md} aria-hidden="true" />} aria-label="Angle" size="sm" min={-180} max={180} unit="°" track value={v.r} onValueChange={put('r')} />
            <ScrubInput label={<SquareRoundCorner size={iconSize.md} aria-hidden="true" />} aria-label="Corner radius" size="sm" min={0} max={80} unit="px" track value={v.c} onValueChange={put('c')} />
            <div className={c.span}>
              <ScrubInput label={<Blend size={iconSize.md} aria-hidden="true" />} aria-label="Opacity" size="sm" min={0} max={100} unit="%" track value={v.o} onValueChange={put('o')} />
            </div>
          </div>
        </div>
        <Foot>
          <Muted>Drag a label to scrub, click to type</Muted>
          <span data-push=""><Button size="sm" variant="ghost" disabled={!dirty} onClick={() => set(base)}><RotateCcw size={iconSize.sm} aria-hidden="true" /> Reset</Button></span>
        </Foot>
      </Window>
      <Muted>Sample scene from a design tool.</Muted>
    </Center>
  )
}

const sampleProjects = [
  { id: 'atlas', title: 'Atlas web app', meta: 'Updated this week' },
  { id: 'mobile', title: 'Atlas mobile', meta: '12 open issues' },
  { id: 'billing', title: 'Billing portal', meta: 'In review' },
  { id: 'tokens', title: 'Design tokens', meta: 'Version 2.4' },
  { id: 'notes', title: 'Release notes', meta: 'Draft' },
]

function SearchDemo() {
  const [v, set] = useState('')
  const matches = sampleProjects.filter((p) => p.title.toLowerCase().includes(v.trim().toLowerCase()))
  return (
    <Center width="lg">
      <Window title="Projects" width="lg">
        <SearchField label="Search projects" placeholder="Project name" value={v} onValueChange={set} shortcut="/" resultCount={matches.length} />
        <ul className={c.rows}>
          <AnimatePresence initial={false} mode="popLayout">
            {matches.map((p) => (
              <motion.li key={p.id} layout="position" {...enter} className={c.rowItem}>
                <Avatar className={c.rowDot} name={p.title} size="sm" shape="square" />
                <span className={c.rowTitle}>{p.title}</span>
                <span className={c.rowMeta}>{p.meta}</span>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        {!matches.length && <Muted>No sample project matches “{v.trim()}”.</Muted>}
        <Foot>
          <Muted>Press / anywhere here to focus the field</Muted>
        </Foot>
      </Window>
      <Muted>Sample projects. Search filters this list only.</Muted>
    </Center>
  )
}

const segmentContent: Record<string, { rows: { id: string; title: string; meta: string }[]; empty: string }> = {
  review: {
    rows: [
      { id: 'r1', title: 'Hero copy revision', meta: 'Waits for review' },
      { id: 'r2', title: 'Checkout error states', meta: 'Waits for review' },
    ],
    empty: 'Nothing waits for review.',
  },
  activity: {
    rows: [
      { id: 'a1', title: 'Emma merged the tokens update', meta: '2 hours ago' },
      { id: 'a2', title: 'Marcus opened checkout error states', meta: 'Monday' },
      { id: 'a3', title: 'Ava commented on hero copy', meta: 'Friday' },
    ],
    empty: 'No activity yet.',
  },
  files: {
    rows: [
      { id: 'f1', title: 'checkout-specs.fig', meta: '4.2 MB' },
      { id: 'f2', title: 'error-states.md', meta: '18 KB' },
      { id: 'f3', title: 'hero-copy-v3.docx', meta: '92 KB' },
    ],
    empty: 'No files shared yet.',
  },
}

function SegmentedDemo() {
  const [v, set] = useState('review')
  const tab = segmentContent[v]
  return (
    <Center width="lg">
      <Window title="Checkout redesign" width="lg">
        <SegmentedControl fullWidth label="View" value={v} onValueChange={set} options={[{ value: 'review', label: 'Review' }, { value: 'activity', label: 'Activity' }, { value: 'files', label: 'Files' }]} />
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.ul key={v} {...enter} className={c.rows}>
            {tab.rows.map((r) => (
              <li key={r.id} className={c.rowItem}>
                <span className={c.rowTitle}>{r.title}</span>
                <span className={c.rowMeta}>{r.meta}</span>
              </li>
            ))}
          </motion.ul>
        </AnimatePresence>
        <Foot>
          <Muted>Sample project. Rows do not open.</Muted>
        </Foot>
      </Window>
    </Center>
  )
}

const teams = [{ value: 'design', label: 'Design', icon: <Pencil size={iconSize.sm} /> }, { value: 'eng', label: 'Engineering', icon: <Code2 size={iconSize.sm} /> }, { value: 'growth', label: 'Growth', icon: <Megaphone size={iconSize.sm} /> }]

function SelectDemo() {
  const [team, setTeam] = useState('design')
  const { status, save } = useSimulatedSave()
  return (
    <Center width="lg">
      <Surface width="md">
        <Title detail="Atlas web app">Transfer project</Title>
        <Muted>Choose the team that takes over. Members keep their roles, open issues move with the project.</Muted>
        <Select label="New team" value={team} onValueChange={setTeam} options={teams} />
        <Foot>
          <Muted>Sample transfer</Muted>
          <span data-push="" className={c.actions}>
            <Button size="sm" variant="ghost">Cancel</Button>
            <Button size="sm" status={status} successLabel="Transferred" onClick={save}>Transfer project</Button>
          </span>
        </Foot>
      </Surface>
      <Muted>Sample project. Nothing is transferred.</Muted>
    </Center>
  )
}

function ShortcutDemo() {
  const [platform, setPlatform] = useState<Platform>('other')
  const [command, setCommand] = useState<string | null>('mod+k')
  const [issue, setIssue] = useState<string | null>('alt+n')
  const [sidebar, setSidebar] = useState<string | null>('mod+.')
  const [open, setOpen] = useState(false)
  const held = usePressedKeys()
  const reset = () => { setCommand('mod+k'); setIssue('alt+n'); setSidebar('mod+.') }
  return (
    <Center width="lg">
      <Window title="Preferences" width="lg">
        <Row between>
          <Title detail="Stored in this demo only">Keyboard shortcuts</Title>
          <SegmentedControl label="Platform" value={platform} onValueChange={(next) => setPlatform(next as Platform)} options={[{ value: 'mac', label: 'Mac' }, { value: 'other', label: 'Windows' }]} />
        </Row>
        <div className={c.rows}>
          <div className={c.recorderRow}><ShortcutRecorder label="Command menu" platform={platform} value={command} onValueChange={setCommand} resetValue="mod+k" /></div>
          <div className={c.recorderRow}><ShortcutRecorder label="Create issue" platform={platform} value={issue} onValueChange={setIssue} resetValue="alt+n" /></div>
          <div className={c.recorderRow}><ShortcutRecorder label="Toggle sidebar" platform={platform} value={sidebar} onValueChange={setSidebar} resetValue="mod+." /></div>
        </div>
        {command
          ? <p className={c.test}>Press <ShortcutKeys shortcut={command} platform={platform} pressed={held} size="sm" /> to test it</p>
          : <Muted>Record a command menu shortcut to test it</Muted>}
        <Button className={c.all} variant="ghost" size="sm" aria-expanded={open} onClick={() => setOpen((o) => !o)}><Keyboard size={iconSize.md} /> All shortcuts <ChevronDown size={iconSize.sm} /></Button>
        {open && <ShortcutList platform={platform} searchable={false} groups={[{ label: 'Editor', items: [{ label: 'Save', shortcut: 'mod+s' }, { label: 'Duplicate', shortcut: 'mod+d' }] }, { label: 'Navigation', items: [{ label: 'Go to inbox', shortcut: 'alt+i' }, { label: 'Search', shortcut: 'mod+k' }] }]} />}
        <Foot>
          <Muted>Sample shortcuts</Muted>
          <span data-push=""><Button size="sm" variant="ghost" onClick={reset}><RotateCcw size={iconSize.sm} aria-hidden="true" /> Reset all</Button></span>
        </Foot>
      </Window>
    </Center>
  )
}

function SignatureDemo() {
  const [strokes, setStrokes] = useState<InkStroke[]>([])
  const [signed, setSigned] = useState(false)
  return (
    <Center width="xl">
      <Window title="Consulting agreement" width="xl">
        <Meta><FileText size={iconSize.sm} aria-hidden="true" /> Sample document · 6 pages · signing page</Meta>
        <Lines count={3} />
        <SignaturePad signer="Emma Collins" onChange={(next) => { setStrokes(next); setSigned(false) }} />
        <Foot>
          <Muted>Sample agreement</Muted>
          <span data-push="" className={c.actions}>
            <Button size="sm" variant="ghost">Decline</Button>
            <Button size="sm" disabled={!strokes.length || signed} onClick={() => setSigned(true)}>{signed ? 'Signed (simulated)' : 'Sign agreement'}</Button>
          </span>
        </Foot>
      </Window>
      <Muted>Nothing is submitted. Ink stays in this demo.</Muted>
    </Center>
  )
}

const SLIDER_HOME: [number, number] = [2000, 8000]

function SliderDemo() {
  const [mode, setMode] = useState('range')
  const [range, setRange] = useState<[number, number]>(SLIDER_HOME)
  const [one, setOne] = useState(5000)
  const count = mode === 'range' ? Math.round((range[1] - range[0]) / 260) : Math.round(one / 310)
  const reset = () => { setRange(SLIDER_HOME); setOne(5000) }
  return (
    <Center width="lg">
      <Window title="Studio search" width="lg">
        <Meta><MapPin size={iconSize.sm} aria-hidden="true" /> Copenhagen · 32 sample studios with desks</Meta>
        <div className={c.selfStart}><SegmentedControl label="Slider type" value={mode} onValueChange={setMode} options={[{ value: 'range', label: 'Range' }, { value: 'single', label: 'Single' }]} /></div>
        {mode === 'range'
          ? <Slider<[number, number]> key="range" label="Budget per month" min={0} max={10000} step={100} value={range} onValueChange={setRange} format={usd} />
          : <Slider<number> key="single" label="Budget per month" min={0} max={10000} step={100} value={one} onValueChange={setOne} format={usd} />}
        <Foot>
          <Muted><strong className={c.ink}>{count}</strong> of 32 studios in range</Muted>
          <span data-push="" className={c.actions}>
            <Button variant="ghost" size="sm" onClick={reset}><RotateCcw size={iconSize.sm} aria-hidden="true" /> Reset</Button>
            <Button size="sm">Show {count} studios</Button>
          </span>
        </Foot>
      </Window>
      <Muted>Sample listings. Counts are approximate.</Muted>
    </Center>
  )
}

const noticeRows = [
  { key: 'digest', label: 'Weekly digest', description: 'A summary every Monday.', on: true },
  { key: 'news', label: 'Product news', description: 'New features, about once a month.', on: false },
  { key: 'usage', label: 'Usage report', description: 'How your team uses the workspace.', on: true },
] as const

function SwitchDemo() {
  const [on, setOn] = useState<Record<string, boolean>>(() => Object.fromEntries(noticeRows.map((r) => [r.key, r.on])))
  const [saving, setSaving] = useState<string | null>(null)
  const change = (key: string) => (next: boolean) => {
    setOn((p) => ({ ...p, [key]: next }))
    setSaving(key)
    void later(900).then(() => setSaving((s) => (s === key ? null : s)))
  }
  return (
    <Center width="lg">
      <Window title="Notifications" width="lg">
        <div className={c.rows}>
          {noticeRows.map((r) => (
            <div key={r.key} className={c.settingRow}>
              <Switch labelPosition="start" label={r.label} description={r.description} checked={on[r.key]} loading={saving === r.key} onCheckedChange={change(r.key)} />
            </div>
          ))}
        </div>
        <Foot>
          <Muted>Changes save in this demo only</Muted>
        </Foot>
      </Window>
      <Muted>Sample preferences. The spinner is the saving state.</Muted>
    </Center>
  )
}

function TagDemo() {
  const [emails, setEmails] = useState(['emma@studio.com', 'marcus@studio.com'])
  const [sent, setSent] = useState(false)
  return (
    <Center width="lg">
      <Window title="Share Atlas web app" width="lg">
        <Row>
          <Avatar name="Ava Mitchell" src={v2Avatar('Ava Mitchell')} size="sm" />
          <Title detail="Ava Mitchell owns this project">Invite teammates</Title>
        </Row>
        <TagInput label="Email addresses" value={emails} onValueChange={(next) => { setEmails(next); setSent(false) }} placeholder="name@studio.com" description="Enter to add, Backspace twice to remove." />
        <Foot>
          <Muted>Sample invite</Muted>
          <span data-push=""><Button size="sm" disabled={!emails.length || sent} onClick={() => setSent(true)}>{sent ? 'Invites sent (simulated)' : `Send ${emails.length || ''} ${emails.length === 1 ? 'invite' : 'invites'}`}</Button></span>
        </Foot>
      </Window>
      <Muted>Sample sharing. No email leaves this demo.</Muted>
    </Center>
  )
}

function TextareaDemo() {
  const [note, setNote] = useState('Review the new checkout flow on Friday. Error states still need copy, and the empty cart illustration is missing.')
  const { status, save } = useSimulatedSave()
  return (
    <Center width="lg">
      <Window title="Handoff notes" width="lg">
        <Row>
          <Avatar name="Marcus Johnson" src={v2Avatar('Marcus Johnson')} size="sm" />
          <Title detail="Marcus picks this up on Monday">Note for the next shift</Title>
        </Row>
        <Textarea label="Note" rows={4} value={note} onChange={(e) => setNote(e.target.value)} />
        <Foot>
          <Muted>Sample note</Muted>
          <span data-push=""><Button size="sm" status={status} successLabel="Saved" disabled={!note.trim()} onClick={save}>Save note</Button></span>
        </Foot>
      </Window>
      <Muted>Sample handoff. The note is not stored.</Muted>
    </Center>
  )
}

const endTime = (start: string) => {
  const [h = 0, m = 0] = start.split(':').map(Number)
  const end = (h * 60 + m + 30) % (24 * 60)
  const hours = Math.floor(end / 60)
  const minutes = end % 60
  const ampm = hours >= 12 ? 'PM' : 'AM'
  const hour12 = hours % 12 || 12
  return `${hour12}:${String(minutes).padStart(2, '0')} ${ampm}`
}

function TimeDemo() {
  const [time, setTime] = useState('09:30')
  const [booked, setBooked] = useState(false)
  return (
    <Center width="lg">
      <Surface width="md">
        <Title detail="With the platform team">Design review</Title>
        <Meta><Calendar size={iconSize.sm} aria-hidden="true" /> Thursday, September 18 · 30 minutes</Meta>
        <div className={c.rule} />
        <TimePicker label="Start time" value={time} onChange={(v) => { setTime(v); setBooked(false) }} minuteStep={15} />
        <Foot>
          <Muted>Ends {endTime(time)} · GMT+2</Muted>
          <span data-push=""><Button size="sm" onClick={() => setBooked(true)} disabled={booked}>{booked ? 'Scheduled (simulated)' : 'Schedule'}</Button></span>
        </Foot>
      </Surface>
      <Muted>Sample event. Nothing is booked.</Muted>
    </Center>
  )
}

function ToggleDemo() {
  const [styles, setStyles] = useState<string[]>(['bold'])
  const [align, setAlign] = useState('left')
  return (
    <Center width="xl">
      <Window title="Spring release notes" width="xl">
        <div className={c.toolbar}>
          <ToggleGroup type="multiple" value={styles} onValueChange={setStyles} label="Text style">
            <ToggleGroupItem value="bold" label="Bold"><Bold size={iconSize.md} /></ToggleGroupItem>
            <ToggleGroupItem value="italic" label="Italic"><Italic size={iconSize.md} /></ToggleGroupItem>
            <ToggleGroupItem value="underline" label="Underline"><Underline size={iconSize.md} /></ToggleGroupItem>
          </ToggleGroup>
          <span className={c.toolbarRule} aria-hidden="true" />
          <ToggleGroup type="single" value={align} onValueChange={(v) => v && setAlign(v)} label="Alignment">
            <ToggleGroupItem value="left" label="Align left"><AlignLeft size={iconSize.md} /></ToggleGroupItem>
            <ToggleGroupItem value="center" label="Align center"><AlignCenter size={iconSize.md} /></ToggleGroupItem>
            <ToggleGroupItem value="right" label="Align right"><AlignRight size={iconSize.md} /></ToggleGroupItem>
            <ToggleGroupItem value="justify" label="Justify"><TextAlignJustify size={iconSize.md} /></ToggleGroupItem>
          </ToggleGroup>
        </div>
        <div className={c.page}>
          <p className={c.pageText} style={{ textAlign: align as 'left', fontWeight: styles.includes('bold') ? 'var(--weight-medium)' : undefined, fontStyle: styles.includes('italic') ? 'italic' : undefined, textDecoration: styles.includes('underline') ? 'underline' : undefined }}>
            Search is faster and the sidebar remembers where you left off. Both changes are in the spring release.
          </p>
          <Lines count={2} />
        </div>
        <Foot>
          <Muted>Sample document. Formatting is visual only.</Muted>
        </Foot>
      </Window>
    </Center>
  )
}

export const inputDemosC: Record<string, ComponentType> = {
  'range-histogram-slider': HistogramDemo,
  rating: RatingDemo,
  'rich-text-editor': NotesDemo,
  'ruler-slider': RulerDemo,
  'scrub-input': ScrubDemo,
  'search-field': SearchDemo,
  'segmented-control': SegmentedDemo,
  select: SelectDemo,
  'shortcut-recorder': ShortcutDemo,
  'signature-pad': SignatureDemo,
  slider: SliderDemo,
  switch: SwitchDemo,
  'tag-input': TagDemo,
  textarea: TextareaDemo,
  'time-picker': TimeDemo,
  'toggle-group': ToggleDemo,
}
