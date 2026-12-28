/** Live demos for the vendored (free, MIT) items. Original items render with their own sample defaults. */
import { iconSize } from '../design-system/tokens/tokens'
import { useEffect, useRef, useState, type ComponentType } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Archive, ArrowRight, Check, ChevronLeft, ChevronRight, Clock, Download, Eye, ExternalLink, FileText, Folder, Globe, HardDrive, Heart, Image, Inbox, Lightbulb, Link2, ListMusic, Lock, MessageSquare, Minus, MousePointer2, Music2, PartyPopper, Pencil, Pin, Play, Plus, Redo2, RefreshCw, Save, Search, Send, Settings, ShieldCheck, SlidersHorizontal, ThumbsUp, Trash2, Undo2, UserPlus } from 'lucide-react'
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
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { Center, Foot, Lines, Meta, Muted, Photo, Row, Surface, Title, Window } from './stage'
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

function Theme({ variant }: { variant?: 'rise' | 'split' }) {
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  const tiny = useMediaQuery('(max-width: 360px)')
  return (
    <Center width="lg">
      <Window title="Appearance" width="lg">
        <div className={x.preferenceRow}>
          <Title detail="Applies to this sample workspace">Theme</Title>
          <ThemeSwitch theme={theme} variant={variant} label="Switch theme" iconOnly={tiny} onThemeChange={(next) => setTheme(next)} />
        </div>
        <div className={x.themePreview} data-theme={theme}>
          <div className={x.themePreviewCard}>
            <div className={x.themePreviewHead}><span /><span /></div>
            <Lines count={2} />
            <div className={x.themePreviewActions}><span>Publish</span><span>Save draft</span></div>
          </div>
        </div>
        <Meta><Eye size={iconSize.sm} aria-hidden="true" /> Preview only. The documentation theme does not change.</Meta>
      </Window>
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
    <Center width="lg">
      <Window title="Weekly revenue report">
        <Meta><FileText size={iconSize.sm} aria-hidden="true" /> Draft · edited 2 hours ago</Meta>
        <Lines count={3} />
        <Foot>
          <Button status={status} successLabel="Published" onClick={upload}><Send size={iconSize.md} aria-hidden="true" /> Publish report</Button>
          <Button variant="soft">Save draft</Button>
          <span data-push="" style={{ display: 'inline-flex', gap: 'var(--space-1)' }}>
            <Button variant="ghost">Preview <ArrowRight size={iconSize.md} data-nudge="" aria-hidden="true" /></Button>
            <Button variant="secondary" iconOnly aria-label="Report settings"><Settings size={iconSize.md} aria-hidden="true" /></Button>
          </span>
        </Foot>
      </Window>
      <Muted>Sample report. Publishing goes nowhere.</Muted>
    </Center>
  )
}

function ActionButtonDemo() {
  const [offline, setOffline] = useState(false)
  const save = () => later(1100).then(() => { if (offline) throw new Error('offline') })
  return (
    <Center width="lg">
      <Window title="Workspace settings" width="lg">
        <Row className={x.projectIdentity}>
          <Avatar className={x.avatar40} name="Northwind Studio" size="md" />
          <Title detail="Sample workspace · 8 members">Workspace profile</Title>
        </Row>
        <div className={x.settingsList}>
          <div><span>Workspace name</span><strong>Northwind Studio</strong></div>
          <div><span>Public profile</span><strong>Visible to members</strong></div>
        </div>
        <Row between className={x.settingControl}>
          <Switch label="Simulate offline" checked={offline} onCheckedChange={setOffline} />
          <Meta>Failure state</Meta>
        </Row>
        <Foot>
          <ActionButton label="Save changes" successLabel="Saved" pendingLabel="Saving" errorLabel="Try again" onAction={save} />
          <Button variant="soft">Discard</Button>
          <span data-push=""><Button variant="ghost">Advanced <ArrowRight size={iconSize.md} data-nudge="" aria-hidden="true" /></Button></span>
        </Foot>
      </Window>
      <Muted>Sample settings. Saving goes nowhere.</Muted>
    </Center>
  )
}

function CopyButtonDemo() {
  const link = 'https://reports.example.com/northwind/weekly'
  const embed = '<iframe src="https://reports.example.com/embed/weekly" title="Weekly report"></iframe>'
  return (
    <Center width="lg">
      <Window title="Share report" width="lg">
        <Row between>
          <Row className={x.projectIdentity}>
            <span className={x.projectIcon}><Globe size={iconSize.md} aria-hidden="true" /></span>
            <Title detail="Anyone with the link can view">Public link</Title>
          </Row>
          <Meta className={x.shareAccess}>Sample access</Meta>
        </Row>
        <CopyButton preview value={link} label="Copy link" />
        <div className={x.embedRow}>
          <div className={x.embedCopy}><span>Embed code</span><code>{embed}</code></div>
          <CopyButton iconOnly value={embed} label="Copy embed code" />
        </div>
        <Foot>
          <Button variant="soft"><Lock size={iconSize.sm} aria-hidden="true" /> Manage access</Button>
          <span data-push=""><Button variant="ghost">Open link <ExternalLink size={iconSize.md} data-nudge="" aria-hidden="true" /></Button></span>
        </Foot>
      </Window>
      <Muted>Sample sharing. Copying uses your clipboard.</Muted>
    </Center>
  )
}

const people = [
  { name: 'Emma Collins', note: 'Product designer', off: 'Follow', on: 'Following', undo: 'Unfollow', pending: 'Following', icon: <UserPlus size={iconSize.sm} />, avatar: true, tone: 'accent' as const },
  { name: 'Calm interfaces', note: 'Article · 8 min read', off: 'Save', on: 'Saved', undo: 'Remove', pending: 'Saving', icon: <Plus size={iconSize.sm} />, avatar: false, tone: 'quiet' as const },
  { name: 'Ava Mitchell', note: 'Research lead', off: 'Invite', on: 'Invited', undo: 'Revoke', pending: 'Inviting', icon: <Send size={iconSize.sm} />, avatar: true, tone: 'accent' as const },
]
function ActionSwapDemo() {
  const [offline, setOffline] = useState(false)
  return (
    <Center width="lg">
      <Window title="Community" width="lg">
        <Row between className={x.sceneHead}>
          <Title detail="People and saved items">Network</Title>
          <Meta>{people.length} connections</Meta>
        </Row>
        <ul className={x.swapList}>
          {people.map((p) => (
            <li key={p.name} className={x.swapItem}>
              <Avatar className={x.avatar32} name={p.name} src={p.avatar ? v2Avatar(p.name) : undefined} shape={p.avatar ? 'circle' : 'square'} size="sm" />
              <Title detail={p.note}>{p.name}</Title>
              <ActionSwap
                size="sm"
                states={[{ id: 'off', label: p.off, icon: p.icon, tone: p.tone, pendingLabel: p.pending }, { id: 'on', label: p.on, icon: <Check size={iconSize.sm} />, tone: 'success', hoverLabel: p.undo }]}
                onAction={() => later(800).then(() => { if (offline) throw new Error('offline') })}
              />
            </li>
          ))}
          <li className={`${x.swapItem} ${x.swapControl}`}><Switch label="Simulate offline" checked={offline} onCheckedChange={setOffline} /><span>Failure state</span></li>
        </ul>
      </Window>
      <Muted>Sample network. Invitations are not sent.</Muted>
    </Center>
  )
}

function ButtonGroupDemo() {
  const [zoom, setZoom] = useState(100)
  const [saved, setSaved] = useState(false)
  const save = () => {
    setSaved(true)
    void later(1800).then(() => setSaved(false))
  }
  return (
    <Center width="lg">
      <Window title="Product spec" width="lg">
        <div className={x.editorToolbar}>
          <ButtonGroup
            variant="solid" label="Document" collapseLabels
            items={[
              { id: 'save', label: saved ? 'Saved' : 'Save', reserve: ['Save', 'Saved'], icon: saved ? <Check size={iconSize.sm} /> : <Save size={iconSize.sm} />, onSelect: save },
              { id: 'preview', label: 'Preview', icon: <Eye size={iconSize.sm} /> },
            ]}
            menu={{ label: 'More document actions', items: [{ id: 'schedule', label: 'Schedule', description: 'Pick a date and time', icon: <Clock size={iconSize.sm} /> }, { id: 'discard', label: 'Discard', icon: <Trash2 size={iconSize.sm} />, destructive: true }] }}
          />
          <ButtonGroup
            label="Zoom" collapseLabels
            items={[
              { id: 'out', label: 'Zoom out', icon: <Minus size={iconSize.sm} />, iconOnly: true, disabled: zoom <= 50, onSelect: () => setZoom((z) => z - 25) },
              { id: 'reset', label: `${zoom}%, reset zoom`, content: `${zoom}%`, onSelect: () => setZoom(100) },
              { id: 'in', label: 'Zoom in', icon: <Plus size={iconSize.sm} />, iconOnly: true, disabled: zoom >= 200, onSelect: () => setZoom((z) => z + 25) },
            ]}
          />
        </div>
        <Meta><FileText size={iconSize.sm} aria-hidden="true" /> Draft · edited 12 minutes ago · {zoom}% zoom</Meta>
        <Lines count={4} />
      </Window>
      <Muted>Sample document. Toolbar actions stay local.</Muted>
    </Center>
  )
}

function CanvasToolsDemo() {
  const [tool, setTool] = useState('select')
  const [copied, setCopied] = useState(false)
  const compact = useMediaQuery('(max-width: 520px)')
  const tiny = useMediaQuery('(max-width: 360px)')
  const share = () => { setCopied(true); void later(1600).then(() => setCopied(false)) }
  const tools = [['select', 'Select', MousePointer2], ['draw', 'Draw', Pencil], ['comment', 'Comment', MessageSquare]] as const
  const toolItems = tools.map(([id, label, ToolIcon]) => ({ id, label, icon: <ToolIcon size={iconSize.md} />, iconOnly: true, pressed: tool === id, onSelect: () => setTool(id) }))
  const shareItem = { id: 'share', label: copied ? 'Copied' : 'Share', reserveLabels: ['Share', 'Copied'], icon: copied ? <Check size={iconSize.md} /> : <Link2 size={iconSize.md} />, onSelect: share }
  const presentItem = { id: 'present', label: 'Present', icon: <Play size={iconSize.md} /> }
  return (
    <Center width="xl">
      <Window title="Homepage wireframe" width="xl">
        <Row between className={x.canvasHead}>
          <Title detail="Frame 24 · Marketing page">Hero exploration</Title>
          <Meta>100% · Sample canvas</Meta>
        </Row>
        <div className={x.canvasBoard}>
          <div className={x.artboard}>
            <div className={x.artboardBar}><span /><span /></div>
            <div className={x.artboardHero}>
              <div className={x.artboardCopy}><Lines count={3} /><span className={x.artboardButton} /></div>
              <div className={x.artboardMedia}><Image size={iconSize.lg} aria-hidden="true" /></div>
            </div>
            <div className={x.artboardCards}><span /><span /><span /></div>
          </div>
          <div className={x.canvasDock} role="region" aria-label="Canvas tools, scrollable" tabIndex={0}>
            <FloatingButtonGroup
              variant="floating"
              label="Canvas tools"
              exclusive
              iconOnly={compact}
              items={tiny
                ? [...toolItems, shareItem]
                : compact
                  ? [...toolItems, { type: 'separator' as const }, shareItem, presentItem]
                  : [
                    ...toolItems,
                    { type: 'separator' as const },
                    { id: 'undo', label: 'Undo', icon: <Undo2 size={iconSize.md} />, iconOnly: true },
                    { id: 'redo', label: 'Redo', icon: <Redo2 size={iconSize.md} />, iconOnly: true, disabled: true },
                    { type: 'separator' as const },
                    shareItem,
                    presentItem,
                  ]}
            />
          </div>
        </div>
      </Window>
      <Muted>Sample canvas. Share feedback is simulated.</Muted>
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
    <Center width="lg">
      <Window title="March product update" width="lg">
        <Meta><FileText size={iconSize.sm} aria-hidden="true" /> Newsletter draft · sample audience</Meta>
        <Lines count={3} />
        <Foot>
          <SplitButton
            label="Publish" icon={<Send size={iconSize.sm} />} status={status} successLabel="Published" onClick={publish}
            actions={[
              { label: 'Schedule', description: 'Pick a date and time', icon: <Clock size={iconSize.sm} /> },
              { label: 'Save draft', description: 'Keep it private for now', icon: <Save size={iconSize.sm} /> },
              { label: 'Discard', icon: <Trash2 size={iconSize.sm} />, destructive: true },
            ]}
          />
          <Button variant="soft"><Eye size={iconSize.sm} aria-hidden="true" /> Preview</Button>
          <span data-push=""><Meta>Autosaved 2 minutes ago</Meta></span>
        </Foot>
      </Window>
      <Muted>Sample action. Nothing is published.</Muted>
    </Center>
  )
}

function ConfirmMorphDemo() {
  const [mode, setMode] = useState('press')
  const [outcome, setOutcome] = useState('ok')
  const run = () => later(1100).then(() => { if (outcome === 'fail') throw new Error('failed') })
  return (
    <Center width="lg">
      <Window title="Project settings" width="lg">
        <Row between className={x.projectHead}>
          <Row className={x.projectIdentity}>
            <span className={x.projectIcon}><Folder size={iconSize.md} aria-hidden="true" /></span>
            <Title detail="Sample project · 12 documents">Northwind redesign</Title>
          </Row>
          <Meta><ShieldCheck size={iconSize.sm} aria-hidden="true" /> Private</Meta>
        </Row>
        <div className={x.dangerZone}>
          <div className={x.dangerCopy}>
            <strong>Delete project</strong>
            <span>Removes this sample project, its files and its sharing links.</span>
          </div>
          <ConfirmMorph key={mode} label="Delete project" icon={<Trash2 size={iconSize.sm} />} prompt="Delete it?" confirmMode={mode as ConfirmMorphMode} onConfirm={run} onUndo={() => later(600)} />
        </div>
        <div className={x.demoControls}>
          <div><span>Confirm with</span><SegmentedControl label="Confirm with" value={mode} onValueChange={setMode} options={[{ value: 'press', label: 'Click' }, { value: 'hold', label: 'Hold' }, { value: 'countdown', label: 'Countdown' }]} /></div>
          <div><span>Outcome</span><SegmentedControl label="Outcome" value={outcome} onValueChange={setOutcome} options={[{ value: 'ok', label: 'Succeeds' }, { value: 'fail', label: 'Fails' }]} /></div>
        </div>
      </Window>
      <Muted>Sample destructive action. Nothing is deleted.</Muted>
    </Center>
  )
}

function HoldDemo() {
  const [round, setRound] = useState(0)
  const [done, setDone] = useState(false)
  return (
    <Center width="lg">
      <Window title="Storage" width="lg">
        <Row between>
          <Row className={x.projectIdentity}>
            <span className={x.projectIcon}><HardDrive size={iconSize.md} aria-hidden="true" /></span>
            <Title detail="Northwind redesign · sample archive">Project archive</Title>
          </Row>
          <Meta>8.4 GB</Meta>
        </Row>
        <div className={x.dangerZone}>
          <div className={x.dangerCopy}>
            <strong>Delete archive</strong>
            <span>Removes stored exports and local backups in this sample.</span>
          </div>
          <HoldToConfirm key={round} tone="danger" label="Hold to delete archive" holdingLabel="Keep holding" confirmedLabel="Archive deleted" onConfirm={() => setDone(true)} />
        </div>
        <Foot>
          {done
            ? <Button size="sm" variant="secondary" onClick={() => { setDone(false); setRound(round + 1) }}><RefreshCw size={iconSize.sm} aria-hidden="true" /> Restore sample</Button>
            : <Meta>Hold for 1.2 seconds. Releasing early rewinds the fill.</Meta>}
        </Foot>
      </Window>
      <Muted>Sample archive. Nothing is deleted.</Muted>
    </Center>
  )
}

function MorphToggle({ name, state, label, primary = false, onToggle }: { name: IconMorphName; state: boolean; label: string; primary?: boolean; onToggle: () => void }) {
  return (
    <Button type="button" variant={primary ? 'primary' : 'secondary'} size={primary ? 'lg' : 'md'} iconOnly aria-label={label} aria-pressed={state} className={primary ? x.playerPlay : undefined} onClick={onToggle}>
      <IconMorph name={name} state={state} size={primary ? iconSize.xl : iconSize.lg} />
    </Button>
  )
}

function IconMorphDemo() {
  const [on, setOn] = useState<Record<IconMorphName, boolean>>({ menu: false, play: true, plus: false, copy: false, theme: false, chevron: false, bell: true, heart: false })
  const toggle = (name: IconMorphName) => {
    setOn((current) => ({ ...current, [name]: !current[name] }))
    if (name === 'copy') void later(1600).then(() => setOn((current) => ({ ...current, copy: false })))
  }
  return (
    <Center width="lg">
      <Window title="Now playing" width="lg">
        <div className={x.playerBar}>
          <MorphToggle name="menu" state={on.menu} label={on.menu ? 'Close player menu' : 'Open player menu'} onToggle={() => toggle('menu')} />
          <Title detail="Design systems podcast">Motion as feedback</Title>
          <MorphToggle name="theme" state={on.theme} label={on.theme ? 'Use light player theme' : 'Use dark player theme'} onToggle={() => toggle('theme')} />
        </div>
        <div className={x.playerBody}>
          <div className={x.album}>
            <Photo src={art.dusk} alt="Dusk coloured episode artwork" />
            <span><Music2 size={iconSize.sm} aria-hidden="true" /></span>
          </div>
          <div className={x.trackInfo}>
            <div className={x.trackTitle}>
              <strong>Motion as feedback</strong>
              <span>Chapter 4 · 18 minutes remaining</span>
            </div>
            <div className={x.playProgress} aria-hidden="true"><span /></div>
            <div className={x.playerControls}>
              <MorphToggle name="plus" state={on.plus} label={on.plus ? 'Remove episode from queue' : 'Add episode to queue'} onToggle={() => toggle('plus')} />
              <MorphToggle name="play" state={on.play} primary label={on.play ? 'Pause episode' : 'Play episode'} onToggle={() => toggle('play')} />
              <MorphToggle name="copy" state={on.copy} label={on.copy ? 'Episode link copied' : 'Copy episode link'} onToggle={() => toggle('copy')} />
              <MorphToggle name="heart" state={on.heart} label={on.heart ? 'Unlike episode' : 'Like episode'} onToggle={() => toggle('heart')} />
            </div>
            <Meta><ListMusic size={iconSize.sm} aria-hidden="true" /> Episode 12 · sample audio player</Meta>
          </div>
        </div>
        <div className={x.playerFoot}>
          <Button size="sm" variant="ghost" aria-pressed={on.bell} onClick={() => toggle('bell')}><IconMorph name="bell" state={on.bell} size={iconSize.lg} />{on.bell ? 'Alerts on' : 'Alerts off'}</Button>
          <Button size="sm" variant="ghost" aria-expanded={on.chevron} onClick={() => toggle('chevron')}><IconMorph name="chevron" state={on.chevron} size={iconSize.lg} />{on.chevron ? 'Hide details' : 'Show details'}</Button>
        </div>
      </Window>
      <Muted>Sample player. No audio plays.</Muted>
    </Center>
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
    <Center width="lg">
      <Surface width="lg" className={x.postCard}>
        <Row between>
          <Row className={x.projectIdentity}>
            <Avatar className={x.avatar32} name="Sofia Ramirez" src={v2Avatar('Sofia Ramirez')} size="sm" />
            <Title detail="Atlas 2.4 · Sep 16">Sofia Ramirez</Title>
          </Row>
          <Meta>Release notes</Meta>
        </Row>
        <div className={x.postText}><strong>Offline drafts are here</strong><span>Keep editing offline. Drafts sync when you reconnect. This sample update shows how a team can acknowledge the release without opening a reply thread.</span></div>
        <div className={x.postFooter}>
          <Reactions options={reactionOptions} defaultValue={[{ id: 'party', count: 12, reacted: false, people: ['Emma', 'Marcus'] }, { id: 'like', count: 9, reacted: false, people: ['Ava', 'Emma'] }, { id: 'idea', count: 4, reacted: true, people: ['Marcus', 'Ava'] }]} />
          <Meta><MessageSquare size={iconSize.sm} aria-hidden="true" /> 6 sample comments</Meta>
        </div>
      </Surface>
      <Muted>Sample update. Reactions stay local.</Muted>
    </Center>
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
    <Center width="lg">
      <Window title="Mail" width="lg">
        <Row between className={x.swipeHead}>
          <Row className={x.projectIdentity}>
            <span className={x.projectIcon}><Inbox size={iconSize.md} aria-hidden="true" /></span>
            <Title detail="Sample account">Inbox</Title>
          </Row>
          <Meta>{rows.length} remaining</Meta>
        </Row>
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
        <Foot>
          {rows.length < inbox.length
            ? <Button size="sm" variant="secondary" onClick={() => setRows(inbox)}><RefreshCw size={iconSize.sm} aria-hidden="true" /> Restore inbox</Button>
            : <Meta>Swipe a message, or open its row menu for the same actions.</Meta>}
        </Foot>
      </Window>
      <Muted>Sample messages. Archive and delete stay local.</Muted>
    </Center>
  )
}

function AccordionDemo() {
  const items = [
    { title: 'What is included?', icon: <FileText size={iconSize.sm} aria-hidden="true" />, meta: 'Overview', content: 'React components, blocks and templates with keyboard support, semantic markup and reduced-motion paths.' },
    { title: 'Can I use this in a product?', icon: <Lock size={iconSize.sm} aria-hidden="true" />, meta: 'License', content: 'Yes. The vendored items are MIT licensed. Check the third-party notices when you redistribute them.' },
    { title: 'How do design values ship?', icon: <Settings size={iconSize.sm} aria-hidden="true" />, meta: 'Tokens', content: 'One token source feeds the CSS custom properties, component styles, documentation and registry output.' },
    { title: 'Does motion respect accessibility?', icon: <ShieldCheck size={iconSize.sm} aria-hidden="true" />, meta: 'Access', content: 'Every animated component has a reduced-motion branch, and interactions remain available from the keyboard.' },
  ]
  return (
    <Center width="lg">
      <Window title="Help center" width="lg">
        <Row between>
          <Title detail="Answers about the component library">Getting started</Title>
          <Meta>{items.length} answers</Meta>
        </Row>
        <Accordion size="lg" items={items} />
      </Window>
      <Muted>Sample help content for the library.</Muted>
    </Center>
  )
}

function ExpandableCardDemo() {
  const [done, setDone] = useState(['Copy review', 'Empty states', 'Keyboard pass', 'Dark mode'])
  const all = ['Copy review', 'Empty states', 'Keyboard pass', 'Dark mode', 'Release notes', 'Rollback plan']
  return (
    <Center width="xl">
      <Window title="Launch operations" width="xl">
        <Row between>
          <Title detail="Website refresh · sample rollout">Launch plan</Title>
          <Meta>Owner Ava Mitchell</Meta>
        </Row>
        <ExpandableCard defaultExpanded title="Launch checklist" description={`${done.length} of ${all.length} items complete`} progress={done.length / all.length} width={320} expandedWidth={520} icon={<Send size={iconSize.md} aria-hidden="true" />}>
          <div className={x.checklistMeta}><span>Review before Friday</span><span>Sample checklist</span></div>
          <ul className={s.list}>
            {all.map((task) => (
              <li key={task} className={s.item}>
                <Switch label={task} labelPosition="start" checked={done.includes(task)} onCheckedChange={(v) => setDone(v ? [...done, task] : done.filter((t) => t !== task))} />
              </li>
            ))}
          </ul>
        </ExpandableCard>
      </Window>
      <Muted>Sample rollout. Checklist state stays local.</Muted>
    </Center>
  )
}

function ExpandableTextDemo() {
  return (
    <Center width="lg">
      <Window title="Catalogue" width="lg">
        <Row between>
          <Title detail="Studio ceramics · sample object">Cobalt stoneware vase</Title>
          <Meta>Object 04</Meta>
        </Row>
        <div className={x.textCard}>
          <div className={x.thumb}><Photo src={art.vase} alt="Cobalt stoneware vase" /></div>
          <div>
            <div className={x.objectFacts}><span>Hand finished</span><span>Stoneware</span></div>
            <ExpandableText lines={3}>Thrown in three soft curves, this vase catches the light along each ridge. The glaze pools darker in the hollows and runs thin at the lip, so no two pieces read the same. Each one is fired twice and finished by hand. The sample description continues with care notes, dimensions and the small variations a buyer should expect before choosing a piece.</ExpandableText>
          </div>
        </div>
      </Window>
      <Muted>Sample catalogue copy.</Muted>
    </Center>
  )
}

function ScrollDemo() {
  const rooms = [['Living room', art.lamp], ['Sunroom', art.coast], ['Study', art.desk], ['Lounge', art.chair], ['Terrace', art.dusk], ['Studio', art.vase]]
  const [tab, setTab] = useState('rooms')
  const viewport = useRef<HTMLDivElement>(null)
  const reduceMotion = useReducedMotion()
  const nudge = (dir: number) => {
    const view = viewport.current
    const card = view?.querySelector('figure')
    if (!view || !card) return
    const gap = parseFloat(getComputedStyle(card.parentElement ?? card).columnGap) || 0
    view.scrollBy({ left: dir * (card.getBoundingClientRect().width + gap), behavior: reduceMotion ? 'auto' : 'smooth' })
  }
  return (
    <Center width="lg">
      <Surface width="lg" className={x.roomsCard}>
        <Row between>
          <Title detail="Six sample spaces">Interior portfolio</Title>
          <Meta>Updated this week</Meta>
        </Row>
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
                  <div><Photo src={src} alt={`${name} interior`} /></div>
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
      <Muted>Sample interiors. Scrolling is native.</Muted>
    </Center>
  )
}

function TabsDemo() {
  const [alerts, setAlerts] = useState(true)
  const [digest, setDigest] = useState(false)
  const projects = [
    ['Website refresh', 'Design review', 'Due Friday'],
    ['Mobile onboarding', 'Prototype pass', '8 tasks'],
    ['Design system audit', 'Token cleanup', 'In progress'],
  ]
  const activity = [
    ['Ava moved Website refresh to review', '9:41'],
    ['Marcus commented on Mobile onboarding', '8:15'],
    ['Sofia updated the motion tokens', 'Yesterday'],
  ]
  return (
    <Center width="lg">
      <Window title="Northwind workspace" width="lg">
        <Row between>
          <Title detail="Sample workspace">Projects</Title>
          <Button size="sm" variant="secondary"><Plus size={iconSize.sm} aria-hidden="true" /> New project</Button>
        </Row>
        <Tabs defaultValue="overview" className={x.workspaceTabs}>
          <TabsList aria-label="Workspace sections" variant="line">
            <TabsTrigger value="overview" count={12}>Overview</TabsTrigger>
            <TabsTrigger value="activity" count={8}>Activity</TabsTrigger>
            <TabsTrigger value="settings">Settings</TabsTrigger>
          </TabsList>
          <TabsContent value="overview" className={x.tabPanel}>
            <div className={x.statGrid}>
              <div className={x.stat}><span>Active</span><strong>12</strong></div>
              <div className={x.stat}><span>In review</span><strong>4</strong></div>
              <div className={x.stat}><span>Members</span><strong>8</strong></div>
            </div>
            <ul className={x.plainList}>
              {projects.map(([name, status, meta]) => <li key={name}><FileText size={iconSize.sm} aria-hidden="true" /><span>{name}</span><em>{status}</em><small>{meta}</small></li>)}
            </ul>
          </TabsContent>
          <TabsContent value="activity" className={x.tabPanel}>
            <ul className={x.plainList}>
              {activity.map(([text, time]) => <li key={text}><Clock size={iconSize.sm} aria-hidden="true" /><span>{text}</span><small>{time}</small></li>)}
            </ul>
          </TabsContent>
          <TabsContent value="settings" className={x.tabPanel}>
            <div className={x.settingsRows}>
              <div><Settings size={iconSize.sm} aria-hidden="true" /><Switch label="Project alerts" checked={alerts} onCheckedChange={setAlerts} /></div>
              <div><Clock size={iconSize.sm} aria-hidden="true" /><Switch label="Weekly digest" checked={digest} onCheckedChange={setDigest} /></div>
            </div>
          </TabsContent>
        </Tabs>
      </Window>
      <Muted>Sample workspace. Settings stay local.</Muted>
    </Center>
  )
}

type FileNode = { label: string; kind: 'folder' | 'file'; meta: string }
const fileTree: Record<string, FileNode[]> = {
  Projects: [
    { label: 'Arc launch', kind: 'folder', meta: '12 items' },
    { label: 'Brand studio', kind: 'folder', meta: '8 items' },
    { label: 'Research', kind: 'folder', meta: '5 items' },
  ],
  'Arc launch': [
    { label: 'Website refresh', kind: 'folder', meta: '6 items' },
    { label: 'Press kit', kind: 'file', meta: 'PDF · 2.4 MB' },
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
    { label: 'Prototype recording', kind: 'file', meta: 'Video · 3:12' },
    { label: 'Measurement notes', kind: 'file', meta: 'Document' },
  ],
}
const fileKind = (label: string) => Object.values(fileTree).flat().find((node) => node.label === label)?.kind ?? 'folder'
function BreadcrumbDemo() {
  const [path, setPath] = useState(['Projects', 'Arc launch', 'Website refresh', 'Design review'])
  const leaf = path[path.length - 1]!
  const children = fileTree[leaf] ?? []
  const leafKind = fileKind(leaf)
  return (
    <Center width="lg">
      <Window title="Project files" width="lg">
        <div className={x.crumbsBar}>
          <Breadcrumb maxItems={3} items={path.map((label, i) => (i === path.length - 1 ? { label } : { label, onClick: () => setPath(path.slice(0, i + 1)) }))} />
        </div>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div key={path.join('/')} {...enter} className={x.filePanel}>
            {children.map((node) => (
              // reuse-ok: the whole file row is one hit area
              <button key={node.label} type="button" className={x.crumbRow} onClick={() => setPath([...path, node.label])} aria-label={`Open ${node.label}`}>
                {node.kind === 'folder' ? <Folder size={iconSize.sm} aria-hidden="true" /> : <FileText size={iconSize.sm} aria-hidden="true" />}
                <span>{node.label}</span><small>{node.meta}</small><ChevronRight size={iconSize.sm} aria-hidden="true" />
              </button>
            ))}
            {!children.length && (
              <div className={x.filePreview}>
                <span className={x.projectIcon}>{leafKind === 'folder' ? <Folder size={iconSize.md} aria-hidden="true" /> : <FileText size={iconSize.md} aria-hidden="true" />}</span>
                <Title detail="Sample preview">{leaf}</Title>
                <Lines count={3} />
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </Window>
      <Muted>Sample files. Navigation stays local.</Muted>
    </Center>
  )
}

const invoiceClients = ['Northwind', 'Aster Studio', 'Brightline', 'Fieldstone', 'Mira Labs', 'Studio K']
const invoiceStatus = ['Paid', 'Open', 'Draft', 'Paid', 'Open', 'Review']
const invoiceAmounts = [1840, 960, 2320, 1180, 740, 1490]
const invoices = Array.from({ length: 24 }, (_, index) => ({
  id: `INV-${2048 + index}`,
  client: invoiceClients[index % invoiceClients.length]!,
  status: invoiceStatus[index % invoiceStatus.length]!,
  amount: `$${invoiceAmounts[index % invoiceAmounts.length]!.toLocaleString('en-US')}`,
}))
function PaginationDemo() {
  const pageSize = 4
  const [page, setPage] = useState(2)
  const rows = invoices.slice((page - 1) * pageSize, page * pageSize)
  return (
    <Center width="lg">
      <Window title="Invoice archive" width="lg">
        <Row between>
          <Title detail="Sample billing records">Invoices</Title>
          <Button size="sm" variant="secondary"><Download size={iconSize.sm} aria-hidden="true" /> Export</Button>
        </Row>
        <div className={x.invoiceHead} aria-hidden="true"><span>Invoice</span><span>Client</span><span>Status</span><span>Amount</span></div>
        <ul className={x.invoiceList}>
          {rows.map((row) => <li key={row.id}><span>{row.id}</span><span>{row.client}</span><em data-tone={row.status.toLowerCase()}>{row.status}</em><strong>{row.amount}</strong></li>)}
        </ul>
        <div className={x.paginationFoot}>
          <Pagination page={page} pageCount={Math.ceil(invoices.length / pageSize)} total={invoices.length} pageSize={pageSize} onPageChange={setPage} />
        </div>
      </Window>
      <Muted>Sample invoices. Export is not wired.</Muted>
    </Center>
  )
}

function ResizableDemo() {
  const compact = useMediaQuery('(max-width: 520px)')
  const tiny = useMediaQuery('(max-width: 360px)')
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
  useEffect(() => { setShares(compact ? [34, 66] : [24, 46, 30]) }, [compact])
  const px = (i: number) => `${Math.round(((shares[i] ?? [24, 46, 30][i] ?? 0) / 100) * width)} px`
  const filesPane = (
    <div className={`${x.pane} ${x.paneSide}`}>
      <div className={x.paneTop}><Title>Files</Title><span className={x.size}>{px(0)}</span></div>
      <div className={x.searchLine}><Search size={iconSize.sm} aria-hidden="true" /><em>{compact ? 'Search' : 'Search files'}</em></div>
      <div className={x.fileTree}>
        <span data-active="true"><Folder size={iconSize.sm} aria-hidden="true" /><em>{compact ? 'Website' : 'Website refresh'}</em></span>
        <span><FileText size={iconSize.sm} aria-hidden="true" /><em>{compact ? 'Hero' : 'Hero copy'}</em></span>
        <span><FileText size={iconSize.sm} aria-hidden="true" /><em>{compact ? 'Tasks' : 'Launch checklist'}</em></span>
      </div>
    </div>
  )
  const documentPane = (
    <div className={`${x.pane} ${x.paneMain}`}>
      <div className={x.paneTop}><Title detail="Draft">Hero copy</Title><span className={x.size}>{px(1)}</span></div>
      <div className={x.documentHead}><span>Website refresh</span><strong>{compact ? 'Calm launch page' : 'Design the calmest launch page'}</strong></div>
      <Lines count={4} />
    </div>
  )
  const inspectorPane = (
    <div className={`${x.pane} ${x.paneSide}`}>
      <div className={x.paneTop}><Title>Inspector</Title><span className={x.size}>{px(2)}</span></div>
      <div className={x.detailRows}>
        <div><SlidersHorizontal size={iconSize.sm} aria-hidden="true" /><span>Layout</span><strong>2 columns</strong></div>
        <div><Eye size={iconSize.sm} aria-hidden="true" /><span>Visibility</span><strong>Private</strong></div>
        <div><Clock size={iconSize.sm} aria-hidden="true" /><span>Edited</span><strong>12 min ago</strong></div>
      </div>
    </div>
  )
  return (
    <Center width="xl">
      <Window title="Editor workspace" width="xl">
        <div ref={box} className={x.panels}>
          <ResizablePanels key={tiny ? 'tiny' : compact ? 'compact' : 'wide'} label="Editor workspace" onLayoutChange={setShares}>
            <ResizablePanel id="sidebar" label="Files" defaultSize={compact ? 34 : 24} minSize={compact ? 84 : 110} collapsible defaultCollapsed={tiny}>
              {filesPane}
            </ResizablePanel>
            <ResizablePanel id="content" label="Document" defaultSize={compact ? 66 : 46} minSize={compact ? 140 : 160}>
              {documentPane}
            </ResizablePanel>
            {!compact && (
              <ResizablePanel id="details" label="Inspector" defaultSize={30} minSize={110} collapsible>
                {inspectorPane}
              </ResizablePanel>
            )}
          </ResizablePanels>
        </div>
      </Window>
      <Muted>Sample editor. Drag the dividers or use arrow keys.</Muted>
    </Center>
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
