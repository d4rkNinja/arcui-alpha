/** Demos for the vendored overlay and feedback components. */
import { useState, type ComponentType, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Archive, CircleDashed, Copy, CreditCard, Folder, HardDrive, HelpCircle, Link2, MoreHorizontal, PanelRight, Pencil, Plus, Rocket, Settings, SkipForward, Trash2, Upload, User, UserPlus, X } from 'lucide-react'
import { enter } from '../design-system/motion/presets'
import { Button } from '../components/actions/button/button'
import { Avatar } from '../components/data-display/avatar/avatar'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { Input } from '../components/inputs/input/input'
import { BottomSheet } from '../components/overlays/bottom-sheet/bottom-sheet'
import { ContextMenu } from '../components/overlays/context-menu/context-menu'
import { Dialog, DialogClose, DialogContent, DialogTrigger } from '../components/overlays/dialog/dialog'
import { Drawer, DrawerContent, DrawerTrigger } from '../components/overlays/drawer/drawer'
import { DropdownMenu } from '../components/overlays/dropdown-menu/dropdown-menu'
import { HoverCard, HoverCardProfile } from '../components/overlays/hover-card/hover-card'
import { Popover, PopoverContent, PopoverTrigger } from '../components/overlays/popover/popover'
import { Tooltip } from '../components/overlays/tooltip/tooltip'
import { UserMenu } from '../components/overlays/user-menu/user-menu'
import { Alert } from '../components/feedback/alert/alert'
import { AnnouncementBar } from '../components/feedback/announcement-bar/announcement-bar'
import { CookieConsent } from '../components/feedback/cookie-consent/cookie-consent'
import { Countdown } from '../components/feedback/countdown/countdown'
import { EmptyState } from '../components/feedback/empty-state/empty-state'
import { OnboardingChecklist } from '../components/feedback/onboarding-checklist/onboarding-checklist'
import { Progress } from '../components/feedback/progress/progress'
import { Skeleton } from '../components/feedback/skeleton/skeleton'
import { Stepper } from '../components/feedback/stepper/stepper'
import Toast from '../components/feedback/toast/toast'
import { ToastStack, ToastStackProvider, useToastStack } from '../components/feedback/toast-stack/toast-stack'
import { UsageMeter } from '../components/feedback/usage-meter/usage-meter'
import { v2Avatar } from '../utilities/arc/v2-avatars'
import { Center, Column, Lines, Muted, Row, Surface, Title } from './stage'
import s from './stage.module.css'
import d from './demo-overlays.module.css'

const later = (ms = 900) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** A sample app page that overlays sit on top of. */
function MockPage({ className, action, children }: { className: string; action?: ReactNode; children?: ReactNode }) {
  return (
    <div className={`${d.page} ${className}`}>
      <div className={d.topbar}>
        <span className={`${d.bar} ${d.logo}`} /><span className={`${d.bar} ${d.nav}`} /><span className={`${d.bar} ${d.nav}`} /><span className={`${d.bar} ${d.nav}`} />
        <span className={d.dot} />
      </div>
      <div className={d.body}>
        <div className={d.head}>
          <div className={d.heading} aria-hidden="true"><span className={`${d.bar} ${d.barLg}`} /><span className={`${d.bar} ${d.barSm}`} /></div>
          {action}
        </div>
        <div className={d.tiles3} aria-hidden="true"><span className={d.tileBox} /><span className={d.tileBox} /><span className={d.tileBox} /></div>
        <div className={d.block} aria-hidden="true" />
      </div>
      {children}
    </div>
  )
}

function BottomSheetDemo() {
  const [open, set] = useState(false)
  return (
    <>
      <MockPage className={d.pageSheet} action={<Button variant="secondary" onClick={() => set(true)}>View trip details</Button>} />
      <BottomSheet title="Trip details" description="Drag the handle to resize, or flick down to close." open={open} onOpenChange={set} detents={[0.5, 0.9]}>
        <ul className={s.list}>
          {[['Flight', '3h 35m direct'], ['Stay', 'Alfama loft'], ['Weather', '22° and sunny'], ['Budget', 'From €780']].map(([k, v]) => (
            <li key={k} className={s.item}><span>{k}</span><span>{v}</span></li>
          ))}
        </ul>
      </BottomSheet>
    </>
  )
}

function ContextDemo() {
  const [last, setLast] = useState('')
  const item = (id: string, label: string, icon: React.ReactNode, destructive = false) => ({ id, label, icon, destructive, onSelect: () => setLast(`${label} chosen`) })
  return (
    <Center>
      <ContextMenu items={[item('rename', 'Rename', <Pencil size={14} />), item('copy', 'Copy link', <Link2 size={14} />), item('dup', 'Duplicate', <Copy size={14} />), item('archive', 'Archive', <Archive size={14} />), item('delete', 'Delete', <Trash2 size={14} />, true)]}>
        <div className={d.ctx} tabIndex={0}>
          <span>Quarterly launch</span>
          <span className={d.ctxAction}><MoreHorizontal size={14} aria-hidden="true" /> Open actions</span>
        </div>
      </ContextMenu>
      <p className={d.hidden} role="status" aria-live="polite">{last}</p>
    </Center>
  )
}

function DialogDemo() {
  const [name, set] = useState('Atlas web app')
  return (
    <Center>
      <Dialog>
        <DialogTrigger asChild><Button aria-label="Review changes, open dialog">Review changes</Button></DialogTrigger>
        <DialogContent title="Rename project" description="Choose a short name your team will recognise.">
          <Column>
            <Input label="Project name" value={name} onChange={(e) => set(e.target.value)} />
            <Row>
              <DialogClose asChild><Button variant="secondary">Cancel</Button></DialogClose>
              <DialogClose asChild><Button disabled={!name.trim()}>Save name</Button></DialogClose>
            </Row>
          </Column>
        </DialogContent>
      </Dialog>
    </Center>
  )
}

function DrawerDemo() {
  return (
    <div className={d.drawerStage}>
      <Drawer>
        <DrawerTrigger asChild><Button variant="secondary" aria-label="Open details (open drawer)"><PanelRight size={16} /> Open details</Button></DrawerTrigger>
        <DrawerContent title="Project details">
          <ul className={s.list}>
            {[['Owner', 'Emma Collins'], ['Status', 'In review'], ['Due', 'October 14'], ['Issues', '9 open'], ['Files', '8']].map(([k, v]) => (
              <li key={k} className={s.item}><span>{k}</span><span>{v}</span></li>
            ))}
          </ul>
        </DrawerContent>
      </Drawer>
    </div>
  )
}

function CookieDemo() {
  return (
    <MockPage className={d.pageCookie}>
      <CookieConsent strategy="absolute" />
    </MockPage>
  )
}

function CountdownDemo() {
  const [target, setTarget] = useState(() => Date.now() + 3 * 86_400_000 + 3 * 3_600_000 + 23 * 60_000 + 40_000)
  return (
    <Surface width="lg" style={{ maxWidth: '27.5rem' }}>
      <Center>
        <div className={d.centered}><Title detail="Tue, Dec 29 · 10:00 AM PT">Fieldwork 2.0 keynote</Title></div>
        <div style={{ width: '100%' }}><Countdown key={target} target={target} /></div>
        <Button size="sm" onClick={() => setTarget(Date.now() + 10_000)}><SkipForward size={14} /> Skip to last 10s</Button>
      </Center>
    </Surface>
  )
}

function PopoverDemo() {
  return (
    <Center>
      <Popover>
        <PopoverTrigger asChild><Button variant="secondary" aria-label="Why in review? Open popover"><HelpCircle size={14} /> Why in review?</Button></PopoverTrigger>
        <PopoverContent aria-label="Why in review">
          <Title detail="Two reviewers need to approve before it can ship. One has approved so far.">Why is this in review?</Title>
        </PopoverContent>
      </Popover>
    </Center>
  )
}

function AlertDemo() {
  const [state, setState] = useState<'paused' | 'busy' | 'done'>('paused')
  const reconnect = () => {
    setState('busy')
    void later(1200).then(() => setState('done'))
  }
  return (
    <Column width="lg" style={{ maxWidth: '32.5rem' }}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div key={state === 'done' ? 'done' : 'paused'} {...enter}>
          {state === 'done'
            ? <Alert tone="success" title="Back online">All 3 changes are synced in this demo.</Alert>
            : <Alert tone="warning" title="Sync paused">3 changes saved locally.</Alert>}
        </motion.div>
      </AnimatePresence>
      <Row>
        {state === 'done'
          ? <Button size="sm" variant="secondary" onClick={() => setState('paused')}>Simulate drop</Button>
          : <Button size="sm" loading={state === 'busy'} onClick={reconnect}>Reconnect</Button>}
      </Row>
    </Column>
  )
}

function AnnouncementDemo() {
  const [open, set] = useState(true)
  return (
    <>
      <div className={d.strip}>
        <AnnouncementBar tone="inverted" open={open} onOpenChange={set} interval={4000} autoPlay messages={[{ id: '1', message: 'Fieldwork 4.0 is here', action: { label: 'What’s new' } }, { id: '2', message: 'New chart types added', action: { label: 'See charts' } }, { id: '3', message: 'Teams can now share views', action: { label: 'Read more' } }]} />
        <div className={d.fade}><Lines count={2} /></div>
      </div>
      {!open && <Center><Button size="sm" variant="secondary" onClick={() => set(true)}>Show announcement</Button></Center>}
    </>
  )
}

function EmptyDemo() {
  const [views, setViews] = useState(0)
  return (
    <Column width="lg">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div key={views ? 'list' : 'empty'} {...enter}>
          {views
            ? <Surface width="lg"><Title detail="Filters are stored for later">Saved views</Title><ul className={s.list}>{Array.from({ length: views }, (_, i) => <li key={i} className={s.item}><span>View {i + 1}</span><span>Just now</span></li>)}</ul><Row><Button size="sm" variant="secondary" onClick={() => setViews(views + 1)}>Add view</Button><Button size="sm" variant="ghost" onClick={() => setViews(0)}>Clear</Button></Row></Surface>
            : <EmptyState icon={<Folder size={20} />} title="No saved views" description="Save your filters for later." action={<Button size="sm" onClick={() => setViews(1)}><Plus size={14} /> Create view</Button>} />}
        </motion.div>
      </AnimatePresence>
    </Column>
  )
}

function ChecklistDemo() {
  const [round, setRound] = useState(0)
  return (
    <Column width="lg" style={{ maxWidth: '27.5rem' }}>
      <OnboardingChecklist
        key={round}
        title="Set up Northwind"
        defaultCompleted={['workspace']}
        steps={[
          { id: 'workspace', title: 'Create the workspace' },
          { id: 'invite', title: 'Invite your team', description: 'Priya and Jonas are waiting.', actionLabel: 'Send invites', onAction: () => later(1100) },
          { id: 'repo', title: 'Connect GitHub', description: 'Simulated, nothing is connected.', actionLabel: 'Connect', onAction: () => later(1100) },
          { id: 'mfa', title: 'Enable two-factor sign-in', description: 'Protects the whole workspace.', actionLabel: 'Enable', onAction: () => later(1100) },
        ]}
      />
      <Row><Button size="sm" variant="ghost" onClick={() => setRound(round + 1)}><CircleDashed size={14} /> Reset</Button></Row>
    </Column>
  )
}

function ProgressDemo() {
  const [v, set] = useState(68)
  return (
    <Column style={{ maxWidth: '24rem' }}>
      <Progress value={v} label="Preparing your workspace" showValue />
      <Row><Button size="lg" variant="secondary" onClick={() => set(v >= 100 ? 0 : Math.min(100, v + 16))}>{v >= 100 ? 'Start over' : 'Advance'}</Button></Row>
    </Column>
  )
}

function SkeletonDemo() {
  const [loading, setLoading] = useState(false)
  const reload = () => {
    setLoading(true)
    void later(1600).then(() => setLoading(false))
  }
  return (
    <Surface width="md" style={{ maxWidth: '23.5rem' }}>
      <Skeleton loading={loading} lines={2} avatar>
        <Row><Avatar name="Emma Collins" src={v2Avatar('Emma Collins')} /><Title detail="Emma shared three files for review.">Quarterly launch</Title></Row>
      </Skeleton>
      <div className={d.foot}><Row between><Muted>{loading ? 'Loading' : 'Updated just now'}</Muted><Button size="sm" variant="secondary" onClick={reload}>Reload</Button></Row></div>
    </Surface>
  )
}

const setupSteps = [
  { id: 'profile', label: 'Profile', description: 'Your name and photo' },
  { id: 'workspace', label: 'Workspace', description: 'Name and web address' },
  { id: 'team', label: 'Team', description: 'Invite collaborators' },
  { id: 'review', label: 'Review', description: 'Confirm and finish' },
]
const slugOf = (name: string) => name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'your-workspace'
function StepperDemo() {
  const [current, setCurrent] = useState(1)
  const [orientation, setOrientation] = useState<'horizontal' | 'vertical'>('horizontal')
  const [name, setName] = useState('')
  const [person, setPerson] = useState('')
  const [invite, setInvite] = useState('')
  const last = current >= setupSteps.length
  return (
    <Surface width="xl" style={{ maxWidth: '40.75rem' }}>
      <Row between><Title>Workspace setup</Title><SegmentedControl label="Orientation" value={orientation} onValueChange={(v) => setOrientation(v as 'vertical')} options={[{ value: 'horizontal', label: 'Horizontal' }, { value: 'vertical', label: 'Vertical' }]} /></Row>
      <Stepper orientation={orientation} details="all" current={current} steps={setupSteps} onStepSelect={setCurrent} />
      <Column width="xl" style={{ maxWidth: 'none', minHeight: '8.5rem' }}>
        {current === 0 && <Input label="Full name" placeholder="Emma Collins" value={person} onChange={(e) => setPerson(e.target.value)} />}
        {current === 1 && <><Input label="Workspace name" placeholder="Northwind Studio" value={name} onChange={(e) => setName(e.target.value)} /><p className={d.hint}>meridian.example/<strong>{slugOf(name)}</strong></p></>}
        {current === 2 && <Input label="Invite by email" type="email" placeholder="priya@example.com" value={invite} onChange={(e) => setInvite(e.target.value)} />}
        {current === 3 && <Muted>Review the details and finish setup. Nothing is saved in this demo.</Muted>}
        {last && <Muted>Setup complete. Nothing is saved in this demo.</Muted>}
      </Column>
      <div className={d.foot}>
        <Row between>
          <Button variant="secondary" disabled={current === 0} onClick={() => setCurrent(current - 1)}>Back</Button>
          <Button onClick={() => setCurrent(last ? 0 : current + 1)}>{last ? 'Start over' : 'Continue'}</Button>
        </Row>
      </div>
    </Surface>
  )
}

function ToastDemo() {
  const [open, set] = useState(false)
  return (
    <Center>
      <Button size="sm" onClick={() => set(true)}>Save a draft</Button>
      <Toast title="Draft saved" description="Stored in this demo only." open={open} onOpenChange={set} />
    </Center>
  )
}

function Publisher() {
  const toasts = useToastStack()
  const upload = () => {
    const id = toasts.toast({ type: 'loading', title: 'Uploading release notes' })
    void later(1600).then(() => toasts.update(id, { type: 'success', title: 'Upload complete', description: 'release-notes.pdf' }))
  }
  return (
    <div className={d.pub}>
      <Title>Release notifications</Title>
      <Row>
        <Button size="sm" onClick={() => toasts.toast({ type: 'success', title: 'Published', description: 'Your changes are live in this demo.', action: { label: 'Undo', onClick: (id) => toasts.dismiss(id) } })}><Rocket size={14} /> Publish</Button>
        <Button size="sm" variant="secondary" onClick={upload}><Upload size={14} /> Upload</Button>
        <Button size="sm" variant="secondary" onClick={() => toasts.toast({ type: 'info', title: 'Invite sent', description: 'Ava can join now.' })}><UserPlus size={14} /> Invite</Button>
        <Button size="sm" variant="secondary" onClick={() => toasts.toast({ type: 'warning', title: 'Storage almost full', description: '14.2 of 15 GB used.' })}><HardDrive size={14} /> Storage</Button>
        <Button size="sm" variant="secondary" onClick={() => toasts.toast({ type: 'error', title: 'Payment failed', description: 'Update the card and try again.' })}><CreditCard size={14} /> Payment</Button>
        <Button size="sm" variant="ghost" onClick={() => toasts.dismiss()}><X size={14} /> Dismiss all</Button>
      </Row>
    </div>
  )
}

function UsageDemo() {
  const [extra, setExtra] = useState(0)
  const [limit, setLimit] = useState('15')
  return (
    <Surface width="xl" style={{ maxWidth: '35rem' }}>
      <UsageMeter label="Storage" unit="GB" limit={Number(limit)} segments={[{ id: 'docs', label: 'Documents', value: 4.2 }, { id: 'photos', label: 'Photos', value: 5.1 + extra }, { id: 'backups', label: 'Backups', value: 3.1 }]} />
      <div className={d.foot}>
        <Row between>
          <Row>
            <Button size="sm" onClick={() => setExtra(extra + 1.4)}><Upload size={14} /> Add files</Button>
            <Button size="sm" variant="secondary" onClick={() => setExtra(0)}><CircleDashed size={14} /> Reset</Button>
          </Row>
          <SegmentedControl label="Plan size" value={limit} onValueChange={setLimit} options={[{ value: '15', label: '15 GB' }, { value: '50', label: '50 GB' }]} />
        </Row>
      </div>
    </Surface>
  )
}

export const overlayDemos: Record<string, ComponentType> = {
  'bottom-sheet': BottomSheetDemo,
  'context-menu': ContextDemo,
  dialog: DialogDemo,
  drawer: DrawerDemo,
  'dropdown-menu': () => <Center><DropdownMenu label="Project actions" icon={<MoreHorizontal size={14} />} items={[{ label: 'Rename', icon: <Pencil size={14} /> }, { label: 'Duplicate', icon: <Copy size={14} /> }, { label: 'Archive', icon: <Archive size={14} /> }, { label: 'Delete', icon: <Trash2 size={14} />, destructive: true, separatorBefore: true }]} /></Center>,
  'hover-card': () => (
    <Center>
      <HoverCard content={<HoverCardProfile name="Jasmine Brooks" role="Design lead" avatar={v2Avatar('Jasmine Brooks', 192)} bio="Works on the design system and motion." stats={[{ label: 'Projects', value: 12 }, { label: 'Reviews', value: 48 }]} />}>
        <a className={d.plain} href="#jasmine"><Avatar name="Jasmine Brooks" src={v2Avatar('Jasmine Brooks')} size="sm" />Jasmine Brooks</a>
      </HoverCard>
    </Center>
  ),
  popover: PopoverDemo,
  tooltip: () => (
    <Center>
      <Tooltip content="Project visibility"><Button iconOnly size="sm" variant="secondary" aria-label="Project visibility"><HelpCircle size={16} /></Button></Tooltip>
      <Muted>Project visibility</Muted>
    </Center>
  ),
  'user-menu': () => <Center className={d.account}><UserMenu showName align="center" defaultOpen user={{ name: 'Emma Collins', email: 'emma@example.com', plan: 'Pro', avatarSrc: v2Avatar('Emma Collins') }} items={[{ label: 'Profile', icon: <User size={14} />, keys: ['⌘', 'P'] }, { label: 'Settings', icon: <Settings size={14} />, keys: ['⌘', ','] }, { label: 'Billing', icon: <CreditCard size={14} /> }]} signOutKeys={['⇧', '⌘', 'Q']} onSignOut={() => later(800)} /></Center>,
  alert: AlertDemo,
  'announcement-bar': AnnouncementDemo,
  'cookie-consent': CookieDemo,
  countdown: CountdownDemo,
  'empty-state': EmptyDemo,
  'onboarding-checklist': ChecklistDemo,
  progress: ProgressDemo,
  skeleton: SkeletonDemo,
  stepper: StepperDemo,
  toast: ToastDemo,
  'toast-stack': () => <ToastStackProvider><Publisher /><ToastStack /></ToastStackProvider>,
  'usage-meter': UsageDemo,
}
