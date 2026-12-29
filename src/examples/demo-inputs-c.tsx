/** Demos for the input components histogram-slider to toggle-group, each shown at a comfortable size with its variants one click away. */
import { iconSize } from '../design-system/tokens/tokens'
import { useEffect, useRef, useState, type ComponentType } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { AlignCenter, AlignLeft, AlignRight, Blend, Bold, Check, ChevronDown, Code2, Copy, Italic, Keyboard, Megaphone, Pencil, Redo2, RotateCcw, RotateCw, SquareRoundCorner, TextAlignJustify, Underline, Undo2 } from 'lucide-react'
import { collapse, enter } from '../design-system/motion/presets'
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
import { GlideHighlight } from '../design-system/motion/indicator'
import c from './demo-inputs-c.module.css'

const later = (ms = 900) => new Promise<void>((resolve) => setTimeout(resolve, ms))
const usd = (n: number) => `$${n.toLocaleString('en-US')}`

const Note = ({ children }: { children: string }) => <p className={c.note}>{children}</p>

/** The variant switch every demo uses. */
function Modes({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: string[] }) {
  return <div className={c.modes}><SegmentedControl label={label} value={value} onValueChange={onChange} options={options.map((o) => ({ value: o, label: o }))} /></div>
}

/** A save that goes nowhere, so buttons can show their loading and success states honestly. */
function useSimulatedSave() {
  const [status, setStatus] = useState<'idle' | 'loading' | 'success'>('idle')
  const save = () => {
    setStatus('loading')
    void later(1000).then(() => setStatus('success')).then(() => later(1600)).then(() => setStatus('idle'))
  }
  return { status, save }
}

/* range-histogram-slider: a skewed distribution of 480 invoice amounts, one fixed count per bar. */
const BARS = [0, 7, 30, 38, 56, 74, 68, 52, 36, 18, 20, 19, 17, 11, 8, 10, 9, 10, 12, 5, 4, 7, 7, 7, 4, 0, 6, 4, 4, 4, 4, 4, 4, 4, 0, 3, 0, 0, 0, 3]
const HIST_MIN = 0
const HIST_MAX = 8000
const amounts = (() => {
  const total = BARS.reduce((a, b) => a + b, 0)
  const counts = BARS.map((h) => Math.round((h * 480) / total))
  counts[5] += 480 - counts.reduce((a, b) => a + b, 0)
  const width = (HIST_MAX - HIST_MIN) / BARS.length
  return counts.flatMap((n, i) => Array.from({ length: n }, (_, k) => HIST_MIN + width * (i + (k + 0.5) / n)))
})()
const HIST_HOME: [number, number] = [600, 3200]

function HistogramDemo() {
  const [range, setRange] = useState<[number, number]>(HIST_HOME)
  const { status, save } = useSimulatedSave()
  const count = amounts.filter((p) => p >= range[0] && p <= range[1]).length
  const home = range[0] === HIST_HOME[0] && range[1] === HIST_HOME[1]
  return (
    <div className={c.scene}>
      <div className={c.panel}>
        <RangeHistogramSlider label="Invoice amount" data={amounts} min={HIST_MIN} max={HIST_MAX} step={100} bins={BARS.length} value={range} onValueChange={setRange} format={usd} countLabel="invoices" />
        <div className={c.actionsEnd}>
          <Button variant="ghost" disabled={home} onClick={() => setRange(HIST_HOME)}><RotateCcw size={iconSize.sm} aria-hidden="true" /> Reset</Button>
          <Button status={status} successLabel="Applied" disabled={!count} onClick={save}>Apply filter</Button>
        </div>
      </div>
      <Note>Sample invoices. Applying the filter is simulated.</Note>
    </div>
  )
}

function RatingDemo() {
  const [value, setValue] = useState(0)
  const [comment, setComment] = useState('')
  const { status, save } = useSimulatedSave()
  return (
    <div className={`${c.scene} ${c.narrow}`}>
      <div className={c.panel}>
        <div className={c.person}>
          <Avatar name="Priya Nair" />
          <p><strong>Priya Nair</strong> closed ticket 2481, Export fails on large reports</p>
        </div>
        <Rating size="lg" label="How was the support?" value={value} onChange={setValue} valueLabels={['Poor', 'Fair', 'Good', 'Great', 'Excellent']} emptyLabel="Not rated" showValue />
        <AnimatePresence initial={false}>
          {value > 0 && (
            <motion.div key="follow" className={c.follow} {...collapse}>
              <div className={c.followBody}>
                <Textarea label={value > 3 ? 'What worked well?' : 'What should we fix?'} rows={2} autoResize value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Optional" />
                <div className={c.actionsEnd}><Button status={status} successLabel="Sent" onClick={save}>Send feedback</Button></div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <div className={c.average}><Rating size="sm" label="Team average this month" value={4.5} readOnly allowHalf showValue /></div>
      </div>
      <Note>Sample ticket. Feedback is not stored.</Note>
    </div>
  )
}

const noteStart = '# Release notes\n\nVersion 3.2 goes out on **Tuesday**.\n\n- Schedule reports _weekly or monthly_\n- Reassign tickets in bulk\n- Read the new [API guide](https://example.com/docs)'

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
    <div className={`${c.scene} ${c.wide}`}>
      <div className={c.editorCard}>
        <div className={c.editorBar}>
          <Button variant="ghost" size="sm" aria-label="Undo" disabled={!history.canUndo} onClick={() => editor.current?.undo()}><Undo2 size={iconSize.md} /></Button>
          <Button variant="ghost" size="sm" aria-label="Redo" disabled={!history.canRedo} onClick={() => editor.current?.redo()}><Redo2 size={iconSize.md} /></Button>
          <Button variant="ghost" size="sm" aria-label="Reset to the starting notes" onClick={() => editor.current?.setMarkdown(noteStart)}><RotateCcw size={iconSize.md} /></Button>
          <span className={c.words}>{words} {words === 1 ? 'word' : 'words'}</span>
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
      <Note>Sample document. Copy uses your real clipboard.</Note>
    </div>
  )
}

function RulerDemo() {
  const [limit, setLimit] = useState(450)
  const [saved, setSaved] = useState(450)
  const { status, save } = useSimulatedSave()
  return (
    <div className={c.scene}>
      <div className={c.panel}>
        <div>
          <h3 className={c.title}>Spend alert</h3>
          <p className={c.lede}>The workspace owner gets an email when monthly usage passes this amount.</p>
        </div>
        <RulerSlider label="Alert me at" min={0} max={2000} step={10} value={limit} onValueChange={setLimit} format={usd} />
        <div className={c.result}>
          <span>This month so far <span className={c.ink}>$312</span></span>
          <span className={c.actions}><Button status={status} successLabel="Saved" disabled={status === 'idle' && limit === saved} onClick={() => { setSaved(limit); save() }}>Save alert</Button></span>
        </div>
      </div>
      <Note>Sample usage. The alert is not sent.</Note>
    </div>
  )
}

function ScrubDemo() {
  const base = { x: 0, y: 0, w: 192, h: 144, r: 0, c: 18, o: 100 }
  const [v, set] = useState(base)
  const put = (key: keyof typeof base) => (n: number) => set((p) => ({ ...p, [key]: n }))
  const dirty = (Object.keys(base) as (keyof typeof base)[]).some((k) => v[k] !== base[k])
  return (
    <div className={c.scene}>
      <div className={c.scrubBoard}>
        <img className={c.scrubImage} src={art.chair} alt="Sample render of a lounge chair" draggable={false} style={{ width: v.w, height: v.h, borderRadius: v.c, opacity: v.o / 100, transform: `translate(${v.x}px, ${v.y}px) rotate(${v.r}deg)` }} />
        <span className={c.scrubChip}>{Math.round(v.w)} × {Math.round(v.h)}</span>
      </div>
      <div className={c.panel}>
        <div className={c.result}>
          <h3 className={c.title}>Frame</h3>
          <span className={c.actions}><Button size="sm" variant="ghost" disabled={!dirty} onClick={() => set(base)}><RotateCcw size={iconSize.sm} aria-hidden="true" /> Reset</Button></span>
        </div>
        <div className={c.scrubPanel}>
          <ScrubInput label="X" min={-80} max={80} unit="px" track value={v.x} onValueChange={put('x')} />
          <ScrubInput label="Y" min={-80} max={80} unit="px" track value={v.y} onValueChange={put('y')} />
          <ScrubInput label="W" min={24} max={280} unit="px" track value={v.w} onValueChange={put('w')} />
          <ScrubInput label="H" min={24} max={220} unit="px" track value={v.h} onValueChange={put('h')} />
          <ScrubInput label={<RotateCw size={iconSize.md} aria-hidden="true" />} aria-label="Angle" min={-180} max={180} unit="°" track value={v.r} onValueChange={put('r')} />
          <ScrubInput label={<SquareRoundCorner size={iconSize.md} aria-hidden="true" />} aria-label="Corner radius" min={0} max={80} unit="px" track value={v.c} onValueChange={put('c')} />
          <div className={c.span}>
            <ScrubInput label={<Blend size={iconSize.md} aria-hidden="true" />} aria-label="Opacity" min={0} max={100} unit="%" track value={v.o} onValueChange={put('o')} />
          </div>
        </div>
      </div>
    </div>
  )
}

const sampleProjects = [
  { id: 'atlas', title: 'Atlas web app', meta: 'Updated today' },
  { id: 'mobile', title: 'Atlas mobile', meta: '12 open issues' },
  { id: 'billing', title: 'Billing portal', meta: 'In review' },
  { id: 'tokens', title: 'Design tokens', meta: 'Version 2.4' },
  { id: 'notes', title: 'Release notes', meta: 'Draft' },
]

/** The part of a title that matched, so the reason a row stayed is visible. */
function Match({ text, query }: { text: string; query: string }) {
  const at = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1
  if (at < 0) return <>{text}</>
  return <>{text.slice(0, at)}<mark className={c.mark}>{text.slice(at, at + query.length)}</mark>{text.slice(at + query.length)}</>
}

function SearchDemo() {
  const [v, setV] = useState('')
  const [query, setQuery] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setQuery(v.trim()), 350)
    return () => clearTimeout(timer)
  }, [v])
  const loading = v.trim() !== query
  const matches = sampleProjects.filter((p) => p.title.toLowerCase().includes(query.toLowerCase()))
  return (
    <div className={c.scene}>
      <div className={c.panel}>
        <SearchField label="Find a project" placeholder="Filter by name" value={v} onValueChange={setV} shortcut="/" loading={loading} resultCount={matches.length} />
        <ul className={c.rows}>
          <GlideHighlight hover="li" className={c.highlight} />
          <AnimatePresence initial={false} mode="popLayout">
            {matches.map((p) => (
              <motion.li key={p.id} layout="position" {...enter} className={c.rowItem}>
                <Avatar name={p.title} size="sm" shape="square" />
                <span className={c.rowTitle}><Match text={p.title} query={query} /></span>
                <span className={c.rowMeta}>{p.meta}</span>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        {!matches.length && (
          <div className={c.empty}>
            <p>No project matches “{query}”.</p>
            <Button variant="soft" size="sm" onClick={() => setV('')}>Clear search</Button>
          </div>
        )}
      </div>
      <Note>Sample projects. The search delay is simulated.</Note>
    </div>
  )
}

const segmentContent: Record<string, { id: string; title: string; meta: string }[]> = {
  tasks: [
    { id: 'r1', title: 'Checkout error states', meta: 'Ava Chen' },
    { id: 'r2', title: 'Pricing page copy', meta: 'Marcus Reed' },
    { id: 'r3', title: 'Invite flow on mobile', meta: 'Priya Nair' },
  ],
  updates: [
    { id: 'a1', title: 'Priya merged the tokens update', meta: '2 hours ago' },
    { id: 'a2', title: 'Marcus opened checkout errors', meta: 'Monday' },
    { id: 'a3', title: 'Ava commented on pricing copy', meta: 'Friday' },
  ],
  docs: [
    { id: 'f1', title: 'checkout-specs.fig', meta: '4.2 MB' },
    { id: 'f2', title: 'error-states.md', meta: '18 KB' },
    { id: 'f3', title: 'pricing-copy-v3.docx', meta: '92 KB' },
  ],
}

function SegmentedDemo() {
  const [v, set] = useState('tasks')
  return (
    <div className={c.scene}>
      <div className={c.panel}>
        <h3 className={c.title}>Atlas web app</h3>
        <SegmentedControl size="lg" fullWidth label="Project view" value={v} onValueChange={set} options={[
          { value: 'tasks', label: 'Tasks', accessory: <span className={c.count}>3</span> },
          { value: 'updates', label: 'Updates' },
          { value: 'docs', label: 'Docs', accessory: <span className={c.count}>12</span> },
        ]} />
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.ul key={v} {...enter} className={c.list}>
            {segmentContent[v]!.map((r) => (
              <li key={r.id}>
                <span className={c.rowTitle}>{r.title}</span>
                <span className={c.rowMeta}>{r.meta}</span>
              </li>
            ))}
          </motion.ul>
        </AnimatePresence>
      </div>
      <Note>Sample project.</Note>
    </div>
  )
}

const teams = [{ value: 'design', label: 'Design', icon: <Pencil size={iconSize.sm} /> }, { value: 'eng', label: 'Engineering', icon: <Code2 size={iconSize.sm} /> }, { value: 'growth', label: 'Growth', icon: <Megaphone size={iconSize.sm} /> }]

const roles = [
  { value: 'viewer', label: 'Viewer', description: 'Can read and comment' },
  { value: 'editor', label: 'Editor', description: 'Can change projects' },
  { value: 'admin', label: 'Admin', description: 'Can manage members and billing' },
]

function SelectDemo() {
  const [team, setTeam] = useState('design')
  const [role, setRole] = useState('')
  const { status, save } = useSimulatedSave()
  return (
    <div className={`${c.scene} ${c.narrow}`}>
      <div className={c.panel}>
        <div>
          <h3 className={c.title}>Add Ava Chen</h3>
          <p className={c.lede}>ava@northwind.co</p>
        </div>
        <Select label="Team" value={team} onValueChange={setTeam} options={teams} />
        <Select label="Role" placeholder="Choose a role" value={role} onValueChange={setRole} options={roles} />
        <Select label="Data region" defaultValue="eu" options={[{ value: 'eu', label: 'Europe' }]} disabled description="Set by your workspace plan." />
        <Button status={status} successLabel="Member added" disabled={!role} onClick={save}>Add member</Button>
      </div>
      <Note>Sample workspace. No one is added.</Note>
    </div>
  )
}

function ShortcutDemo() {
  const [platform, setPlatform] = useState<Platform>('other')
  const [command, setCommand] = useState<string | null>('mod+k')
  const [issue, setIssue] = useState<string | null>('alt+n')
  const [sidebar, setSidebar] = useState<string | null>('mod+.')
  const [open, setOpen] = useState(false)
  const held = usePressedKeys()
  const dirty = command !== 'mod+k' || issue !== 'alt+n' || sidebar !== 'mod+.'
  const reset = () => { setCommand('mod+k'); setIssue('alt+n'); setSidebar('mod+.') }
  return (
    <div className={c.scene}>
      <div className={c.panel}>
        <div className={c.head}>
          <h3 className={c.title}>Shortcuts</h3>
          <SegmentedControl label="Platform" value={platform} onValueChange={(next) => setPlatform(next as Platform)} options={[{ value: 'mac', label: 'Mac' }, { value: 'other', label: 'Windows' }]} />
        </div>
        <ShortcutRecorder label="Open search" platform={platform} value={command} onValueChange={setCommand} resetValue="mod+k" />
        <ShortcutRecorder label="New invoice" platform={platform} value={issue} onValueChange={setIssue} resetValue="alt+n" bindings={[{ shortcut: 'mod+k', label: 'Open search' }, { shortcut: 'mod+.', label: 'Focus mode' }]} />
        <ShortcutRecorder label="Focus mode" platform={platform} value={sidebar} onValueChange={setSidebar} resetValue="mod+." />
        {command
          ? <p className={c.test}>Press <ShortcutKeys shortcut={command} platform={platform} pressed={held} size="sm" /> to test it</p>
          : <p className={c.test}>Record a search shortcut to test it</p>}
        <div className={c.result}>
          <Button variant="ghost" size="sm" aria-expanded={open} onClick={() => setOpen((o) => !o)}><Keyboard size={iconSize.md} /> All shortcuts <ChevronDown className={c.chevron} data-open={open || undefined} size={iconSize.sm} /></Button>
          <span className={c.actions}><Button size="sm" variant="ghost" disabled={!dirty} onClick={reset}><RotateCcw size={iconSize.sm} aria-hidden="true" /> Reset all</Button></span>
        </div>
        <AnimatePresence initial={false}>
          {open && (
            <motion.div key="list" className={c.follow} {...collapse}>
              <ShortcutList platform={platform} groups={[{ label: 'Editor', items: [{ label: 'Save', shortcut: 'mod+s' }, { label: 'Duplicate', shortcut: 'mod+d' }] }, { label: 'Navigation', items: [{ label: 'Go to inbox', shortcut: 'alt+i' }, { label: 'Open search', shortcut: 'mod+k' }] }]} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

function SignatureDemo() {
  const [strokes, setStrokes] = useState<InkStroke[]>([])
  const [signed, setSigned] = useState(false)
  const [busy, setBusy] = useState(false)
  const sign = () => { setBusy(true); void later(900).then(() => { setBusy(false); setSigned(true) }) }
  return (
    <div className={c.scene}>
      <div className={c.panel}>
        <div>
          <h3 className={c.title}>Order form 2481</h3>
          <p className={c.lede}>Northwind Labs, annual Team plan, $4,800 a year</p>
        </div>
        <SignaturePad signer="Priya Nair" signedLabel={signed ? 'Signed' : undefined} onChange={setStrokes} />
        <div className={c.actionsEnd}>
          {signed && <Button variant="ghost" onClick={() => setSigned(false)}>Withdraw signature</Button>}
          <Button loading={busy} disabled={!strokes.length || signed} onClick={sign}>{signed ? 'Order signed' : 'Sign order'}</Button>
        </div>
      </div>
      <Note>Sample order. Signing is simulated and ink stays on this page.</Note>
    </div>
  )
}

const SLIDER_HOME: [number, number] = [1500, 6500]
/** Sample monthly prices for the vendor plans the budget filters. */
const planPrices = Array.from({ length: 28 }, (_, i) => 400 + ((i * 1370) % 9600))

function SliderDemo() {
  const [mode, setMode] = useState('Range')
  const [range, setRange] = useState<[number, number]>(SLIDER_HOME)
  const [one, setOne] = useState(5000)
  const [level, setLevel] = useState(50)
  const count = planPrices.filter((price) => (mode === 'Range' ? price >= range[0] && price <= range[1] : price <= one)).length
  return (
    <div className={c.scene}>
      <div className={c.panel}>
        {mode === 'Range' && <Slider<[number, number]> key="range" size="lg" label="Monthly budget" min={0} max={10000} step={100} value={range} onValueChange={setRange} format={usd} />}
        {mode === 'Single' && <Slider<number> key="single" size="lg" label="Spending limit" min={0} max={10000} step={100} value={one} onValueChange={setOne} format={usd} />}
        {mode === 'Marks' && <Slider<number> key="marks" size="lg" label="Image quality" min={0} max={100} step={25} value={level} onValueChange={setLevel} marks={[{ value: 0, label: 'Draft' }, 25, { value: 50, label: 'Good' }, 75, { value: 100, label: 'Best' }]} format={(n) => `${n}%`} />}
        <p className={c.lede}>{mode === 'Marks' ? 'Higher quality makes larger exports.' : <><span className={c.ink}>{count}</span> of {planPrices.length} vendor plans fit</>}</p>
      </div>
      <Modes label="Slider type" value={mode} onChange={setMode} options={['Range', 'Single', 'Marks']} />
    </div>
  )
}

const noticeRows = [
  { key: 'digest', label: 'Activity summary', description: 'Sent every Monday.', on: true },
  { key: 'deploys', label: 'Deploy alerts', description: 'When a production deploy fails.', on: true },
  { key: 'usage', label: 'Usage report', description: 'Monthly seats and storage.', on: false },
] as const

function SwitchDemo() {
  const [on, setOn] = useState<Record<string, boolean>>(() => Object.fromEntries(noticeRows.map((r) => [r.key, r.on])))
  const [saving, setSaving] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const change = (key: string) => (next: boolean) => {
    setOn((p) => ({ ...p, [key]: next }))
    setSaving(key)
    if (key === 'usage') setFailed(false)
    void later(900).then(() => {
      setSaving((s) => (s === key ? null : s))
      // The usage report always fails here, to show the rollback.
      if (key === 'usage' && next) { setOn((p) => ({ ...p, usage: false })); setFailed(true) }
    })
  }
  const total = Object.values(on).filter(Boolean).length + 1
  return (
    <div className={`${c.scene} ${c.narrow}`}>
      <div className={c.panel}>
        <div>
          <h3 className={c.title}>Email notifications</h3>
          <p className={c.lede}>{total} of 4 on</p>
        </div>
        <div className={c.settings}>
          {noticeRows.map((r) => (
            <div key={r.key} className={c.settingRow}>
              <Switch labelPosition="start" label={r.label} description={r.description} checked={on[r.key]} loading={saving === r.key} error={r.key === 'usage' && failed ? 'Could not save. Try again.' : undefined} onCheckedChange={change(r.key)} />
            </div>
          ))}
          <div className={c.settingRow}>
            <Switch labelPosition="start" label="Security alerts" description="Required by your workspace." checked disabled />
          </div>
        </div>
      </div>
      <Note>Saving is simulated. The usage report fails on purpose.</Note>
    </div>
  )
}

const emailProblem = (value: string) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? null : `${value} is not an email address.`)

function TagDemo() {
  const [emails, setEmails] = useState(['priya@northwind.co', 'marcus@northwind.co'])
  const { status, save } = useSimulatedSave()
  return (
    <div className={c.scene}>
      <div className={c.panel}>
        <h3 className={c.title}>Invite teammates</h3>
        <TagInput label="Email addresses" value={emails} onValueChange={setEmails} placeholder="name@northwind.co" description="Press Enter or comma after each address." validate={emailProblem} suggestions={['ava@northwind.co', 'noor@northwind.co']} />
        <div className={c.actionsEnd}>
          <Button status={status} successLabel="Invites sent" disabled={!emails.length} onClick={save}>{`Send ${emails.length || ''} ${emails.length === 1 ? 'invite' : 'invites'}`}</Button>
        </div>
      </div>
      <Note>Sample workspace. No email is sent.</Note>
    </div>
  )
}

function TextareaDemo() {
  const [note, setNote] = useState('The billing export is ready for testing. Refunds still show the old totals.')
  const [state, setState] = useState('Ready')
  const { status, save } = useSimulatedSave()
  return (
    <div className={c.scene}>
      <div className={c.panel}>
        <Textarea label="Handoff note" rows={4} autoResize showCount maxLength={240} value={note} onChange={(e) => { setNote(e.target.value); if (state === 'Error') setState('Ready') }} disabled={state === 'Disabled'} description="Everyone on the project can read this." error={state === 'Error' ? 'The note could not be saved. Try again.' : undefined} />
        <div className={c.actionsEnd}>
          <Button status={status} successLabel="Saved" disabled={!note.trim() || state === 'Disabled'} onClick={() => { setState('Ready'); save() }}>Save note</Button>
        </div>
      </div>
      <Modes label="State" value={state} onChange={setState} options={['Ready', 'Error', 'Disabled']} />
      <Note>Saving is simulated.</Note>
    </div>
  )
}

const minutesOf = (time: string) => {
  const [h = 0, m = 0] = time.split(':').map(Number)
  return h * 60 + m
}
const clockOf = (minutes: number) => `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
const lengthOf = (minutes: number) => (minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`)

function TimeDemo() {
  const [start, setStart] = useState('09:30')
  const [end, setEnd] = useState('10:15')
  const [clock, setClock] = useState('12 hour')
  const format = clock === '12 hour' ? '12h' : '24h'
  const length = minutesOf(end) - minutesOf(start)
  const moveStart = (next: string) => {
    // The meeting keeps its length when its start moves.
    setStart(next)
    setEnd(clockOf(Math.min(23 * 60 + 45, minutesOf(next) + Math.max(15, length))))
  }
  return (
    <div className={c.scene}>
      <div className={c.panel}>
        <div>
          <h3 className={c.title}>Design review</h3>
          <p className={c.lede} aria-live="polite">{length > 0 ? `Thursday, ${lengthOf(length)}` : 'Thursday'}</p>
        </div>
        <div className={c.pair}>
          <TimePicker label="Starts" value={start} onChange={moveStart} minuteStep={15} format={format} />
          <TimePicker label="Ends" value={end} onChange={setEnd} minuteStep={15} format={format} description={length > 0 ? undefined : 'Ends before it starts.'} getOptionHint={(option) => (minutesOf(option) > minutesOf(start) ? lengthOf(minutesOf(option) - minutesOf(start)) : undefined)} />
        </div>
      </div>
      <Modes label="Clock" value={clock} onChange={setClock} options={['12 hour', '24 hour']} />
    </div>
  )
}

function ToggleDemo() {
  const [styles, setStyles] = useState<string[]>(['bold'])
  const [align, setAlign] = useState('left')
  return (
    <div className={c.scene}>
      <div className={c.toolbar}>
        <ToggleGroup size="lg" type="multiple" value={styles} onValueChange={setStyles} label="Text style">
          <ToggleGroupItem value="bold" label="Bold"><Bold size={iconSize.md} /></ToggleGroupItem>
          <ToggleGroupItem value="italic" label="Italic"><Italic size={iconSize.md} /></ToggleGroupItem>
          <ToggleGroupItem value="underline" label="Underline"><Underline size={iconSize.md} /></ToggleGroupItem>
        </ToggleGroup>
        <ToggleGroup size="lg" type="single" value={align} onValueChange={(v) => v && setAlign(v)} label="Alignment">
          <ToggleGroupItem value="left" label="Align left"><AlignLeft size={iconSize.md} /></ToggleGroupItem>
          <ToggleGroupItem value="center" label="Align center"><AlignCenter size={iconSize.md} /></ToggleGroupItem>
          <ToggleGroupItem value="right" label="Align right"><AlignRight size={iconSize.md} /></ToggleGroupItem>
          <ToggleGroupItem value="justify" label="Justify"><TextAlignJustify size={iconSize.md} /></ToggleGroupItem>
        </ToggleGroup>
      </div>
      <div className={c.panel}>
        <p className={c.pageText} style={{ textAlign: align as 'left', fontWeight: styles.includes('bold') ? 'var(--weight-medium)' : undefined, fontStyle: styles.includes('italic') ? 'italic' : undefined, textDecoration: styles.includes('underline') ? 'underline' : undefined }}>
          Invoices now export to CSV, and your filters stay in place when you go back to a list.
        </p>
      </div>
    </div>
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
