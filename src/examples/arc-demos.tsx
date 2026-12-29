/** Live demos for the vendored (free, MIT) items. The component is the subject: variants sit one click below it. */
import { iconSize } from '../design-system/tokens/tokens'
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Archive, ArrowUp, Check, ChevronLeft, ChevronRight, Clock, Copy, Eye, FileText, Folder, Lock, MessageSquare, Minus, MousePointer2, Pencil, Pin, Play, Plus, Redo2, RefreshCw, Save, Send, Settings, ShieldCheck, ThumbsUp, Trash2, Undo2, Upload, UserPlus, Heart, Lightbulb, PartyPopper, Link2 } from 'lucide-react'
import { enter } from '../design-system/motion/presets'
import { Button, type ButtonStatus } from '../components/actions/button/button'
import { ActionButton } from '../components/actions/action-button/action-button'
import { ActionSwap } from '../components/actions/action-swap/action-swap'
import { ButtonGroup, type ButtonGroupVariant } from '../components/actions/button-group/button-group'
import { ConfirmMorph, type ConfirmMorphMode } from '../components/actions/confirm-morph/confirm-morph'
import { CopyButton } from '../components/actions/copy-button/copy-button'
import { FloatingButtonGroup, type FloatingButtonGroupOrientation } from '../components/actions/floating-button-group/floating-button-group'
import { HoldToConfirm } from '../components/actions/hold-to-confirm/hold-to-confirm'
import { IconMorph, type IconMorphName } from '../components/actions/icon-morph/icon-morph'
import { Reactions } from '../components/actions/reactions/reactions'
import { SplitButton } from '../components/actions/split-button/split-button'
import { SwipeActions, SwipeActionsRow } from '../components/actions/swipe-actions/swipe-actions'
import { ThemeSwitch, runThemeTransition, type ThemeSwitchVariant } from '../components/actions/theme-switch/theme-switch'
import * as Inputs from './demo-imports'
import { Accordion } from '../components/disclosure/accordion/accordion'
import { ExpandableCard } from '../components/disclosure/expandable-card/expandable-card'
import { ExpandableText } from '../components/disclosure/expandable-text/expandable-text'
import { ResizablePanel, ResizablePanels } from '../components/disclosure/resizable-panels/resizable-panels'
import { ScrollArea } from '../components/disclosure/scroll-area/scroll-area'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/disclosure/tabs/tabs'
import { Breadcrumb } from '../components/navigation/breadcrumb/breadcrumb'
import { Pagination } from '../components/navigation/pagination/pagination'
import { Avatar } from '../components/data-display/avatar/avatar'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { Switch } from '../components/inputs/switch/switch'
import { v2Avatar } from '../utilities/arc/v2-avatars'
import { art } from '../utilities/art'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { Center, Muted, Photo, Row, Title } from './stage'
import * as Over from './demo-overlays'
import * as Data from './demo-data'
import * as Charts from './demo-charts'
import { blockDemos } from './demo-blocks'
import { inputDemosA } from './demo-inputs-a'
import { inputDemosB } from './demo-inputs-b'
import { inputDemosC } from './demo-inputs-c'
import x from './arc-demos.module.css'

const later = (ms = 900) => new Promise<void>((resolve) => setTimeout(resolve, ms))

function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(false)
  useEffect(() => {
    const media = window.matchMedia(query)
    const update = () => setMatches(media.matches)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [query])
  return matches
}

/** A labelled variant picker. `options` are the values themselves, shown in sentence case. */
function Pick<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (value: T) => void; options: readonly T[] }) {
  return (
    <div className={x.pick}>
      <span aria-hidden="true">{label}</span>
      <SegmentedControl label={label} value={value} onValueChange={(next) => onChange(next as T)} options={options.map((option) => ({ value: option, label: option.length <= 2 ? option.toUpperCase() : option[0]!.toUpperCase() + option.slice(1) }))} />
    </div>
  )
}

/** The subject in the middle, its variant pickers underneath. */
function Scene({ children, controls, note, width = 'lg' }: { children: ReactNode; controls?: ReactNode; note?: string; width?: 'md' | 'lg' | 'xl' }) {
  return (
    <Center width={width} className={x.scene}>
      <div className={x.subject}>{children}</div>
      {controls && <div className={x.controls}>{controls}</div>}
      {note && <Muted>{note}</Muted>}
    </Center>
  )
}

/** Runs a fake request and walks a status through loading, the outcome, and back to idle. */
function useStatus(outcome: 'succeeds' | 'fails') {
  const [status, setStatus] = useState<ButtonStatus>('idle')
  const run = () => {
    setStatus('loading')
    void later(1100).then(() => setStatus(outcome === 'fails' ? 'error' : 'success')).then(() => later(1600)).then(() => setStatus('idle'))
  }
  return [status, run] as const
}

const outcomes = ['succeeds', 'fails'] as const

function ButtonDemo() {
  const [outcome, setOutcome] = useState<(typeof outcomes)[number]>('succeeds')
  const [status, upload] = useStatus(outcome)
  return (
    <Scene width="md" controls={<Pick label="Outcome" value={outcome} onChange={setOutcome} options={outcomes} />} note="Sample upload. No file leaves your browser.">
      <Button size="lg" className={x.hero} status={status} successLabel="Uploaded" errorLabel="Try again" onClick={upload}><Upload size={iconSize.md} aria-hidden="true" /> Upload file</Button>
      <p className={x.status} role="status">{status === 'success' ? 'q3-report.pdf uploaded' : status === 'error' ? 'The upload failed. Press to retry.' : ''}</p>
      <div className={x.variants}>
        <Button variant="secondary">Save draft</Button>
        <Button variant="soft">Preview</Button>
        <Button variant="ghost">Cancel</Button>
        <Button variant="danger">Delete</Button>
        <Button variant="secondary" iconOnly aria-label="Settings"><Settings size={iconSize.md} aria-hidden="true" /></Button>
      </div>
    </Scene>
  )
}

function ActionButtonDemo() {
  const [outcome, setOutcome] = useState<(typeof outcomes)[number]>('succeeds')
  const save = () => later(1100).then(() => { if (outcome === 'fails') throw new Error('offline') })
  return (
    <Scene width="md" controls={<Pick label="Outcome" value={outcome} onChange={setOutcome} options={outcomes} />} note="Sample request. Nothing is saved.">
      <ActionButton size="lg" className={x.hero} label="Save changes" successLabel="Saved" pendingLabel="Saving" errorLabel="Try again" onAction={save} />
    </Scene>
  )
}

function CopyButtonDemo() {
  const link = 'https://example.com/q3'
  return (
    <Scene note="Copying uses your clipboard.">
      <div className={x.share}>
        <span>Share link</span>
        <CopyButton preview size="md" value={link} label="Copy link" />
      </div>
      <div className={x.variants}>
        <CopyButton size="md" value="npm install motion" label="Copy install command" />
        <CopyButton size="md" iconOnly value={link} label="Copy link address" />
      </div>
    </Scene>
  )
}

const people = [
  { name: 'Emma Collins', note: 'Product designer', off: 'Follow', on: 'Following', undo: 'Unfollow', pending: 'Following', said: ['You follow Emma Collins', 'You unfollowed Emma Collins'], icon: <UserPlus size={iconSize.sm} />, avatar: true, tone: 'accent' as const },
  { name: 'Calm interfaces', note: 'Article, 8 min read', off: 'Save', on: 'Saved', undo: 'Remove', pending: 'Saving', said: ['Saved to your reading list', 'Removed from your reading list'], icon: <Plus size={iconSize.sm} />, avatar: false, tone: 'quiet' as const },
  { name: 'Ava Mitchell', note: 'Research lead', off: 'Invite', on: 'Invited', undo: 'Revoke', pending: 'Inviting', said: ['Ava Mitchell is invited', 'Invite to Ava Mitchell revoked'], icon: <Send size={iconSize.sm} />, avatar: true, tone: 'accent' as const },
]

function ActionSwapDemo() {
  const [offline, setOffline] = useState(false)
  const [message, setMessage] = useState('')
  return (
    <Scene width="md" controls={<Switch label="Simulate offline" checked={offline} onCheckedChange={(next) => { setOffline(next); setMessage('') }} />} note="Sample people. Nothing is sent.">
      <ul className={x.card}>
        {people.map((p) => (
          <li key={p.name} className={x.person}>
            <Avatar className={x.avatar40} name={p.name} src={p.avatar ? v2Avatar(p.name) : undefined} shape={p.avatar ? 'circle' : 'square'} size="md" />
            <Title detail={p.note}>{p.name}</Title>
            <ActionSwap
              states={[{ id: 'off', label: p.off, icon: p.icon, tone: p.tone }, { id: 'on', label: p.on, icon: <Check size={iconSize.sm} />, tone: 'success', hoverLabel: p.undo, pendingLabel: p.pending }]}
              onAction={() => later(800).then(() => { if (offline) { setMessage('You are offline. Nothing changed.'); throw new Error('offline') } })}
              onValueChange={(value) => setMessage(p.said[value === 'on' ? 0 : 1]!)}
            />
          </li>
        ))}
      </ul>
      <p className={x.status}>{message}</p>
    </Scene>
  )
}

function ButtonGroupDemo() {
  const [variant, setVariant] = useState<ButtonGroupVariant>('solid')
  const [zoom, setZoom] = useState(100)
  const [saved, setSaved] = useState(false)
  const save = () => {
    setSaved(true)
    void later(1800).then(() => setSaved(false))
  }
  return (
    <Scene controls={<Pick label="Variant" value={variant} onChange={setVariant} options={['solid', 'soft', 'outline']} />} note="Sample document. Nothing is saved.">
      <ButtonGroup
        variant={variant} label="Document" collapseLabels
        items={[
          { id: 'save', label: saved ? 'Saved' : 'Save', reserve: ['Save', 'Saved'], icon: saved ? <Check size={iconSize.md} /> : <Save size={iconSize.md} />, onSelect: save },
          { id: 'preview', label: 'Preview', icon: <Eye size={iconSize.md} /> },
          { id: 'duplicate', label: 'Duplicate', icon: <Copy size={iconSize.md} /> },
        ]}
        menu={{ label: 'More document actions', items: [{ id: 'schedule', label: 'Schedule', description: 'Pick a date and time', icon: <Clock size={iconSize.sm} /> }, { id: 'discard', label: 'Discard', icon: <Trash2 size={iconSize.sm} />, destructive: true }] }}
      />
      <ButtonGroup
        label="Zoom" collapseLabels
        items={[
          { id: 'out', label: 'Zoom out', icon: <Minus size={iconSize.md} />, iconOnly: true, disabled: zoom <= 50, onSelect: () => setZoom((z) => z - 25) },
          { id: 'reset', label: `${zoom}%, reset zoom`, content: `${zoom}%`, onSelect: () => setZoom(100) },
          { id: 'in', label: 'Zoom in', icon: <Plus size={iconSize.md} />, iconOnly: true, disabled: zoom >= 200, onSelect: () => setZoom((z) => z + 25) },
        ]}
      />
    </Scene>
  )
}

function CanvasToolsDemo() {
  const [orientation, setOrientation] = useState<FloatingButtonGroupOrientation>('horizontal')
  const [tool, setTool] = useState('select')
  const [copied, setCopied] = useState(false)
  const compact = useMediaQuery('(max-width: 640px)')
  const tiny = useMediaQuery('(max-width: 420px)')
  const share = () => { setCopied(true); void later(1600).then(() => setCopied(false)) }
  const tools = [['select', 'Select', MousePointer2], ['draw', 'Draw', Pencil], ['comment', 'Comment', MessageSquare]] as const
  const toolItems = tools.map(([id, label, ToolIcon]) => ({ id, label, icon: <ToolIcon size={iconSize.lg} />, iconOnly: true, pressed: tool === id, onSelect: () => setTool(id) }))
  const shareItem = { id: 'share', label: copied ? 'Copied' : 'Share', reserveLabels: ['Share', 'Copied'], icon: copied ? <Check size={iconSize.lg} /> : <Link2 size={iconSize.lg} />, onSelect: share }
  const items = tiny && orientation === 'horizontal'
    ? [...toolItems, shareItem]
    : [
      ...toolItems,
      { type: 'separator' as const },
      { id: 'undo', label: 'Undo', icon: <Undo2 size={iconSize.lg} />, iconOnly: true },
      { id: 'redo', label: 'Redo', icon: <Redo2 size={iconSize.lg} />, iconOnly: true, disabled: true },
      { type: 'separator' as const },
      shareItem,
      { id: 'present', label: 'Present', icon: <Play size={iconSize.lg} /> },
    ]
  return (
    <Scene width="xl" controls={<Pick label="Direction" value={orientation} onChange={setOrientation} options={['horizontal', 'vertical']} />} note="Sample canvas tools. Sharing is simulated.">
      <div className={x.dock} role="region" aria-label="Canvas tools, scrollable" tabIndex={0}>
        <FloatingButtonGroup variant="floating" orientation={orientation} label="Canvas tools" exclusive iconOnly={compact || orientation === 'vertical'} items={items} />
      </div>
    </Scene>
  )
}

function SplitDemo() {
  const [outcome, setOutcome] = useState<(typeof outcomes)[number]>('succeeds')
  const [status, publish] = useStatus(outcome)
  return (
    <Scene width="md" controls={<Pick label="Outcome" value={outcome} onChange={setOutcome} options={outcomes} />} note="Sample release note. Nothing is published.">
      <SplitButton
        size="lg" label="Publish" icon={<Send size={iconSize.md} />} status={status} successLabel="Published" errorLabel="Try again" onClick={publish}
        actions={[
          { label: 'Schedule', description: 'Pick a date and time', icon: <Clock size={iconSize.md} /> },
          { label: 'Save draft', description: 'Keep it private for now', icon: <Save size={iconSize.md} /> },
          { label: 'Discard draft', icon: <Trash2 size={iconSize.md} />, destructive: true },
        ]}
      />
    </Scene>
  )
}

function ConfirmMorphDemo() {
  const [mode, setMode] = useState<ConfirmMorphMode>('press')
  const [fails, setFails] = useState(false)
  const [deleted, setDeleted] = useState(false)
  const [round, setRound] = useState(0)
  const restart = () => { setDeleted(false); setRound((current) => current + 1) }
  const run = () => later(1100).then(() => { if (fails) throw new Error('failed') })
  return (
    <Scene
      controls={<><Pick label="Confirm with" value={mode} onChange={(next) => { setMode(next); restart() }} options={['press', 'hold', 'countdown']} /><Switch label="Fail the request" checked={fails} onCheckedChange={setFails} /></>}
      note="Sample project. Nothing is deleted."
    >
      <div className={x.project}>
        <span className={x.projectName} data-gone={deleted || undefined}>
          <Folder size={iconSize.lg} aria-hidden="true" />
          {deleted ? 'No projects' : 'Northwind redesign'}
        </span>
        <ConfirmMorph
          key={`${mode}-${round}`} label="Delete project" icon={<Trash2 size={iconSize.md} />} prompt="Delete it?" confirmMode={mode} resultTimeout={0}
          onConfirm={run} onUndo={() => later(600)}
          onStateChange={(state) => { if (state === 'done') setDeleted(true); if (state === 'idle') setDeleted(false) }}
        />
      </div>
      <div className={x.after}>{deleted && <Button size="sm" variant="ghost" onClick={restart}><RefreshCw size={iconSize.sm} aria-hidden="true" /> Restore sample</Button>}</div>
    </Scene>
  )
}

function HoldDemo() {
  const [holding, setHolding] = useState(false)
  const [done, setDone] = useState(false)
  return (
    <Scene width="md" note="Sample project. Nothing is deleted.">
      <HoldToConfirm size="lg" tone="danger" label="Hold to delete project" holdingLabel="Keep holding" confirmedLabel="Project deleted" confirmed={done} onHoldChange={setHolding} onConfirm={() => setDone(true)} />
      <div className={x.after}>
        {done
          ? <Button size="sm" variant="ghost" onClick={() => setDone(false)}><RefreshCw size={iconSize.sm} aria-hidden="true" /> Restore sample</Button>
          : <p className={x.status}>{holding ? 'Keep holding to delete' : 'Hold for 1.2 seconds, or hold Space'}</p>}
      </div>
    </Scene>
  )
}

const morphs: { name: IconMorphName; off: string; on: string }[] = [
  { name: 'menu', off: 'Menu', on: 'Close menu' },
  { name: 'play', off: 'Paused', on: 'Playing' },
  { name: 'plus', off: 'Add to list', on: 'Added' },
  { name: 'copy', off: 'Copy', on: 'Copied' },
  { name: 'theme', off: 'Light', on: 'Dark' },
  { name: 'chevron', off: 'Show details', on: 'Hide details' },
  { name: 'bell', off: 'Alerts off', on: 'Alerts on' },
  { name: 'heart', off: '128 likes', on: '129 likes' },
]

function IconMorphDemo() {
  const [on, setOn] = useState<Partial<Record<IconMorphName, boolean>>>({ bell: true })
  const toggle = (name: IconMorphName) => setOn((current) => ({ ...current, [name]: !current[name] }))
  return (
    <Scene>
      <div className={x.tiles}>
        {morphs.map((morph) => (
          // reuse-ok: the whole tile is one toggle with a stacked icon and caption
          <button key={morph.name} type="button" className={x.tile} aria-pressed={Boolean(on[morph.name])} onClick={() => toggle(morph.name)}>
            <IconMorph name={morph.name} state={Boolean(on[morph.name])} size={iconSize.xl} />
            <span>{on[morph.name] ? morph.on : morph.off}</span>
          </button>
        ))}
      </div>
    </Scene>
  )
}

const reactionOptions = [
  { id: 'party', label: 'Celebrate', icon: PartyPopper },
  { id: 'like', label: 'Like', icon: ThumbsUp },
  { id: 'love', label: 'Love', icon: Heart },
  { id: 'idea', label: 'Idea', icon: Lightbulb },
]

function ReactionsDemo() {
  return (
    <Scene note="Sample post. Reactions stay on this page.">
      <article className={`${x.card} ${x.post}`}>
        <Row className={x.identity}>
          <Avatar className={x.avatar40} name="Sofia Ramirez" src={v2Avatar('Sofia Ramirez')} size="md" />
          <Title detail="Atlas 2.4, Sep 16">Sofia Ramirez</Title>
        </Row>
        <div className={x.postText}><strong>Offline drafts are here</strong><span>Keep editing offline. Drafts sync when you reconnect.</span></div>
        <div className={x.postFoot}>
          <Reactions options={reactionOptions} defaultValue={[{ id: 'party', count: 12, reacted: false, people: ['Emma', 'Marcus'] }, { id: 'like', count: 9, reacted: false, people: ['Ava', 'Emma'] }, { id: 'idea', count: 4, reacted: true, people: ['Marcus', 'Ava'] }]} />
        </div>
      </article>
    </Scene>
  )
}

const inbox = [
  { id: 'e', name: 'Emma Collins', subject: 'Launch checklist', preview: 'QA signed off this morning.', time: '9:41' },
  { id: 'm', name: 'Marcus Johnson', subject: 'Invoice INV-2048', preview: 'Due October 3.', time: '8:15' },
  { id: 'a', name: 'Ava Mitchell', subject: 'Friday readout', preview: 'Room 4B at 2 pm.', time: 'Yesterday' },
  { id: 's', name: 'Sofia Ramirez', subject: 'Design crit notes', preview: 'New navigation ideas.', time: 'Mon' },
]

function SwipeDemo() {
  const [rows, setRows] = useState(inbox)
  const remove = (id: string) => setRows((r) => r.filter((row) => row.id !== id))
  return (
    <Scene width="md" note="Sample mail. Swipe a row or use its menu.">
      <div className={x.inbox}>
        <Row between>
          <strong className={x.heading}>Inbox</strong>
          {rows.length < inbox.length
            ? <Button size="sm" variant="ghost" onClick={() => setRows(inbox)}><RefreshCw size={iconSize.sm} aria-hidden="true" /> Restore</Button>
            : <span className={x.quiet}>{rows.length} messages</span>}
        </Row>
        <SwipeActions label="Messages">
          {rows.map((mail) => (
            <SwipeActionsRow
              key={mail.id}
              label={`Message from ${mail.name}`}
              leading={[{ label: 'Pin', icon: <Pin size={iconSize.md} />, tone: 'accent', keepRow: true, onSelect: () => setRows((r) => [mail, ...r.filter((row) => row.id !== mail.id)]) }]}
              trailing={[{ label: 'Archive', icon: <Archive size={iconSize.md} />, onSelect: () => remove(mail.id) }, { label: 'Delete', icon: <Trash2 size={iconSize.md} />, tone: 'danger', onSelect: () => remove(mail.id) }]}
            >
              <div className={x.mail}>
                <Avatar className={x.avatar40} name={mail.name} src={v2Avatar(mail.name)} size="md" />
                <div className={x.mailBody}>
                  <div className={x.mailHead}><strong>{mail.name}</strong><span>{mail.time}</span></div>
                  <span>{mail.subject}</span>
                  <span>{mail.preview}</span>
                </div>
              </div>
            </SwipeActionsRow>
          ))}
        </SwipeActions>
      </div>
    </Scene>
  )
}

function Theme({ variant: initial = 'reveal' }: { variant?: ThemeSwitchVariant }) {
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  const [variant, setVariant] = useState<ThemeSwitchVariant>(initial)
  // The sample starts in the page's theme; read after mount so the first render stays deterministic.
  useEffect(() => { if (document.documentElement.dataset.theme === 'dark') setTheme('dark') }, [])
  const change = (next: 'light' | 'dark', kind: ThemeSwitchVariant, trigger: HTMLElement) => runThemeTransition(() => setTheme(next), kind, trigger)
  return (
    <Scene
      width="md"
      controls={<Pick label="Transition" value={variant} onChange={setVariant} options={['reveal', 'eclipse', 'split', 'rise']} />}
      note="Only the sample panel changes theme."
    >
      <div className={x.themeRow}>
        <ThemeSwitch size="lg" theme={theme} variant={variant} onThemeChange={change} />
        <ThemeSwitch size="lg" iconOnly theme={theme} variant={variant} onThemeChange={change} />
      </div>
      <div className={x.themeCard} data-theme={theme}>
        <Title detail="Last 30 days">Northwind revenue</Title>
        <strong className={x.figureValue}>$48,250</strong>
        <Row between>
          <span className={x.quiet}>312 invoices paid</span>
          <Button size="sm" variant="secondary">Export</Button>
        </Row>
      </div>
    </Scene>
  )
}

const answers = [
  { title: 'Can I change plans later?', content: 'Yes. A new plan starts right away, and the difference is prorated on your next invoice.' },
  { title: 'What happens to my data if I cancel?', content: 'Your workspace stays readable for 30 days. You can export projects and invoices during that time.' },
  { title: 'Do you support single sign-on?', content: 'Single sign-on with SAML is available on the Business plan. Admins turn it on under Security.' },
  { title: 'How many people can I invite?', content: 'Each paid seat covers one member. Guests can view shared projects without a seat.' },
]

function AccordionDemo() {
  const [mode, setMode] = useState<'single' | 'multiple'>('single')
  return (
    <Scene controls={<Pick label="Open" value={mode} onChange={setMode} options={['single', 'multiple']} />} note="Sample help questions.">
      <Accordion key={mode} size="lg" multiple={mode === 'multiple'} items={answers} />
    </Scene>
  )
}

const checklist = ['Copy review', 'Empty states', 'Keyboard pass', 'Dark mode', 'Release notes', 'Rollback plan']

function ExpandableCardDemo() {
  const [done, setDone] = useState(checklist.slice(0, 4))
  return (
    <Scene>
      <div className={x.expandStage}>
        <ExpandableCard title="Launch checklist" description={`${done.length} of ${checklist.length} items complete`} progress={done.length / checklist.length} width={420} expandedWidth={520} icon={<Send size={iconSize.md} aria-hidden="true" />}>
          <ul className={x.tasks}>
            {checklist.map((task) => (
              <li key={task}>
                <Switch label={task} labelPosition="start" checked={done.includes(task)} onCheckedChange={(v) => setDone(v ? [...done, task] : done.filter((t) => t !== task))} />
              </li>
            ))}
          </ul>
        </ExpandableCard>
      </div>
    </Scene>
  )
}

function ExpandableTextDemo() {
  return (
    <Scene note="Sample catalogue copy.">
      <div className={`${x.card} ${x.object}`}>
        <div className={x.thumb}><Photo src={art.vase} alt="Cobalt stoneware vase" /></div>
        <div>
          <strong className={x.title}>Cobalt stoneware vase</strong>
          <span className={x.quiet}>$86, ships in 3 days</span>
          <ExpandableText lines={3}>
            <p>Thrown in three soft curves, this vase catches the light along each ridge. The cobalt glaze pools darker in the hollows and runs thin at the lip.</p>
            <p>The narrow neck holds a single stem upright. A sanded foot keeps it steady on a shelf. Fired twice, 24 cm tall, hand wash only.</p>
          </ExpandableText>
        </div>
      </div>
    </Scene>
  )
}

const rooms = [['Living room', art.lamp], ['Sunroom', art.coast], ['Study', art.desk], ['Lounge', art.chair], ['Terrace', art.dusk], ['Studio', art.vase]] as const
const updates = [
  ['Emma Collins', 'approved the onboarding redesign', '2m'],
  ['Marcus Johnson', 'merged a fix for the checkout test', '9m'],
  ['Ava Mitchell', 'shared the retention report', '21m'],
  ['Daniel Kim', 'rotated the staging API keys', '38m'],
  ['Sofia Ramirez', 'moved the vendor review to Thursday', '1h'],
  ['Chloe Nguyen', 'left 4 comments on the pricing page', '1h'],
  ['Liam Patel', 'closed 3 support tickets', '2h'],
  ['Emma Collins', 'invited two new members', '3h'],
] as const

function ScrollDemo() {
  const [view, setView] = useState<'rooms' | 'activity'>('rooms')
  const [scrolled, setScrolled] = useState(false)
  const viewport = useRef<HTMLDivElement>(null)
  const reduceMotion = useReducedMotion()
  const behavior = reduceMotion ? 'auto' as const : 'smooth' as const
  const nudge = (dir: number) => {
    const node = viewport.current
    const card = node?.querySelector('figure')
    if (!node || !card) return
    const gap = parseFloat(getComputedStyle(card.parentElement ?? card).columnGap) || 0
    node.scrollBy({ left: dir * (card.getBoundingClientRect().width + gap), behavior })
  }
  return (
    <Scene width="xl" note="Sample rooms and activity.">
      <div className={`${x.card} ${x.rooms}`}>
        <Row between>
          <SegmentedControl label="View" value={view} onValueChange={(next) => { setView(next as 'rooms' | 'activity'); setScrolled(false) }} options={[{ value: 'rooms', label: 'Rooms' }, { value: 'activity', label: 'Activity' }]} />
          {view === 'rooms' ? (
            <div className={x.roomsNav}>
              <Button variant="ghost" iconOnly aria-label="Scroll left" onClick={() => nudge(-1)}><ChevronLeft size={iconSize.md} /></Button>
              <Button variant="ghost" iconOnly aria-label="Scroll right" onClick={() => nudge(1)}><ChevronRight size={iconSize.md} /></Button>
            </div>
          ) : (
            <Button variant="ghost" iconOnly aria-label="Back to top" disabled={!scrolled} onClick={() => viewport.current?.scrollTo({ top: 0, behavior })}><ArrowUp size={iconSize.md} /></Button>
          )}
        </Row>
        {view === 'rooms' ? (
          <ScrollArea key="rooms" orientation="horizontal" label="Rooms" snap="x proximity" viewportRef={viewport} className={x.strip}>
            <div className={x.roomsRow}>
              {rooms.map(([name, src]) => (
                <figure key={name} className={x.figure}>
                  <div><Photo src={src} alt={`${name} interior`} /></div>
                  <figcaption>{name}</figcaption>
                </figure>
              ))}
            </div>
          </ScrollArea>
        ) : (
          <ScrollArea key="activity" label="Activity" className={x.updates} viewportRef={viewport} onEdgeChange={(edges) => setScrolled(edges.top)}>
            <ul className={x.feed}>
              {updates.map(([name, action, time]) => (
                <li key={`${name}-${action}`}>
                  <Avatar name={name} src={v2Avatar(name)} size="sm" />
                  <span><strong>{name}</strong> {action}</span>
                  <small>{time}</small>
                </li>
              ))}
            </ul>
          </ScrollArea>
        )}
      </div>
    </Scene>
  )
}

const projects = [['Website refresh', 'Due Friday'], ['Mobile onboarding', '8 open tasks'], ['Design system audit', 'In progress']]
const activity = [['Ava moved Website refresh to review', '9:41'], ['Marcus commented on Mobile onboarding', '8:15'], ['Sofia updated the motion tokens', 'Yesterday']]

function TabsDemo() {
  const [variant, setVariant] = useState<'pill' | 'line'>('pill')
  const [alerts, setAlerts] = useState(true)
  const [digest, setDigest] = useState(false)
  const list = (rows: string[][]) => <ul className={x.rows}>{rows.map(([name, meta]) => <li key={name}><span>{name}</span><span className={x.quiet}>{meta}</span></li>)}</ul>
  return (
    <Scene controls={<Pick label="Style" value={variant} onChange={setVariant} options={['pill', 'line']} />} note="Sample workspace.">
      <div className={`${x.card} ${x.tabsCard}`}>
        <Tabs defaultValue="overview" className={x.tabs}>
          <TabsList aria-label="Workspace sections" variant={variant}>
            <TabsTrigger value="overview" count={3}>Overview</TabsTrigger>
            <TabsTrigger value="activity" count={3}>Activity</TabsTrigger>
            <TabsTrigger value="settings">Settings</TabsTrigger>
          </TabsList>
          <TabsContent value="overview" className={x.tabPanel}>{list(projects)}</TabsContent>
          <TabsContent value="activity" className={x.tabPanel}>{list(activity)}</TabsContent>
          <TabsContent value="settings" className={x.tabPanel}>
            <ul className={x.tasks}>
              <li><Switch label="Project alerts" labelPosition="start" checked={alerts} onCheckedChange={setAlerts} /></li>
              <li><Switch label="Weekly digest" labelPosition="start" checked={digest} onCheckedChange={setDigest} /></li>
            </ul>
          </TabsContent>
        </Tabs>
      </div>
    </Scene>
  )
}

type FileNode = { label: string; kind: 'folder' | 'file'; meta: string }
const fileTree: Record<string, FileNode[]> = {
  Projects: [
    { label: 'Atlas launch', kind: 'folder', meta: '12 items' },
    { label: 'Brand studio', kind: 'folder', meta: '8 items' },
    { label: 'Research', kind: 'folder', meta: '5 items' },
  ],
  'Atlas launch': [
    { label: 'Website refresh', kind: 'folder', meta: '6 items' },
    { label: 'Press kit', kind: 'file', meta: 'PDF, 2.4 MB' },
    { label: 'Launch plan', kind: 'file', meta: 'Document' },
  ],
  'Website refresh': [
    { label: 'Design review', kind: 'folder', meta: '4 files' },
    { label: 'Wireframes', kind: 'folder', meta: '3 files' },
    { label: 'Launch checklist', kind: 'file', meta: 'Document' },
    { label: 'Copy deck', kind: 'file', meta: 'Edited Monday' },
  ],
  'Design review': [
    { label: 'Motion pass', kind: 'file', meta: 'Edited 9:41' },
    { label: 'Final copy', kind: 'file', meta: 'Edited yesterday' },
    { label: 'Prototype recording', kind: 'file', meta: 'Video, 3:12' },
    { label: 'Measurement notes', kind: 'file', meta: 'Document' },
  ],
}

function BreadcrumbDemo() {
  const [path, setPath] = useState(['Projects', 'Atlas launch', 'Website refresh', 'Design review'])
  const children = fileTree[path[path.length - 1]!] ?? []
  const compact = useMediaQuery('(max-width: 640px)')
  return (
    <Scene note="Sample files.">
      <div className={`${x.card} ${x.files}`}>
        <div className={x.path}>
          <Breadcrumb maxItems={compact ? 2 : 4} items={path.map((label, i) => (i === path.length - 1 ? { label } : { label, onClick: () => setPath(path.slice(0, i + 1)) }))} />
        </div>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div key={path.join('/')} {...enter} className={x.filePanel}>
            {children.map((node) => (
              // reuse-ok: the whole file row is one hit area
              <button key={node.label} type="button" className={x.fileRow} disabled={node.kind === 'file'} onClick={() => setPath([...path, node.label])}>
                {node.kind === 'folder' ? <Folder size={iconSize.md} aria-hidden="true" /> : <FileText size={iconSize.md} aria-hidden="true" />}
                <span>{node.label}</span><small>{node.meta}</small>
                {node.kind === 'folder' && <ChevronRight size={iconSize.sm} aria-hidden="true" />}
              </button>
            ))}
          </motion.div>
        </AnimatePresence>
      </div>
    </Scene>
  )
}

const invoiceClients = ['Northwind', 'Aster Studio', 'Brightline', 'Fieldstone', 'Mira Labs', 'Studio K']
const invoiceAmounts = [1840, 960, 2320, 1180, 740, 1490]
const pageSize = 4
const invoiceTotal = 96

function PaginationDemo() {
  const [page, setPage] = useState(2)
  const first = (page - 1) * pageSize
  return (
    <Scene note="Sample invoices.">
      <div className={`${x.card} ${x.invoiceCard}`}>
        <strong className={x.title}>Invoices</strong>
        <ul className={x.invoices}>
          {Array.from({ length: pageSize }, (_, i) => first + i).map((index) => (
            <li key={index}>
              <span>INV-{2048 + index}</span>
              <span className={x.quiet}>{invoiceClients[index % invoiceClients.length]}</span>
              <strong>${invoiceAmounts[index % invoiceAmounts.length]!.toLocaleString('en-US')}</strong>
            </li>
          ))}
        </ul>
      </div>
      <Pagination page={page} pageCount={Math.ceil(invoiceTotal / pageSize)} total={invoiceTotal} pageSize={pageSize} onPageChange={setPage} />
    </Scene>
  )
}

function ResizableDemo() {
  const compact = useMediaQuery('(max-width: 640px)')
  const [shares, setShares] = useState([26, 44, 30])
  useEffect(() => { setShares(compact ? [40, 60] : [26, 44, 30]) }, [compact])
  const pane = (title: string, index: number, rows: [ReactNode, string][]) => (
    <div className={x.pane} data-main={index === 1 || undefined}>
      <div className={x.paneTop}><strong>{title}</strong><span>{Math.round(shares[index] ?? 0)}%</span></div>
      <ul>{rows.map(([icon, label]) => <li key={label}>{icon}<span>{label}</span></li>)}</ul>
    </div>
  )
  const icon = { size: iconSize.md, 'aria-hidden': true } as const
  return (
    <Scene width="xl">
      <div className={x.panels}>
        <ResizablePanels key={compact ? 'compact' : 'wide'} label="Editor workspace" onLayoutChange={setShares}>
          <ResizablePanel id="sidebar" label="Files" defaultSize={compact ? 40 : 26} minSize={compact ? 96 : 132} collapsible>
            {pane('Files', 0, [[<Folder {...icon} />, 'Website'], [<FileText {...icon} />, 'Hero copy'], [<FileText {...icon} />, 'Checklist']])}
          </ResizablePanel>
          <ResizablePanel id="content" label="Document" defaultSize={compact ? 60 : 44} minSize={compact ? 140 : 220}>
            {pane('Document', 1, [[<Pencil {...icon} />, 'A calmer launch page'], [<Check {...icon} />, 'Headline approved'], [<Clock {...icon} />, 'Edited 12 min ago']])}
          </ResizablePanel>
          {!compact && (
            <ResizablePanel id="details" label="Inspector" defaultSize={30} minSize={132} collapsible>
              {pane('Inspector', 2, [[<Eye {...icon} />, 'Visible to team'], [<Lock {...icon} />, 'Private link'], [<ShieldCheck {...icon} />, 'Reviewed']])}
            </ResizablePanel>
          )}
        </ResizablePanels>
      </div>
    </Scene>
  )
}

export const arcDemos: Record<string, ComponentType> = {
  button: ButtonDemo,
  'action-button': ActionButtonDemo,
  'action-swap': ActionSwapDemo,
  'button-group': ButtonGroupDemo,
  'confirm-morph': ConfirmMorphDemo,
  'copy-button': CopyButtonDemo,
  'floating-button-group': CanvasToolsDemo,
  'hold-to-confirm': HoldDemo,
  'icon-morph': IconMorphDemo,
  reactions: ReactionsDemo,
  'split-button': SplitDemo,
  'swipe-actions': SwipeDemo,
  'theme-switch': () => <Theme />,
  'theme-switch-rise': () => <Theme variant="rise" />,
  'theme-switch-split': () => <Theme variant="split" />,
  accordion: AccordionDemo,
  'expandable-card': ExpandableCardDemo,
  'expandable-text': ExpandableTextDemo,
  'resizable-panels': ResizableDemo,
  'scroll-area': ScrollDemo,
  tabs: TabsDemo,
  breadcrumb: BreadcrumbDemo,
  pagination: PaginationDemo,
  ...Inputs.inputDemos,
  ...Over.overlayDemos,
  ...Data.dataDemos,
  ...Charts.chartDemos,
  ...blockDemos,
  ...inputDemosA,
  ...inputDemosB,
  ...inputDemosC,
}
