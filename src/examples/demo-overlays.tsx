/** Demos for the vendored overlay and feedback components. */
import { iconSize } from '../design-system/tokens/tokens'
import { useState, type ComponentType, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Archive, Bold, CircleDashed, Italic, Copy, CreditCard, Folder, HardDrive, HelpCircle, Link2, MoreHorizontal, PanelRight, Pencil, Plus, Rocket, Settings, SkipForward, Trash2, Upload, User, UserPlus, X } from 'lucide-react'
import { enter } from '../design-system/motion/presets'
import { Button } from '../components/actions/button/button'
import { Avatar } from '../components/data-display/avatar/avatar'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { Input } from '../components/inputs/input/input'
import { BottomSheet } from '../components/overlays/bottom-sheet/bottom-sheet'
import { ContextMenu } from '../components/overlays/context-menu/context-menu'
import { Dialog, DialogClose, DialogContent, DialogTrigger } from '../components/overlays/dialog/dialog'
import { Drawer, DrawerClose, DrawerContent, DrawerTrigger } from '../components/overlays/drawer/drawer'
import { DropdownMenu } from '../components/overlays/dropdown-menu/dropdown-menu'
import { HoverCard, HoverCardProfile } from '../components/overlays/hover-card/hover-card'
import { Popover, PopoverClose, PopoverContent, PopoverFooter, PopoverHeader, PopoverTrigger } from '../components/overlays/popover/popover'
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
import { Badge } from '../components/data-display/badge/badge'
import { Center, Column, Foot, Lines, Meta, Muted, Row, Surface, Title, Window } from './stage'
import s from './stage.module.css'
import d from './demo-overlays.module.css'

const later = (ms = 900) => new Promise<void>((resolve) => setTimeout(resolve, ms))

const pageTasks = [
  { name: 'Checkout copy', owner: 'Emma Collins', state: 'In review', tone: 'info' as const },
  { name: 'Address autofill', owner: 'Daniel Kim', state: 'Building', tone: 'neutral' as const },
  { name: 'Receipt email', owner: 'Ava Mitchell', state: 'Done', tone: 'success' as const },
  { name: 'Empty cart art', owner: 'Marcus Johnson', state: 'Blocked', tone: 'warning' as const },
]

/** A sample app page that overlays sit on top of. */
function MockPage({ className, action, children }: { className: string; action?: ReactNode; children?: ReactNode }) {
  return (
    <div className={`${d.page} ${className}`}>
      <div className={d.topbar}>
        <span className={d.mark} aria-hidden="true">N</span>
        <strong>Northwind</strong>
        <span className={d.topnav}><span data-current="">Projects</span><span>Team</span><span>Billing</span></span>
        <span className={d.who}><Avatar name="Emma Collins" src={v2Avatar('Emma Collins')} size="sm" /></span>
      </div>
      <div className={d.body}>
        <div className={d.head}>
          <div className={d.heading}><h2>Atlas web app</h2><p>Sample project · updated 2 hours ago</p></div>
          {action}
        </div>
        <dl className={d.stats}>
          <div><dt>Open issues</dt><dd>9</dd></div>
          <div><dt>In review</dt><dd>3</dd></div>
          <div><dt>Due</dt><dd>Oct 14</dd></div>
        </dl>
        <ul className={d.table}>
          {pageTasks.map((task) => (
            <li key={task.name}><span>{task.name}</span><span>{task.owner}</span><Badge tone={task.tone}>{task.state}</Badge></li>
          ))}
        </ul>
      </div>
      {children}
    </div>
  )
}

function BottomSheetDemo() {
  const [open, set] = useState(false)
  return (
    <>
      <MockPage className={d.pageSheet} action={<Button variant="secondary" onClick={() => set(true)}>View summary</Button>} />
      <BottomSheet title="Project summary" description="Drag the handle to resize, or flick down to close." open={open} onOpenChange={set} detents={[0.5, 0.9]}>
        <ul className={s.list}>
          {[['Owner', 'Emma Collins'], ['Open issues', '9'], ['In review', '3'], ['Due', 'Oct 14']].map(([k, v]) => (
            <li key={k} className={s.item}><span>{k}</span><span>{v}</span></li>
          ))}
        </ul>
      </BottomSheet>
    </>
  )
}

function ContextDemo() {
  const [last, setLast] = useState('')
  const item = (id: string, label: string, icon: React.ReactNode, extra: { destructive?: boolean; shortcut?: string; separatorBefore?: boolean; description?: string } = {}) => ({ id, label, icon, ...extra, onSelect: () => setLast(`${label} chosen`) })
  return (
    <Center width="lg">
      <Window title="Project files" width="lg">
        <Meta><Folder size={iconSize.sm} aria-hidden="true" /> Sample files · quarterly launch</Meta>
        <ul className={d.fileList}>
          {['Launch brief', 'Keynote draft'].map((name) => (
            <li key={name} className={d.fileRow}><span>{name}</span><span>Edited last week</span></li>
          ))}
          <li>
            <ContextMenu title="Quarterly launch" items={[item('rename', 'Rename', <Pencil size={iconSize.sm} />, { shortcut: 'R' }), item('copy', 'Copy link', <Link2 size={iconSize.sm} />), item('dup', 'Duplicate', <Copy size={iconSize.sm} />, { shortcut: 'D' }), item('archive', 'Archive', <Archive size={iconSize.sm} />, { description: 'Hide it from the sidebar' }), item('delete', 'Delete', <Trash2 size={iconSize.sm} />, { destructive: true, separatorBefore: true })]}>
              <div className={`${d.fileRow} ${d.fileTarget}`} tabIndex={0}>
                <span>Quarterly launch</span>
                <span className={d.ctxAction}><MoreHorizontal size={iconSize.sm} aria-hidden="true" /> Right-click or press Enter</span>
              </div>
            </ContextMenu>
          </li>
          {['Budget numbers'].map((name) => (
            <li key={name} className={d.fileRow}><span>{name}</span><span>Edited yesterday</span></li>
          ))}
        </ul>
        <Foot>
          <Muted>Right-click the highlighted row, or focus it and press Enter.</Muted>
          <span data-push=""><Badge tone="info">Sample data</Badge></span>
        </Foot>
      </Window>
      <p className={d.hidden} role="status" aria-live="polite">{last}</p>
      <Muted>Sample files. Actions only report back here.</Muted>
    </Center>
  )
}

function DialogDemo() {
  const [name, set] = useState('Atlas web app')
  return (
    <Dialog>
      <MockPage className={d.pageSheet} action={<DialogTrigger asChild><Button aria-label="Rename project, open dialog">Rename project</Button></DialogTrigger>} />
      <DialogContent
          title="Rename project"
          description="Choose a short name your team will recognise."
          icon={<Pencil />}
          footer={<>
            <span data-start="">Sample project</span>
            <DialogClose asChild><Button variant="ghost">Cancel</Button></DialogClose>
            <DialogClose asChild><Button disabled={!name.trim()}>Save name</Button></DialogClose>
          </>}
        >
          <Input label="Project name" value={name} onChange={(e) => set(e.target.value)} maxLength={40} showCount />
        </DialogContent>
    </Dialog>
  )
}

function DrawerDemo() {
  return (
    <Drawer>
      <MockPage
        className={d.pageSheet}
        action={<DrawerTrigger asChild><Button variant="secondary" aria-label="Project details, open drawer"><PanelRight size={iconSize.md} /> Project details</Button></DrawerTrigger>}
      />
      <DrawerContent
        title="Project details"
        description="Sample record. Nothing here is saved."
        icon={<PanelRight />}
        footer={<>
          <span data-start="">Sample data</span>
          <DrawerClose asChild><Button variant="ghost">Close</Button></DrawerClose>
          <DrawerClose asChild><Button>Done</Button></DrawerClose>
        </>}
      >
        <ul className={s.list}>
          {[['Owner', 'Emma Collins'], ['Status', 'In review'], ['Due', 'October 14'], ['Issues', '9 open'], ['Files', '8']].map(([k, v]) => (
            <li key={k} className={s.item}><span>{k}</span><span>{v}</span></li>
          ))}
        </ul>
      </DrawerContent>
    </Drawer>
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
    <Surface width="lg" style={{ maxWidth: 'calc(var(--unit) * 110)' }}>
      <Center>
        <div className={d.centered}><Title detail="Tue, Dec 29 · 10:00 AM PT">Fieldwork 2.0 keynote</Title></div>
        <div style={{ width: '100%' }}><Countdown key={target} target={target} /></div>
        <Button size="sm" onClick={() => setTarget(Date.now() + 10_000)}><SkipForward size={iconSize.sm} /> Skip to last 10s</Button>
      </Center>
    </Surface>
  )
}

function PopoverDemo() {
  return (
    <Center width="lg">
      <Window title="Checkout redesign" width="lg">
        <Meta><Rocket size={iconSize.sm} aria-hidden="true" /> Sample project · shipping Friday</Meta>
        <ul className={d.fileList}>
          <li className={d.fileRow}><span>Payments pass</span><span>Done</span></li>
          <li className={d.fileRow}><span>Copy review</span><span>Done</span></li>
          <li>
            <div className={d.fileRow}>
              <span>Launch approval</span>
              <span className={d.reviewCell}>
                <Badge tone="warning">In review</Badge>
                <Popover>
                  <PopoverTrigger asChild><Button size="sm" variant="ghost" aria-label="Why in review? Open popover"><HelpCircle size={iconSize.sm} /> Why?</Button></PopoverTrigger>
                  <PopoverContent aria-label="Why in review">
                    <PopoverHeader icon={<HelpCircle />} title="Why is this in review?" description="Two reviewers need to approve before it can ship. One has approved so far." />
                    <PopoverFooter>
                      <span data-start="">Sample data</span>
                      <PopoverClose asChild><Button size="sm" variant="secondary">Got it</Button></PopoverClose>
                    </PopoverFooter>
                  </PopoverContent>
                </Popover>
              </span>
            </div>
          </li>
        </ul>
        <Foot>
          <Muted>Open the popover next to the review status.</Muted>
          <span data-push=""><Badge tone="info">Sample data</Badge></span>
        </Foot>
      </Window>
      <Muted>Sample launch. Nothing here is approved for real.</Muted>
    </Center>
  )
}

function AlertDemo() {
  const [state, setState] = useState<'paused' | 'busy' | 'done'>('paused')
  const reconnect = () => {
    setState('busy')
    void later(1200).then(() => setState('done'))
  }
  const done = state === 'done'
  return (
    <Center width="lg">
      <Window title="Offline notes" width="lg">
        <Meta><HardDrive size={iconSize.sm} aria-hidden="true" /> Sample workspace · syncs in the background</Meta>
        <Alert
          tone={done ? 'success' : 'warning'}
          title={done ? 'Back online' : 'Sync paused'}
          action={done
            ? <Button size="sm" variant="secondary" onClick={() => setState('paused')}>Simulate drop</Button>
            : <Button size="sm" loading={state === 'busy'} onClick={reconnect}>Reconnect</Button>}
        >
          {done ? 'All 3 changes are synced in this demo.' : '3 changes saved locally.'}
        </Alert>
        <ul className={d.fileList}>
          <li className={d.fileRow}><span>Opening keynote</span><span>Edited offline</span></li>
          <li className={d.fileRow}><span>Venue shortlist</span><span>Edited offline</span></li>
          <li className={d.fileRow}><span>Catering headcount</span><span>Edited offline</span></li>
        </ul>
        <Foot>
          <Muted>Reconnecting is simulated and takes about a second.</Muted>
          <span data-push=""><Badge tone="info">Sample data</Badge></span>
        </Foot>
      </Window>
      <Muted>Sample sync states. Nothing leaves this preview.</Muted>
    </Center>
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
      <Surface width="lg">
        <Title detail="Sample workspace">Saved views</Title>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div key={views ? 'list' : 'empty'} {...enter}>
            {views
              ? <><ul className={s.list}>{Array.from({ length: views }, (_, i) => <li key={i} className={s.item}><span>View {i + 1}</span><span>Just now</span></li>)}</ul><Row><Button size="sm" variant="secondary" onClick={() => setViews(views + 1)}>Add view</Button><Button size="sm" variant="ghost" onClick={() => setViews(0)}>Clear</Button></Row></>
              : <EmptyState icon={<Folder size={iconSize.lg} />} title="No saved views" description="Save your filters for later." action={<Button size="sm" onClick={() => setViews(1)}><Plus size={iconSize.sm} /> Create view</Button>} secondaryAction={<Button size="sm" variant="ghost" onClick={() => setViews(3)}>Load samples</Button>} />}
          </motion.div>
        </AnimatePresence>
      </Surface>
    </Column>
  )
}

function ChecklistDemo() {
  const [round, setRound] = useState(0)
  return (
    <Column width="lg" style={{ maxWidth: 'calc(var(--unit) * 110)' }}>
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
      <Row><Button size="sm" variant="ghost" onClick={() => setRound(round + 1)}><CircleDashed size={iconSize.sm} /> Reset</Button></Row>
    </Column>
  )
}

function ProgressDemo() {
  const [v, set] = useState(68)
  return (
    <Center width="lg">
      <Window title="Upload to shoot selects" width="lg">
        <Meta><Upload size={iconSize.sm} aria-hidden="true" /> Sample uploads · 4 of 6 files finished</Meta>
        <ul className={d.fileList}>
          <li className={d.fileRow}><span>ceremony-0142.raw</span><span>Uploaded</span></li>
          <li className={d.fileRow}><span>ceremony-0155.raw</span><span>Uploaded</span></li>
        </ul>
        <Progress value={v} label="reception-0031.raw" showValue />
        <Foot>
          <Button size="sm" variant="secondary" onClick={() => set(v >= 100 ? 12 : Math.min(100, v + 16))}>{v >= 100 ? 'Restart upload' : 'Simulate progress'}</Button>
          <span data-push=""><Badge tone="info">Sample data</Badge></span>
        </Foot>
      </Window>
      <Muted>Sample upload. Progress is stepped by hand, never in a loop.</Muted>
    </Center>
  )
}

function SkeletonDemo() {
  const [loading, setLoading] = useState(true)
  const reload = () => {
    setLoading(true)
    void later(1600).then(() => setLoading(false))
  }
  return (
    <Center width="md">
      <Window title="Shared with you" width="md">
        <Meta><Folder size={iconSize.sm} aria-hidden="true" /> Sample share · arrives in a moment</Meta>
        <Skeleton loading={loading} lines={2} avatar>
          <Row><Avatar name="Emma Collins" src={v2Avatar('Emma Collins')} /><Title detail="Emma shared three files for review.">Quarterly launch</Title></Row>
        </Skeleton>
        <Foot>
          <Muted>{loading ? 'Loading the sample share…' : 'Arrived just now. Reloading replays the skeleton.'}</Muted>
          <span data-push=""><Button size="sm" variant="secondary" onClick={() => (loading ? setLoading(false) : reload())}>{loading ? 'Skip wait' : 'Reload'}</Button></span>
        </Foot>
      </Window>
      <Muted>Sample loading state. Nothing is fetched for real.</Muted>
    </Center>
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
    <Surface width="xl" style={{ maxWidth: 'calc(var(--unit) * 163)' }}>
      <Row between><Title>Workspace setup</Title><SegmentedControl label="Orientation" value={orientation} onValueChange={(v) => setOrientation(v as 'vertical')} options={[{ value: 'horizontal', label: 'Horizontal' }, { value: 'vertical', label: 'Vertical' }]} /></Row>
      <Stepper orientation={orientation} details="all" current={current} steps={setupSteps} onStepSelect={setCurrent} progress={Math.min([person, name, invite, ''][current]?.length ?? 0, 8) / 8} />
      <Column width="xl" style={{ maxWidth: 'none', minHeight: 'calc(var(--unit) * 34)' }}>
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
    <Center width="lg">
      <Window title="Release notes" width="lg">
        <Meta><Pencil size={iconSize.sm} aria-hidden="true" /> Sample draft · edited a moment ago</Meta>
        <Title detail="Saved views, faster search and a calmer sidebar.">What changed in 4.0</Title>
        <Lines count={3} />
        <Foot>
          <Muted>Undo closes the message.</Muted>
          <span data-push=""><Button size="sm" onClick={() => set(true)}>Save a draft</Button></span>
        </Foot>
      </Window>
      <Toast title="Draft saved" description="Stored in this demo only." open={open} onOpenChange={set} action={{ label: 'Undo', onClick: () => set(false) }} />
    </Center>
  )
}

const projects = [
  { name: 'Atlas web app', detail: 'Edited 12 minutes ago' },
  { name: 'Borealis mobile', detail: 'Edited yesterday' },
  { name: 'Cinder analytics', detail: 'Edited last week' },
]
function DropdownDemo() {
  const [last, setLast] = useState('')
  const pick = (label: string) => () => setLast(`${label} chosen for Atlas web app`)
  return (
    <Center width="lg">
      <Window title="Projects" width="lg">
        <ul className={d.fileList}>
          {projects.map((project, i) => (
            <li key={project.name} className={d.fileRow}>
              <span className={d.stack}><strong>{project.name}</strong><span>{project.detail}</span></span>
              {i === 0 ? (
                <DropdownMenu label="Project actions" icon={<MoreHorizontal size={iconSize.sm} />} title="Atlas web app" items={[{ label: 'Rename', icon: <Pencil size={iconSize.sm} />, shortcut: 'R', onSelect: pick('Rename') }, { label: 'Duplicate', icon: <Copy size={iconSize.sm} />, shortcut: 'D', onSelect: pick('Duplicate') }, { label: 'Archive', icon: <Archive size={iconSize.sm} />, description: 'Hide it from the sidebar', onSelect: pick('Archive') }, { label: 'Delete', icon: <Trash2 size={iconSize.sm} />, destructive: true, separatorBefore: true, onSelect: pick('Delete') }]} />
              ) : <span>Sample</span>}
            </li>
          ))}
        </ul>
        <Muted>{last || 'Open the actions menu on the first project.'}</Muted>
      </Window>
      <p className={d.hidden} role="status" aria-live="polite">{last}</p>
    </Center>
  )
}

const jasmine = <HoverCardProfile name="Jasmine Brooks" role="Design lead" avatar={v2Avatar('Jasmine Brooks', 192)} bio="Works on the design system and motion." stats={[{ label: 'Projects', value: 12 }, { label: 'Reviews', value: 48 }]} meta="Sample profile. Lisbon, 14:20" />
const daniel = <HoverCardProfile name="Daniel Kim" role="Engineer" avatar={v2Avatar('Daniel Kim', 192)} bio="Builds the chart core and the registry." stats={[{ label: 'Projects', value: 7 }, { label: 'Reviews', value: 31 }]} meta="Sample profile. Seoul, 22:20" />
function HoverCardDemo() {
  return (
    <Center width="lg">
      <Window title="Motion review" width="lg">
        <ul className={d.fileList}>
          <li className={d.comment}>
            <Avatar name="Emma Collins" src={v2Avatar('Emma Collins')} size="sm" />
            <p>The sheet lands well now. <HoverCard content={jasmine}><a className={d.mention} href="#jasmine">@Jasmine Brooks</a></HoverCard> can you check the exit timing?</p>
          </li>
          <li className={d.comment}>
            <Avatar name="Jasmine Brooks" src={v2Avatar('Jasmine Brooks')} size="sm" />
            <p>Exit is faster than entry. <HoverCard content={daniel}><a className={d.mention} href="#daniel">@Daniel Kim</a></HoverCard> has the chart side.</p>
          </li>
        </ul>
        <Muted>Hover or focus a name to see who it is.</Muted>
      </Window>
    </Center>
  )
}

const tools = [
  { label: 'Bold', key: 'B', icon: <Bold size={iconSize.md} /> },
  { label: 'Italic', key: 'I', icon: <Italic size={iconSize.md} /> },
  { label: 'Add link', key: 'K', icon: <Link2 size={iconSize.md} /> },
  { label: 'Project visibility', key: 'V', icon: <HelpCircle size={iconSize.md} /> },
]
function TooltipDemo() {
  const [on, setOn] = useState<string[]>([])
  return (
    <Center width="lg">
      <Window title="Release notes" width="lg">
        <div className={d.toolbar} role="toolbar" aria-label="Formatting">
          {tools.map((tool) => (
            <Tooltip key={tool.label} content={tool.label} shortcut={tool.key}>
              <Button iconOnly size="sm" variant={on.includes(tool.label) ? 'secondary' : 'ghost'} aria-label={tool.label} aria-pressed={on.includes(tool.label)} onClick={() => setOn((all) => (all.includes(tool.label) ? all.filter((x) => x !== tool.label) : [...all, tool.label]))}>{tool.icon}</Button>
            </Tooltip>
          ))}
        </div>
        <Lines count={4} />
        <Muted>Hover or focus a tool to see its name and key.</Muted>
      </Window>
    </Center>
  )
}

function UserMenuDemo() {
  return (
    <Center width="lg">
      <div className={`${d.page} ${d.pageAccount}`}>
        <div className={d.topbar}>
          <span className={d.mark} aria-hidden="true">N</span>
          <strong>Northwind</strong>
          <span className={d.who}><UserMenu showName align="end" user={{ name: 'Emma Collins', email: 'emma@example.com', plan: 'Pro', avatarSrc: v2Avatar('Emma Collins') }} items={[{ label: 'Profile', icon: <User size={iconSize.sm} />, keys: ['⌘', 'P'] }, { label: 'Settings', icon: <Settings size={iconSize.sm} />, keys: ['⌘', ','] }, { label: 'Billing', icon: <CreditCard size={iconSize.sm} /> }]} signOutKeys={['⇧', '⌘', 'Q']} onSignOut={() => later(800)} /></span>
        </div>
        <div className={d.body}>
          <div className={d.heading}><h2>Good afternoon, Emma</h2><p>Sample workspace · 3 reviews are waiting for you</p></div>
          <ul className={d.table}>
            {pageTasks.slice(0, 3).map((task) => (
              <li key={task.name}><span>{task.name}</span><span>{task.owner}</span><Badge tone={task.tone}>{task.state}</Badge></li>
            ))}
          </ul>
        </div>
      </div>
      <Muted>Sample account. Signing out is simulated.</Muted>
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
      <Window title="Release notifications" width="lg">
      <Row>
        <Button size="sm" onClick={() => toasts.toast({ type: 'success', title: 'Published', description: 'Your changes are live in this demo.', action: { label: 'Undo', onClick: (id) => toasts.dismiss(id) } })}><Rocket size={iconSize.sm} /> Publish</Button>
        <Button size="sm" variant="secondary" onClick={upload}><Upload size={iconSize.sm} /> Upload</Button>
        <Button size="sm" variant="secondary" onClick={() => toasts.toast({ type: 'info', title: 'Invite sent', description: 'Ava can join now.' })}><UserPlus size={iconSize.sm} /> Invite</Button>
        <Button size="sm" variant="secondary" onClick={() => toasts.toast({ type: 'warning', title: 'Storage almost full', description: '14.2 of 15 GB used.' })}><HardDrive size={iconSize.sm} /> Storage</Button>
        <Button size="sm" variant="secondary" onClick={() => toasts.toast({ type: 'error', title: 'Payment failed', description: 'Update the card and try again.' })}><CreditCard size={iconSize.sm} /> Payment</Button>
        <Button size="sm" variant="ghost" onClick={() => toasts.dismiss()}><X size={iconSize.sm} /> Dismiss all</Button>
      </Row>
      </Window>
      <Muted>Sample notices. Nothing is sent.</Muted>
    </div>
  )
}

function UsageDemo() {
  const [extra, setExtra] = useState(0)
  const [limit, setLimit] = useState('15')
  return (
    <Surface width="xl" style={{ maxWidth: 'calc(var(--unit) * 140)' }}>
      <UsageMeter label="Storage" unit="GB" limit={Number(limit)} segments={[{ id: 'docs', label: 'Documents', value: 4.2 }, { id: 'photos', label: 'Photos', value: 5.1 + extra }, { id: 'backups', label: 'Backups', value: 3.1 }]} />
      <div className={d.foot}>
        <Row between>
          <Row>
            <Button size="sm" onClick={() => setExtra(extra + 1.4)}><Upload size={iconSize.sm} /> Add files</Button>
            <Button size="sm" variant="secondary" onClick={() => setExtra(0)}><CircleDashed size={iconSize.sm} /> Reset</Button>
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
  'dropdown-menu': DropdownDemo,
  'hover-card': HoverCardDemo,
  popover: PopoverDemo,
  tooltip: TooltipDemo,
  'user-menu': UserMenuDemo,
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
