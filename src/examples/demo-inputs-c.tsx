/** Demos for the input components that match the reference previews: histogram to toggle group. */
import { iconSize } from '../design-system/tokens/tokens'
import { useEffect, useRef, useState, type ComponentType } from 'react'
import { AlignCenter, AlignLeft, AlignRight, Blend, Bold, Check, ChevronDown, Copy, Italic, Keyboard, Pencil, Redo2, RotateCcw, RotateCw, SquareRoundCorner, TextAlignJustify, Underline, Undo2, Code2, Megaphone } from 'lucide-react'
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
import { Center, Column, Muted, Row, Surface, Title } from './stage'
import c from './demo-inputs-c.module.css'

const usd = (n: number) => `$${n.toLocaleString('en-US')}`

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

function HistogramDemo() {
  const [range, setRange] = useState<[number, number]>([80, 260])
  const count = prices.filter((p) => p >= range[0] && p <= range[1]).length
  return (
    <Column className={c.w275}>
      <RangeHistogramSlider label="Price per night" data={prices} min={HIST_MIN} max={HIST_MAX} step={10} bins={BARS.length} value={range} onValueChange={setRange} format={usd} />
      <Row between><Muted>Lisbon stays</Muted><span className={c.count}><strong>{count}</strong> of {prices.length}</span></Row>
    </Column>
  )
}

function RatingDemo() {
  return (
    <Surface className={c.wRating}>
      <Row><Avatar name="Emma Collins" src={v2Avatar('Emma Collins')} size="sm" /><p className={c.byline}><strong>Emma Collins</strong> shared checkout specs</p></Row>
      <Rating label="How was the handoff?" />
    </Surface>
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
    <Column className={c.w42}>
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
    </Column>
  )
}

function RulerDemo() {
  const [cm, setCm] = useState(172)
  const inches = Math.round(cm / 2.54)
  return (
    <Column className={c.wTag}>
      <RulerSlider label="Height" min={120} max={220} value={cm} onValueChange={setCm} unit="cm" />
      <div className={c.note}><Muted>{Math.floor(inches / 12)} ft {inches % 12} in</Muted></div>
    </Column>
  )
}

function ScrubDemo() {
  const base = { x: 0, y: 0, w: 176, h: 132, r: 0, c: 18, o: 100 }
  const [v, set] = useState(base)
  const put = (key: keyof typeof base) => (n: number) => set((p) => ({ ...p, [key]: n }))
  return (
    <div className={c.scrub}>
      <div className={c.scrubGrid}>
        <div className={c.scrubBoard}>
          <img className={c.scrubImage} src={art.chair} alt="" draggable={false} style={{ width: v.w, height: v.h, borderRadius: v.c, opacity: v.o / 100, transform: `translate(${v.x}px, ${v.y}px) rotate(${v.r}deg)` }} />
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
      <Row between><Muted>Drag a label to adjust</Muted><Button size="sm" variant="ghost" onClick={() => set(base)}><RotateCcw size={iconSize.sm} /> Reset</Button></Row>
    </div>
  )
}

const sampleProjects = ['Atlas web app', 'Atlas mobile', 'Billing portal', 'Design tokens', 'Release notes']

function SearchDemo() {
  const [v, set] = useState('')
  const matches = sampleProjects.filter((name) => name.toLowerCase().includes(v.trim().toLowerCase()))
  return <Column className={c.w16}><SearchField label="Search projects" placeholder="Project name" value={v} onValueChange={set} shortcut="/" resultCount={matches.length} /><Muted>{v ? matches.join(', ') || 'No sample project matches.' : `${sampleProjects.length} sample projects`}</Muted></Column>
}

function SegmentedDemo() {
  const [v, set] = useState('review')
  return (
    <Center>
      <SegmentedControl label="View" value={v} onValueChange={set} options={[{ value: 'review', label: 'Review' }, { value: 'activity', label: 'Activity' }, { value: 'files', label: 'Files' }]} />
    </Center>
  )
}

const teams = [{ value: 'design', label: 'Design', icon: <Pencil size={iconSize.sm} /> }, { value: 'eng', label: 'Engineering', icon: <Code2 size={iconSize.sm} /> }, { value: 'growth', label: 'Growth', icon: <Megaphone size={iconSize.sm} /> }]

function ShortcutDemo() {
  const [platform, setPlatform] = useState<Platform>('other')
  const [command, setCommand] = useState<string | null>('mod+k')
  const [issue, setIssue] = useState<string | null>('alt+n')
  const [sidebar, setSidebar] = useState<string | null>('mod+.')
  const [open, setOpen] = useState(false)
  const held = usePressedKeys()
  return (
    <Surface className={c.w26}>
      <div className={c.shortHead}>
        <Title>Shortcuts</Title>
        <SegmentedControl label="Platform" value={platform} onValueChange={(next) => setPlatform(next as Platform)} options={[{ value: 'mac', label: 'Mac' }, { value: 'other', label: 'Windows' }]} />
      </div>
      <ShortcutRecorder label="Command menu" platform={platform} value={command} onValueChange={setCommand} resetValue="mod+k" />
      <ShortcutRecorder label="Create issue" platform={platform} value={issue} onValueChange={setIssue} resetValue="alt+n" />
      <ShortcutRecorder label="Toggle sidebar" platform={platform} value={sidebar} onValueChange={setSidebar} resetValue="mod+." />
      {command
        ? <p className={c.test}>Press <ShortcutKeys shortcut={command} platform={platform} pressed={held} size="sm" /> to test</p>
        : <Muted>Record a command menu shortcut to test it</Muted>}
      <Button className={c.all} variant="ghost" size="sm" aria-expanded={open} onClick={() => setOpen((o) => !o)}><Keyboard size={iconSize.md} /> All shortcuts <ChevronDown size={iconSize.sm} /></Button>
      {open && <ShortcutList platform={platform} searchable={false} groups={[{ label: 'Editor', items: [{ label: 'Save', shortcut: 'mod+s' }, { label: 'Duplicate', shortcut: 'mod+d' }] }, { label: 'Navigation', items: [{ label: 'Go to inbox', shortcut: 'alt+i' }, { label: 'Search', shortcut: 'mod+k' }] }]} />}
    </Surface>
  )
}

function SignatureDemo() {
  const [strokes, setStrokes] = useState<InkStroke[]>([])
  const [signed, setSigned] = useState(false)
  return (
    <Column className={c.w35}>
      <SignaturePad signer="Emma Collins" onChange={(next) => { setStrokes(next); setSigned(false) }} />
      <div className={c.end}><Button disabled={!strokes.length || signed} onClick={() => setSigned(true)}>{signed ? 'Signed (simulated)' : 'Sign'}</Button></div>
    </Column>
  )
}

function SliderDemo() {
  const [mode, setMode] = useState('range')
  const [range, setRange] = useState<[number, number]>([2000, 8000])
  const [one, setOne] = useState(5000)
  const count = mode === 'range' ? Math.round((range[1] - range[0]) / 260) : Math.round(one / 310)
  return (
    <Column className={c.wTag}>
      <div className={c.centerRow}><SegmentedControl label="Slider type" value={mode} onValueChange={setMode} options={[{ value: 'range', label: 'Range' }, { value: 'single', label: 'Single' }]} /></div>
      {mode === 'range'
        ? <Slider<[number, number]> key="range" label="Budget" min={0} max={10000} step={100} value={range} onValueChange={setRange} format={usd} />
        : <Slider<number> key="single" label="Budget" min={0} max={10000} step={100} value={one} onValueChange={setOne} format={usd} />}
      <div className={c.tight}><Muted>{count} of 32 studios in range</Muted></div>
    </Column>
  )
}

function ToggleDemo() {
  const [styles, setStyles] = useState<string[]>(['bold'])
  const [align, setAlign] = useState('left')
  return (
    <Column className={c.w32}>
      <Row>
        <div className={c.toggles}>
          <ToggleGroup type="multiple" value={styles} onValueChange={setStyles} label="Text style">
            <ToggleGroupItem value="bold" label="Bold"><Bold size={iconSize.md} /></ToggleGroupItem>
            <ToggleGroupItem value="italic" label="Italic"><Italic size={iconSize.md} /></ToggleGroupItem>
            <ToggleGroupItem value="underline" label="Underline"><Underline size={iconSize.md} /></ToggleGroupItem>
          </ToggleGroup>
          <ToggleGroup type="single" value={align} onValueChange={(v) => v && setAlign(v)} label="Alignment">
            <ToggleGroupItem value="left" label="Align left"><AlignLeft size={iconSize.md} /></ToggleGroupItem>
            <ToggleGroupItem value="center" label="Align center"><AlignCenter size={iconSize.md} /></ToggleGroupItem>
            <ToggleGroupItem value="right" label="Align right"><AlignRight size={iconSize.md} /></ToggleGroupItem>
            <ToggleGroupItem value="justify" label="Justify"><TextAlignJustify size={iconSize.md} /></ToggleGroupItem>
          </ToggleGroup>
        </div>
      </Row>
      <Surface width="xl" className={c.toggleStage}>
        <p style={{ margin: 0, color: 'var(--foreground)', fontSize: 'var(--text-sm)', textAlign: align as 'left', fontWeight: styles.includes('bold') ? 'var(--weight-medium)' : undefined, fontStyle: styles.includes('italic') ? 'italic' : undefined, textDecoration: styles.includes('underline') ? 'underline' : undefined }}>
          Search is faster and the sidebar remembers where you left off. Both changes are in the spring release.
        </p>
      </Surface>
    </Column>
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
  select: () => <Column className={c.wField}><Select label="Team" defaultValue="design" options={teams} /></Column>,
  'shortcut-recorder': ShortcutDemo,
  'signature-pad': SignatureDemo,
  slider: SliderDemo,
  switch: () => (
    <Center>
      <Column width="sm">
        <Switch labelPosition="start" label="Weekly digest" description="A summary every Monday." defaultChecked />
        <Switch labelPosition="start" label="Product news" description="New features, about once a month." />
        <Switch labelPosition="start" label="Usage report" description="Sample of the saving state." loading defaultChecked />
      </Column>
    </Center>
  ),
  'tag-input': () => <Column className={c.wTag}><TagInput label="Project tags" defaultValue={['release', 'web']} description="Enter to add, Backspace twice to remove." /></Column>,
  textarea: () => <Column className={c.wField}><Textarea label="Project note" rows={4} defaultValue="Review the new checkout flow on Friday." /></Column>,
  'time-picker': () => <Column className={c.wTime}><TimePicker label="Review time" defaultValue="09:30" /></Column>,
  'toggle-group': ToggleDemo,
}
