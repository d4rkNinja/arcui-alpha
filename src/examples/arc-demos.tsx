/** Live demos for the vendored (free, MIT) items. Original items render with their own sample defaults. */
import { iconSize } from '../design-system/tokens/tokens'
import { useEffect, useRef, useState, type ComponentType } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Archive, ArrowRight, Check, ChevronLeft, ChevronRight, Clock, Eye, FileText, Folder, Heart, Lightbulb, Link2, MessageSquare, Minus, MousePointer2, PartyPopper, Pencil, Pin, Play, Plus, Redo2, RefreshCw, Save, Send, Settings, ThumbsUp, Trash2, Undo2, Upload, UserPlus } from 'lucide-react'
import { enter } from '../design-system/motion/presets'
import { Button } from '../components/actions/button/button'
import { ActionButton } from '../components/actions/action-button/action-button'
import { ActionSwap } from '../components/actions/action-swap/action-swap'
import { ButtonGroup } from '../components/actions/button-group/button-group'
import { ConfirmMorph, type ConfirmMorphMode } from '../components/actions/confirm-morph/confirm-morph'
import { CopyButton } from '../components/actions/copy-button/copy-button'
import { FloatingButtonGroup } from '../components/actions/floating-button-group/floating-button-group'
import { HoldToConfirm } from '../components/actions/hold-to-confirm/hold-to-confirm'
import { IconMorph, type IconMorphName } from '../components/actions/icon-morph/icon-morph'
import { Reactions } from '../components/actions/reactions/reactions'
import { SplitButton } from '../components/actions/split-button/split-button'
import { SwipeActions, SwipeActionsRow } from '../components/actions/swipe-actions/swipe-actions'
import { ThemeSwitch } from '../components/actions/theme-switch/theme-switch'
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
import { Center, Column, Lines, Muted, Photo, Row, Surface, Title } from './stage'
import * as Over from './demo-overlays'
import * as Data from './demo-data'
import * as Charts from './demo-charts'
import { blockDemos } from './demo-blocks'
import { inputDemosA } from './demo-inputs-a'
import { inputDemosB } from './demo-inputs-b'
import { inputDemosC } from './demo-inputs-c'
import s from './stage.module.css'
import x from './arc-demos.module.css'

const later = (ms = 900) => new Promise<void>((resolve) => setTimeout(resolve, ms))

function Theme({ variant }: { variant?: 'rise' | 'split' }) {
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  return (
    <Center>
      <ThemeSwitch theme={theme} variant={variant} label="Switch theme" onThemeChange={(next) => setTheme(next)} />
    </Center>
  )
}

function ButtonDemo() {
  const [status, setStatus] = useState<'idle' | 'loading' | 'success'>('idle')
  const upload = () => {
    setStatus('loading')
    void later(1200).then(() => setStatus('success')).then(() => later(1600)).then(() => setStatus('idle'))
  }
  return (
    <Center width="xl">
      <Row>
        <Button status={status} successLabel="Uploaded" onClick={upload}><Upload size={iconSize.md} aria-hidden="true" /> Upload file</Button>
        <Button variant="soft">Save draft</Button>
        <Button variant="secondary" shortcut="/">Search</Button>
        <Button variant="ghost">Read the guide <ArrowRight size={iconSize.md} data-nudge="" aria-hidden="true" /></Button>
        <Button variant="secondary" iconOnly aria-label="Settings"><Settings size={iconSize.md} aria-hidden="true" /></Button>
      </Row>
    </Center>
  )
}

const people = [
  { name: 'Emma Collins', note: '', off: 'Follow', on: 'Following', undo: 'Unfollow', icon: <UserPlus size={iconSize.sm} />, avatar: true, tone: 'accent' as const },
  { name: 'Calm interfaces', note: 'Article · 8 min read', off: 'Save', on: 'Saved', undo: 'Remove', icon: <Plus size={iconSize.sm} />, avatar: false, tone: 'quiet' as const },
  { name: 'Ava Mitchell', note: '', off: 'Invite', on: 'Invited', undo: 'Revoke', icon: <Send size={iconSize.sm} />, avatar: true, tone: 'accent' as const },
]
function ActionSwapDemo() {
  const [offline, setOffline] = useState(false)
  return (
    <Column width="lg">
      <ul className={x.swapList}>
        {people.map((p) => (
          <li key={p.name} className={x.swapItem}>
            {p.avatar && <Avatar className={x.avatar32} name={p.name} src={v2Avatar(p.name)} size="sm" />}
            <Title detail={p.note || undefined}>{p.name}</Title>
            <ActionSwap
              size="sm"
              states={[{ id: 'off', label: p.off, icon: p.icon, tone: p.tone, pendingLabel: 'Sending' }, { id: 'on', label: p.on, icon: <Check size={iconSize.sm} />, tone: 'success', hoverLabel: p.undo }]}
              onAction={() => later(800).then(() => { if (offline) throw new Error('offline') })}
            />
          </li>
        ))}
        <li className={x.swapItem}><Switch label="Simulate offline" checked={offline} onCheckedChange={setOffline} /></li>
      </ul>
    </Column>
  )
}

function ButtonGroupDemo() {
  const [zoom, setZoom] = useState(100)
  return (
    <Center>
      <ButtonGroup
        variant="solid" label="Document"
        items={[{ id: 'save', label: 'Save', icon: <Save size={iconSize.sm} /> }, { id: 'preview', label: 'Preview', icon: <Eye size={iconSize.sm} /> }]}
        menu={{ label: 'More document actions', items: [{ id: 'schedule', label: 'Schedule', description: 'Pick a date and time', icon: <Clock size={iconSize.sm} /> }, { id: 'discard', label: 'Discard', icon: <Trash2 size={iconSize.sm} />, destructive: true }] }}
      />
      <ButtonGroup
        label="Zoom"
        items={[
          { id: 'out', label: 'Zoom out', icon: <Minus size={iconSize.sm} />, iconOnly: true, disabled: zoom <= 50, onSelect: () => setZoom((z) => z - 25) },
          { id: 'reset', label: `${zoom}%, reset zoom`, content: `${zoom}%`, onSelect: () => setZoom(100) },
          { id: 'in', label: 'Zoom in', icon: <Plus size={iconSize.sm} />, iconOnly: true, disabled: zoom >= 200, onSelect: () => setZoom((z) => z + 25) },
        ]}
      />
    </Center>
  )
}

function CanvasToolsDemo() {
  const [tool, setTool] = useState('select')
  const [copied, setCopied] = useState(false)
  const share = () => { setCopied(true); void later(1600).then(() => setCopied(false)) }
  const tools = [['select', 'Select', MousePointer2], ['draw', 'Draw', Pencil], ['comment', 'Comment', MessageSquare]] as const
  return (
    <Center>
      <div className={x.toolsScroll} role="region" aria-label="Canvas tools, scrollable" tabIndex={0}>
      <FloatingButtonGroup
        variant="floating"
        label="Canvas tools"
        exclusive
        items={[
          ...tools.map(([id, label, ToolIcon]) => ({ id, label, icon: <ToolIcon size={iconSize.md} />, iconOnly: true, pressed: tool === id, onSelect: () => setTool(id) })),
          { type: 'separator' as const },
          { id: 'undo', label: 'Undo', icon: <Undo2 size={iconSize.md} />, iconOnly: true },
          { id: 'redo', label: 'Redo', icon: <Redo2 size={iconSize.md} />, iconOnly: true, disabled: true },
          { type: 'separator' as const },
          { id: 'share', label: copied ? 'Copied' : 'Share', reserveLabels: ['Share', 'Copied'], icon: copied ? <Check size={iconSize.md} /> : <Link2 size={iconSize.md} />, onSelect: share },
          { id: 'present', label: 'Present', icon: <Play size={iconSize.md} /> },
        ]}
      />
      </div>
      <Muted>Sample canvas. Sharing copies nothing.</Muted>
    </Center>
  )
}

function SplitDemo() {
  const [status, setStatus] = useState<'idle' | 'loading' | 'success'>('idle')
  const publish = () => {
    setStatus('loading')
    void later(900).then(() => setStatus('success')).then(() => later(1600)).then(() => setStatus('idle'))
  }
  return (
    <Center>
      <SplitButton
        label="Publish" icon={<Send size={iconSize.sm} />} status={status} successLabel="Published" onClick={publish}
        actions={[
          { label: 'Schedule', description: 'Pick a date and time', icon: <Clock size={iconSize.sm} /> },
          { label: 'Save draft', description: 'Keep it private for now', icon: <Save size={iconSize.sm} /> },
          { label: 'Discard', icon: <Trash2 size={iconSize.sm} />, destructive: true },
        ]}
      />
      <Muted>Sample action. Nothing is published.</Muted>
    </Center>
  )
}

function ConfirmMorphDemo() {
  const [mode, setMode] = useState('press')
  const [outcome, setOutcome] = useState('ok')
  const run = () => later(1100).then(() => { if (outcome === 'fail') throw new Error('failed') })
  return (
    <Center className={x.confirmStage}>
      <div className={x.confirmRow}>
        <Folder size={iconSize.sm} aria-hidden="true" />
        <span>Northwind redesign</span>
        <ConfirmMorph key={mode} label="Delete project" icon={<Trash2 size={iconSize.sm} />} prompt="Delete it?" confirmMode={mode as ConfirmMorphMode} onConfirm={run} onUndo={() => later(600)} />
      </div>
      <SegmentedControl label="Confirm with" value={mode} onValueChange={setMode} options={[{ value: 'press', label: 'Click' }, { value: 'hold', label: 'Hold' }, { value: 'countdown', label: 'Countdown' }]} />
      <SegmentedControl label="Outcome" value={outcome} onValueChange={setOutcome} options={[{ value: 'ok', label: 'Succeeds' }, { value: 'fail', label: 'Fails' }]} />
    </Center>
  )
}

function HoldDemo() {
  const [round, setRound] = useState(0)
  const [done, setDone] = useState(false)
  return (
    <Center>
      <HoldToConfirm key={round} tone="danger" label="Hold to delete" holdingLabel="Keep holding" confirmedLabel="Deleted" onConfirm={() => setDone(true)} />
      {done ? <Button size="sm" variant="ghost" onClick={() => { setDone(false); setRound(round + 1) }}><RefreshCw size={iconSize.sm} /> Reset</Button> : <p className={x.holdNote}>Hold for 1.2 seconds</p>}
    </Center>
  )
}

const morphs: { name: IconMorphName; off: string; on: string }[] = [
  { name: 'menu', off: 'Menu', on: 'Close' },
  { name: 'play', off: 'Paused', on: 'Playing' },
  { name: 'plus', off: 'Add to list', on: 'Added' },
  { name: 'copy', off: 'Copy', on: 'Copied' },
  { name: 'theme', off: 'Light', on: 'Dark' },
  { name: 'chevron', off: 'Show details', on: 'Hide details' },
  { name: 'bell', off: 'Alerts off', on: 'Alerts on' },
  { name: 'heart', off: '128 likes', on: '129 likes' },
]
function IconMorphDemo() {
  const [on, setOn] = useState<Record<string, boolean>>({ bell: true })
  return (
    <div className={x.tileGrid}>
      <div className={s.tiles}>
        {morphs.map((item) => (
          // reuse-ok: the whole tile with its morphing icon is one toggle
          <button key={item.name} type="button" className={s.tile} data-accent={item.name === 'bell'} aria-pressed={!!on[item.name]} onClick={() => setOn({ ...on, [item.name]: !on[item.name] })}>
            <IconMorph name={item.name} state={!!on[item.name]} size={20} />
            <span>{on[item.name] ? item.on : item.off}</span>
          </button>
        ))}
      </div>
    </div>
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
    <Surface width="lg" className={x.postCard}>
      <Row>
        <Avatar className={x.avatar32} name="Sofia Ramirez" src={v2Avatar('Sofia Ramirez')} size="sm" />
        <Title detail="Atlas 2.4 · Sep 16">Sofia Ramirez</Title>
      </Row>
      <div className={x.postText}><strong>Offline drafts are here</strong><span>Keep editing offline. Drafts sync when you reconnect.</span></div>
      <Reactions options={reactionOptions} defaultValue={[{ id: 'party', count: 12, reacted: false, people: ['Emma', 'Marcus'] }, { id: 'like', count: 9, reacted: false, people: ['Ava', 'Emma'] }, { id: 'idea', count: 4, reacted: true, people: ['Marcus', 'Ava'] }]} />
    </Surface>
  )
}

const inbox = [
  { id: 'e', name: 'Emma Collins', subject: 'Launch checklist', preview: 'QA signed off.', time: '9:41' },
  { id: 'm', name: 'Marcus Johnson', subject: 'Invoice INV-2048', preview: 'Due October 3.', time: '8:15' },
  { id: 'a', name: 'Ava Mitchell', subject: 'Friday readout', preview: 'Room 4B at 2 pm.', time: 'Yesterday' },
  { id: 's', name: 'Sofia Ramirez', subject: 'Design crit notes', preview: 'New navigation ideas.', time: 'Mon' },
]
function SwipeDemo() {
  const [rows, setRows] = useState(inbox)
  const remove = (id: string) => setRows((r) => r.filter((row) => row.id !== id))
  return (
    <Column width="lg" style={{ maxWidth: 'calc(var(--unit) * 110)' }}>
      <Row between className={x.swipeHead}><Title>Inbox</Title><Muted>{rows.length} remaining</Muted></Row>
      <div className={x.swipeBody}>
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
      {rows.length < inbox.length ? <Row className={x.swipeHead}><Button size="sm" variant="secondary" onClick={() => setRows(inbox)}>Restore inbox</Button></Row> : <div className={x.swipeHead}><Muted>Swipe to archive or delete.</Muted></div>}
    </Column>
  )
}

function ExpandableCardDemo() {
  const [done, setDone] = useState(['Copy review', 'Empty states', 'Keyboard pass', 'Dark mode'])
  const all = ['Copy review', 'Empty states', 'Keyboard pass', 'Dark mode', 'Release notes', 'Rollback plan']
  return (
    <Center>
      <ExpandableCard title="Launch checklist" description={`${done.length} of ${all.length} items complete`} progress={done.length / all.length} width={400} expandedWidth={400}>
        <ul className={s.list}>
          {all.map((task) => (
            <li key={task} className={s.item}>
              <Switch label={task} checked={done.includes(task)} onCheckedChange={(v) => setDone(v ? [...done, task] : done.filter((t) => t !== task))} />
            </li>
          ))}
        </ul>
      </ExpandableCard>
    </Center>
  )
}

function ScrollDemo() {
  const rooms = [['Living room', art.lamp], ['Sunroom', art.coast], ['Study', art.desk], ['Lounge', art.chair], ['Terrace', art.dusk], ['Studio', art.vase]]
  const [tab, setTab] = useState('rooms')
  const viewport = useRef<HTMLDivElement>(null)
  const nudge = (dir: number) => viewport.current?.scrollBy({ left: dir * 224, behavior: 'smooth' })
  return (
    <Surface width="lg" className={x.roomsCard} style={{ maxWidth: 'calc(var(--unit) * 130)', padding: 'var(--space-3) var(--space-3) calc(var(--space-6) - var(--space-0-5) - var(--space-px))', gap: 'var(--space-3)' }}>
      <div className={x.roomsBar}>
        <SegmentedControl label="Section" value={tab} onValueChange={setTab} options={[{ value: 'rooms', label: 'Rooms' }, { value: 'activity', label: 'Activity' }]} />
        {tab === 'rooms' && (
          <div className={x.roomsNav}>
            <Button size="sm" variant="ghost" iconOnly aria-label="Scroll left" onClick={() => nudge(-1)}><ChevronLeft size={iconSize.md} /></Button>
            <Button size="sm" variant="ghost" iconOnly aria-label="Scroll right" onClick={() => nudge(1)}><ChevronRight size={iconSize.md} /></Button>
          </div>
        )}
      </div>
      {tab === 'rooms' ? (
        <ScrollArea orientation="horizontal" scrollbars="auto" label="Rooms" snap="x proximity" viewportRef={viewport}>
          <div className={x.roomsRow}>
            {rooms.map(([name, src]) => (
              <figure key={name} className={x.figure}>
                <div><Photo src={src} /></div>
                <figcaption>{name}</figcaption>
              </figure>
            ))}
          </div>
        </ScrollArea>
      ) : (
        <ul className={s.list}>
          {rooms.map(([name]) => <li key={name} className={s.item}><span>{name} was updated</span><span>Sample data</span></li>)}
        </ul>
      )}
    </Surface>
  )
}

function TabsDemo() {
  const panels = [
    { value: 'overview', label: 'Overview', icon: FileText, text: '12 projects in this workspace' },
    { value: 'activity', label: 'Activity', icon: Clock, text: '8 updates since yesterday' },
    { value: 'settings', label: 'Settings', icon: Settings, text: 'Notifications and access' },
  ]
  return (
    <Center>
      <Tabs defaultValue="overview">
        <TabsList aria-label="Sections">{panels.map((p) => <TabsTrigger key={p.value} value={p.value}>{p.label}</TabsTrigger>)}</TabsList>
        {panels.map((p) => (
          <TabsContent key={p.value} value={p.value}><Row className={x.tabNote}><p.icon size={iconSize.sm} aria-hidden="true" />{p.text}</Row></TabsContent>
        ))}
      </Tabs>
    </Center>
  )
}

const trail = [['Projects', 'Arc launch', 'Website refresh'], ['Arc launch', 'Design review', 'Press kit'], ['Design review', 'Motion pass', 'Final copy']]
function BreadcrumbDemo() {
  const [path, setPath] = useState(['Projects', 'Arc launch', 'Design review'])
  const children = trail.find((t) => t[0] === path[path.length - 1])?.slice(1) ?? []
  return (
    <div className={x.crumbs}>
      <Breadcrumb maxItems={3} items={path.map((label, i) => (i === path.length - 1 ? { label } : { label, onClick: () => setPath(path.slice(0, i + 1)) }))} />
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div key={path.join('/')} {...enter}>
          {children.map((c) => (
            // reuse-ok: the whole folder row is one hit area
            <button key={c} type="button" className={x.crumbRow} onClick={() => setPath([...path, c])} aria-label={`Open ${c}`}><FileText size={iconSize.sm} aria-hidden="true" /><span>{c}</span><ChevronRight size={iconSize.sm} aria-hidden="true" /></button>
          ))}
          {!children.length && <Muted>Nothing inside yet</Muted>}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

function PaginationDemo() {
  const [page, setPage] = useState(2)
  return (
    <Center>
      <Pagination page={page} pageCount={12} total={117} pageSize={10} onPageChange={setPage} />
    </Center>
  )
}

function ResizableDemo() {
  const [shares, setShares] = useState([24, 46, 30])
  const [width, setWidth] = useState(650)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const node = box.current
    if (!node) return
    const watch = new ResizeObserver(() => setWidth(node.clientWidth))
    watch.observe(node)
    setWidth(node.clientWidth)
    return () => watch.disconnect()
  }, [])
  const px = (i: number) => `${Math.round((shares[i] / 100) * width)} px`
  return (
    <div ref={box} className={x.panels}>
      <ResizablePanels label="Workspace" onLayoutChange={setShares}>
        <ResizablePanel id="sidebar" label="Sidebar" defaultSize={24} minSize={110} collapsible><div className={`${x.pane} ${x.paneSide}`}><Title>Sidebar</Title><span className={x.size}>{px(0)}</span><div className={x.paneLines}><Lines /></div></div></ResizablePanel>
        <ResizablePanel id="content" label="Content" defaultSize={46} minSize={160}><div className={`${x.pane} ${x.paneMain}`}><Title>Content</Title><span className={x.size}>{px(1)}</span><div className={x.paneLines}><Lines count={4} /></div></div></ResizablePanel>
        <ResizablePanel id="details" label="Details" defaultSize={30} minSize={110} collapsible><div className={`${x.pane} ${x.paneSide}`}><Title>Details</Title><span className={x.size}>{px(2)}</span><div className={x.paneLines}><Lines /></div></div></ResizablePanel>
      </ResizablePanels>
    </div>
  )
}

export const arcDemos: Record<string, ComponentType> = {
  button: ButtonDemo,
  'action-button': () => <Center><ActionButton label="Save changes" successLabel="Saved" pendingLabel="Saving" onAction={() => later(1200)} /></Center>,
  'action-swap': ActionSwapDemo,
  'button-group': ButtonGroupDemo,
  'confirm-morph': ConfirmMorphDemo,
  'copy-button': () => (
    <Center>
      <div className={x.shareLink}>
        <span>Share link</span>
        <CopyButton preview value="https://example.com/launch" label="Copy link" />
        <CopyButton preview value="npm install @ui-system/copy-button" label="Copy command" iconOnly />
      </div>
    </Center>
  ),
  'floating-button-group': CanvasToolsDemo,
  'hold-to-confirm': HoldDemo,
  'icon-morph': IconMorphDemo,
  reactions: ReactionsDemo,
  'split-button': SplitDemo,
  'swipe-actions': SwipeDemo,
  'theme-switch': () => <Theme />,
  'theme-switch-rise': () => <Theme variant="rise" />,
  'theme-switch-split': () => <Theme variant="split" />,
  accordion: () => (
    <Column width="lg" style={{ maxWidth: 'calc(var(--unit) * 115)' }}>
      <Accordion items={[{ title: 'What is included?', content: 'React components with keyboard support and reduced motion.' }, { title: 'Can I use this in a product?', content: 'Yes. The vendored items are MIT licensed.' }]} />
    </Column>
  ),
  'expandable-card': ExpandableCardDemo,
  'expandable-text': () => (
    <div className={x.textCard}>
      <div className={x.thumb}><Photo src={art.vase} alt="Cobalt stoneware vase" /></div>
      <div>
        <div className={x.expTitle}>{'Cobalt stoneware vase'}</div>
        <ExpandableText lines={2}>Thrown in three soft curves, this vase catches the light along each ridge. The glaze pools darker in the hollows and runs thin at the lip, so no two pieces read the same. Each one is fired twice and finished by hand.</ExpandableText>
      </div>
    </div>
  ),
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
