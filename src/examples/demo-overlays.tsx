/** Demos for the vendored overlay and feedback components. Every name, figure and outcome here is sample data. */
import { iconSize } from '../design-system/tokens/tokens'
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Archive, Bold, Check, Copy, CreditCard, FileText, HelpCircle, Italic, KeyRound, Link2, MessageSquare, MoreHorizontal, PanelRight, Pin, PinOff, Plus, Receipt, RotateCcw, Settings, Share2, SkipForward, Sheet, Trash2, Upload, User, Users } from 'lucide-react'
import { collapse, enter } from '../design-system/motion/presets'
import { GlideHighlight } from '../design-system/motion/indicator'
import { Button, type ButtonStatus } from '../components/actions/button/button'
import { Avatar } from '../components/data-display/avatar/avatar'
import { Badge } from '../components/data-display/badge/badge'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { Input } from '../components/inputs/input/input'
import { BottomSheet, BottomSheetClose } from '../components/overlays/bottom-sheet/bottom-sheet'
import { ContextMenu } from '../components/overlays/context-menu/context-menu'
import { Dialog, DialogClose, DialogContent, DialogTrigger } from '../components/overlays/dialog/dialog'
import { Drawer, DrawerClose, DrawerContent, DrawerTrigger } from '../components/overlays/drawer/drawer'
import { DropdownMenu } from '../components/overlays/dropdown-menu/dropdown-menu'
import { HoverCard, HoverCardProfile } from '../components/overlays/hover-card/hover-card'
import { Popover, PopoverClose, PopoverContent, PopoverFooter, PopoverHeader, PopoverTrigger } from '../components/overlays/popover/popover'
import { Tooltip } from '../components/overlays/tooltip/tooltip'
import { UserMenu } from '../components/overlays/user-menu/user-menu'
import { Alert, type AlertTone } from '../components/feedback/alert/alert'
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
import { Muted } from './stage'
import d from './demo-overlays.module.css'

const later = (ms = 900) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** A simulated request: idle, then a spinner, then the drawn tick. */
function useSend(ms = 1100) {
  const [status, setStatus] = useState<ButtonStatus>('idle')
  const send = () => {
    if (status !== 'idle') return
    setStatus('loading')
    void later(ms).then(() => setStatus('success'))
  }
  return { status, send, reset: () => setStatus('idle') }
}

/** The bare stage: the component, one optional row of state controls under it and one short note. */
function Scene({ children, wide, note, options, value, onChange, label = 'Variant' }: {
  children: ReactNode; wide?: 'md' | 'lg'; note?: ReactNode
  options?: string[]; value?: string; onChange?: (value: string) => void; label?: string
}) {
  return (
    <div className={`${d.scene} ${wide ? d[wide] : ''}`}>
      {children}
      {options && <SegmentedControl label={label} value={value!} onValueChange={onChange!} options={options.map((o) => ({ value: o, label: o }))} />}
      {note && <Muted>{note}</Muted>}
    </div>
  )
}

/** A card heading with one quiet line under it. */
const Heading = ({ title, children, end }: { title: string; children?: ReactNode; end?: ReactNode }) => (
  <div className={d.heading}>
    <div>
      <p className={d.title}>{title}</p>
      {children && <p className={d.detail}>{children}</p>}
    </div>
    {end}
  </div>
)

const Facts = ({ rows }: { rows: [string, ReactNode][] }) => (
  <dl className={d.facts}>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
)

const buildLog: [string, string][] = [['Install dependencies', '21s'], ['Type check', '14s'], ['Run 318 tests', '46s'], ['Build 214 pages', '19s'], ['Upload assets', '8s']]

function BottomSheetDemo() {
  const promote = useSend()
  const [copied, setCopied] = useState(false)
  return (
    <Scene note="Sample deploy. Drag the handle up for the build log.">
      <BottomSheet
        trigger={<Button size="lg" variant="secondary" onClick={() => { promote.reset(); setCopied(false) }}>View deploy 482</Button>}
        title="Deploy 482"
        description="main at a3f9c2e, 4 minutes ago by Maya Okafor"
        detents={[0.56, 0.92]}
      >
        <dl className={d.figures}>
          <div><dt>Build time</dt><dd>1m 48s</dd></div>
          <div><dt>Pages</dt><dd>214</dd></div>
          <div><dt>Bundle</dt><dd>186 kB</dd></div>
        </dl>
        <div className={d.actions}>
          <Button status={promote.status} successLabel="Promoted" onClick={promote.send}>Promote to production</Button>
          <Button variant="ghost" onClick={() => setCopied(true)}>{copied ? <Check size={iconSize.sm} aria-hidden="true" /> : <Copy size={iconSize.sm} aria-hidden="true" />}{copied ? 'Link copied' : 'Copy preview link'}</Button>
        </div>
        <p className={d.subhead}>Build log</p>
        <ul className={d.lines}>{buildLog.map(([step, time]) => <li key={step}><Check size={iconSize.sm} aria-hidden="true" /><span>{step}</span><span className={d.quiet}>{time}</span></li>)}</ul>
        <div className={d.sheetAction}><BottomSheetClose asChild><Button variant="secondary">Done</Button></BottomSheetClose></div>
      </BottomSheet>
    </Scene>
  )
}

type FileRow = { id: string; name: string; meta: string; pinned?: boolean; kind: 'doc' | 'sheet' }
const startFiles: FileRow[] = [
  { id: 'plan', name: 'Launch plan', meta: 'Edited 2 hours ago by Maya', kind: 'doc' },
  { id: 'budget', name: 'Q3 budget', meta: 'Edited yesterday by Theo', kind: 'sheet' },
  { id: 'notes', name: 'Interview notes', meta: 'Edited 12 May by Sana', kind: 'doc' },
]

function ContextDemo() {
  const [files, setFiles] = useState(startFiles)
  const [said, setSaid] = useState('')
  const copies = useRef(0)
  const list = useRef<HTMLUListElement>(null)
  const change = (id: string, patch: Partial<FileRow>) => setFiles((all) => all.map((f) => (f.id === id ? { ...f, ...patch } : f)))
  const items = (file: FileRow) => [
    { id: 'pin', label: file.pinned ? 'Unpin' : 'Pin to top', icon: file.pinned ? <PinOff size={iconSize.sm} /> : <Pin size={iconSize.sm} />, shortcut: 'P', onSelect: () => { change(file.id, { pinned: !file.pinned }); setSaid(`${file.name} ${file.pinned ? 'unpinned' : 'pinned'}`) } },
    { id: 'link', label: 'Copy link', icon: <Link2 size={iconSize.sm} />, onSelect: () => { change(file.id, { meta: 'Link copied' }); setSaid(`Link to ${file.name} copied`) } },
    { id: 'dup', label: 'Duplicate', icon: <Copy size={iconSize.sm} />, shortcut: 'D', onSelect: () => { copies.current += 1; setFiles((all) => all.flatMap((f) => (f.id === file.id ? [f, { ...f, id: `${f.id}-${copies.current}`, name: `${f.name} copy`, meta: 'Just now', pinned: false }] : [f]))); setSaid(`${file.name} duplicated`) } },
    {
      id: 'delete', label: 'Delete', icon: <Trash2 size={iconSize.sm} />, destructive: true, separatorBefore: true,
      onSelect: () => {
        const at = ordered.findIndex((f) => f.id === file.id)
        const neighbour = ordered[at + 1] ?? ordered[at - 1]
        setFiles((all) => all.filter((f) => f.id !== file.id))
        setSaid(`${file.name} deleted`)
        // The row that held focus is leaving, so hand it to its neighbour once the menu has given focus back.
        if (neighbour) setTimeout(() => list.current?.querySelector<HTMLElement>(`[role="group"][aria-label="${neighbour.name}"]`)?.focus(), 0)
      },
    },
  ]
  const ordered = [...files].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned))
  return (
    <Scene wide="md" note="Sample files. Right-click or press Enter on one.">
      <div className={d.card}>
        <Heading title="Project files" end={(files.length !== startFiles.length || files.some((f, i) => f !== startFiles[i])) && <Button size="sm" variant="ghost" onClick={() => { setFiles(startFiles); setSaid('') }}>Reset</Button>}>{`${files.length} ${files.length === 1 ? 'file' : 'files'}`}</Heading>
        <ul className={d.files} ref={list}>
          <GlideHighlight hover="li" className={d.highlight} />
          <AnimatePresence initial={false}>
            {ordered.map((file) => (
              <motion.li key={file.id} layout="position" {...collapse}>
                <ContextMenu title={file.name} label={file.name} items={items(file)}>
                  <div className={d.file}>
                    {file.kind === 'sheet' ? <Sheet size={iconSize.md} aria-hidden="true" /> : <FileText size={iconSize.md} aria-hidden="true" />}
                    <span className={d.fileText}><span>{file.name}</span><span className={d.quiet}>{file.meta}</span></span>
                    {file.pinned && <Pin size={iconSize.sm} aria-label="Pinned" />}
                    <MoreHorizontal size={iconSize.md} aria-hidden="true" />
                  </div>
                </ContextMenu>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        <span className={d.srOnly} role="status">{said}</span>
      </div>
    </Scene>
  )
}

const changes: [string, string][] = [['Invoices export to CSV', 'Maya Okafor'], ['Search matches client names', 'Theo Lindqvist'], ['Invites no longer send twice', 'Sana Rahman']]

function DialogDemo() {
  const ship = useSend(1300)
  const shipped = ship.status === 'success'
  return (
    <Scene note="Sample release. Nothing is deployed.">
      <Dialog onOpenChange={(open) => open && ship.reset()}>
        <DialogTrigger asChild><Button size="lg" aria-label="Review release, open dialog">Review release</Button></DialogTrigger>
        <DialogContent
          title={shipped ? 'Version 2.8 is live' : 'Ship version 2.8?'}
          description={shipped ? 'Everyone on the workspace has the new version.' : 'Customers see these changes as soon as you ship.'}
          icon={shipped ? <Check /> : undefined}
          tone={shipped ? 'success' : 'accent'}
          footer={shipped
            ? <DialogClose asChild><Button autoFocus>Done</Button></DialogClose>
            : <>
              <DialogClose asChild><Button variant="ghost">Not yet</Button></DialogClose>
              <Button status={ship.status} successLabel="Shipped" onClick={ship.send}>Ship release</Button>
            </>}
        >
          {shipped ? null : <ul className={d.changes}>{changes.map(([what, who]) => <li key={what}><Avatar name={who} src={v2Avatar(who)} size="sm" aria-hidden="true" /><span><span>{what}</span><span className={d.quiet}>{who}</span></span></li>)}</ul>}
        </DialogContent>
      </Dialog>
    </Scene>
  )
}

function DrawerDemo() {
  const [side, setSide] = useState('Right')
  const remind = useSend()
  return (
    <Scene options={['Right', 'Left', 'Bottom']} value={side} onChange={setSide} label="Side" note="Sample invoice. Nothing is sent.">
      <Drawer onOpenChange={(open) => open && remind.reset()}>
        <DrawerTrigger asChild><Button size="lg" variant="secondary" aria-label="View invoice 2048, open drawer"><PanelRight size={iconSize.md} aria-hidden="true" /> View invoice 2048</Button></DrawerTrigger>
        <DrawerContent
          side={side.toLowerCase() as 'right' | 'left' | 'bottom'}
          title="Invoice 2048"
          description="Halden Studio, issued 2 May"
          icon={<Receipt />}
          footer={<>
            <DrawerClose asChild><Button variant="ghost">Close</Button></DrawerClose>
            <Button status={remind.status} successLabel="Reminder sent" onClick={remind.send}>Send reminder</Button>
          </>}
        >
          <div className={d.amount}>
            <span>$4,280.00</span>
            <Badge tone="warning" dot>Due in 6 days</Badge>
          </div>
          <ul className={d.lines}>
            <li><span>Design sprint, 3 days</span><span className={d.end}>$2,700.00</span></li>
            <li><span>Front-end build, 12 hours</span><span className={d.end}>$1,380.00</span></li>
            <li><span>Hosting, May</span><span className={d.end}>$200.00</span></li>
          </ul>
          <Facts rows={[['Billed to', 'accounts@halden.example'], ['Due', '16 May'], ['Terms', '14 days']]} />
        </DrawerContent>
      </Drawer>
    </Scene>
  )
}

const cookiePolicy = { label: 'Cookie policy', href: '#cookies' }

function CookieDemo() {
  const [round, setRound] = useState(0)
  return (
    <div className={`${d.scene} ${d.lg}`}>
      <div className={d.viewport}>
        <div className={d.page}>
          <p className={d.title}>Meridian help centre</p>
          <p>Guides for billing, roles and exports.</p>
          <ul className={d.lines}>{['Invite your team', 'Change the billing date', 'Export a report', 'Set up single sign-on'].map((t) => <li key={t}><FileText size={iconSize.sm} aria-hidden="true" /><span>{t}</span></li>)}</ul>
        </div>
        <CookieConsent key={round} strategy="absolute" policy={cookiePolicy} labels={{ message: 'We use cookies to keep you signed in. Optional ones show us which guides help.' }} />
      </div>
      <Button size="sm" variant="ghost" onClick={() => setRound(round + 1)}><RotateCcw size={iconSize.sm} aria-hidden="true" /> Ask again</Button>
    </div>
  )
}

const threeDays = () => Date.now() + 3 * 86_400_000 + 4 * 3_600_000 + 12 * 60_000 + 30_000

function CountdownDemo() {
  const [variant, setVariant] = useState('Large')
  const [run, setRun] = useState(() => ({ target: threeDays(), short: false }))
  // Remembers which target finished, so the banner drops its lead-in and never reads "opens in Live now".
  const [finished, setFinished] = useState<number | null>(null)
  const clock = <Countdown key={`${run.target}-${variant}`} target={run.target} variant={variant === 'Large' ? 'large' : 'compact'} label="Version 3 opens in" completeLabel="Live now" onComplete={() => setFinished(run.target)} />
  return (
    <Scene wide="md" options={['Large', 'Compact']} value={variant} onChange={setVariant}>
      <div className={d.card}>
        {variant === 'Large'
          ? <><div className={d.centered}><p className={d.title}>Version 3 launch</p><p className={d.detail}>Sample event, online</p></div><div className={d.fill}>{clock}</div></>
          : <div className={d.banner}>{finished !== run.target && <span>Version 3 opens in</span>}{clock}</div>}
        <Button variant="secondary" onClick={() => setRun(run.short ? { target: threeDays(), short: false } : { target: Date.now() + 10_000, short: true })}>
          {run.short ? <RotateCcw size={iconSize.sm} aria-hidden="true" /> : <SkipForward size={iconSize.sm} aria-hidden="true" />}
          {run.short ? 'Reset timer' : 'Skip to last 10 seconds'}
        </Button>
      </div>
    </Scene>
  )
}

const reviewers = [
  { name: 'Maya Okafor', state: 'Approved' },
  { name: 'Sana Rahman', state: 'Approved' },
  { name: 'Theo Lindqvist', state: 'Waiting' },
]

function PopoverDemo() {
  const remind = useSend()
  return (
    <Scene note="Sample review. No message is sent.">
      <Popover onOpenChange={(open) => open && remind.reset()}>
        <PopoverTrigger asChild><Button size="lg" variant="secondary" aria-label="2 of 3 approvals, open popover"><Users size={iconSize.md} aria-hidden="true" /> 2 of 3 approvals</Button></PopoverTrigger>
        <PopoverContent aria-label="Approvals" className={d.approvals}>
          <PopoverHeader title="Waiting on Theo" description="A release ships after three approvals." />
          <ul className={d.people}>{reviewers.map((r) => <li key={r.name}><Avatar name={r.name} src={v2Avatar(r.name)} size="sm" aria-hidden="true" /><span>{r.name}</span><Badge tone={r.state === 'Approved' ? 'success' : 'neutral'} dot>{r.state}</Badge></li>)}</ul>
          <PopoverFooter>
            <PopoverClose asChild><Button size="sm" variant="ghost">Close</Button></PopoverClose>
            <Button size="sm" status={remind.status} successLabel="Reminder sent" onClick={remind.send}>Remind Theo</Button>
          </PopoverFooter>
        </PopoverContent>
      </Popover>
    </Scene>
  )
}

type Notice = { tone: AlertTone; title: string; body: string; action: string; after?: [string, string, string] }
const alerts: Record<string, Notice> = {
  Info: { tone: 'info', title: 'Maintenance on Sunday', body: 'Exports pause from 02:00 to 02:30 UTC.', action: 'Remind me', after: ['Reminder set', 'We will email you on Saturday evening.', 'View schedule'] },
  Success: { tone: 'success', title: 'Domain verified', body: 'Mail now sends from billing.halden.example.', action: 'View records' },
  Warning: { tone: 'warning', title: 'API key expires in 3 days', body: 'Requests signed with it will fail after Friday.', action: 'Rotate key', after: ['Key rotated', 'The old key stops working tonight.', 'Copy new key'] },
  Danger: { tone: 'danger', title: 'Payment failed', body: 'The card ending 4021 was declined.', action: 'Retry payment', after: ['Payment received', 'Your plan is active until 14 June.', 'View receipt'] },
}

function AlertDemo() {
  const [kind, setKind] = useState('Warning')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [open, setOpen] = useState(true)
  const alert = alerts[kind]!
  const fixed = done && alert.after
  const pick = (next: string) => { setKind(next); setOpen(true); setDone(false); setBusy(false) }
  const act = () => {
    if (!alert.after || done) return
    setBusy(true)
    void later(1200).then(() => { setBusy(false); setDone(true) })
  }
  return (
    <Scene wide="md" options={Object.keys(alerts)} value={kind} onChange={pick} label="Tone" note="Sample messages. Nothing is sent.">
      <div className={d.slot}>
        <Alert
          tone={fixed ? 'success' : alert.tone}
          title={fixed ? alert.after![0] : alert.title}
          open={open}
          onDismiss={() => setOpen(false)}
          action={<Button size="sm" variant="secondary" loading={busy} onClick={act}>{fixed ? alert.after![2] : alert.action}</Button>}
        >
          {fixed ? alert.after![1] : alert.body}
        </Alert>
        {!open && <Button size="sm" variant="ghost" autoFocus onClick={() => pick(kind)}>Show the alert again</Button>}
      </div>
    </Scene>
  )
}

function AnnouncementDemo() {
  const [open, set] = useState(true)
  const [variant, setVariant] = useState('Inverted')
  // Only the second message shows it, so the first render never prints the clock.
  const [maintenance] = useState(() => Date.now() + 2 * 86_400_000 + 5 * 3_600_000)
  return (
    <Scene wide="lg" options={['Inverted', 'Neutral', 'With controls']} value={variant} onChange={(v) => { setVariant(v); set(true) }} note="Sample announcements.">
      <div className={d.frame}>
        <AnnouncementBar
          tone={variant === 'Neutral' ? 'neutral' : 'inverted'}
          controls={variant === 'With controls'}
          open={open}
          onOpenChange={set}
          interval={5000}
          messages={[
            { id: 'exports', message: 'Scheduled exports are here', action: { label: 'Set one up' } },
            { id: 'maintenance', message: 'Maintenance this weekend', action: { label: 'Details' }, countdown: { to: maintenance, label: 'starts in' } },
            { id: 'roles', message: 'Custom roles are on every plan', action: { label: 'Create a role' } },
          ]}
        />
        <div className={d.pageRow}>
          <div><p className={d.title}>Reports</p><p className={d.detail}>12 saved, updated today</p></div>
          {!open && <Button size="sm" variant="secondary" autoFocus onClick={() => set(true)}>Show announcement</Button>}
        </div>
      </div>
    </Scene>
  )
}

const newKey = 'mk_test_7Qd2 m4Xa 91fR'

function EmptyDemo() {
  const [stage, setStage] = useState<'empty' | 'creating' | 'done'>('empty')
  const [size, setSize] = useState('Default')
  const [copied, setCopied] = useState(false)
  const create = () => {
    setStage('creating')
    setCopied(false)
    void later(1100).then(() => setStage('done'))
  }
  const done = stage === 'done'
  return (
    <Scene wide="md" options={['Default', 'Compact']} value={size} onChange={setSize} label="Size" note="Sample key. It opens nothing.">
      <div className={d.card}>
        <EmptyState
          size={size === 'Compact' ? 'compact' : 'default'}
          tone={done ? 'success' : 'neutral'}
          icon={done ? <Check size={iconSize.lg} /> : <KeyRound size={iconSize.lg} />}
          title={done ? 'Key created' : 'No API keys yet'}
          description={done ? 'Copy it now. It is shown only once.' : 'Create a key to call the API from your server.'}
          action={done
            ? <Button onClick={() => setCopied(true)}>{copied ? <Check size={iconSize.sm} aria-hidden="true" /> : <Copy size={iconSize.sm} aria-hidden="true" />}{copied ? 'Copied' : 'Copy key'}</Button>
            : <Button status={stage === 'creating' ? 'loading' : 'idle'} onClick={create}><Plus size={iconSize.sm} aria-hidden="true" /> Create key</Button>}
          secondaryAction={done ? <Button variant="ghost" onClick={() => setStage('empty')}>Revoke</Button> : undefined}
        />
        <AnimatePresence initial={false}>
          {done && <motion.code key="key" className={d.key} {...enter}>{newKey}</motion.code>}
        </AnimatePresence>
      </div>
    </Scene>
  )
}

function ChecklistDemo() {
  const [round, setRound] = useState(0)
  const attempts = useRef(0)
  const addCard = async () => {
    await later(1100)
    attempts.current += 1
    if (attempts.current === 1) throw new Error('The card was declined. Try again.')
  }
  return (
    <Scene wide="md" note="Sample setup. The first card attempt is declined on purpose.">
      <div className={d.fill}>
        <OnboardingChecklist
          key={round}
          title="Set up your workspace"
          doneTitle="Workspace ready"
          defaultCompleted={['workspace']}
          steps={[
            { id: 'workspace', title: 'Name the workspace' },
            { id: 'invite', title: 'Invite teammates', description: 'Add the people who review work with you.', actionLabel: 'Send invites', onAction: () => later(1100) },
            { id: 'billing', title: 'Add a payment method', description: 'You are not charged until the trial ends.', actionLabel: 'Add card', onAction: addCard },
            { id: 'key', title: 'Create an API key', description: 'Your build server uses it to send deploys.', actionLabel: 'Create key', onAction: () => later(900) },
          ]}
        />
      </div>
      <Button size="sm" variant="ghost" onClick={() => { attempts.current = 0; setRound(round + 1) }}><RotateCcw size={iconSize.sm} aria-hidden="true" /> Reset</Button>
    </Scene>
  )
}

const TOTAL = 2480

function ProgressDemo() {
  const [value, set] = useState(38)
  const [running, setRunning] = useState(false)
  const [kind, setKind] = useState('Simple')
  const done = value >= 100
  useEffect(() => {
    if (!running) return
    const timer = setTimeout(() => {
      const next = Math.min(100, value + 9)
      set(next)
      if (next >= 100) setRunning(false)
    }, 420)
    return () => clearTimeout(timer)
  }, [running, value])
  const unknown = kind === 'Unknown'
  return (
    <Scene wide="md" options={['Simple', 'Milestones', 'Unknown']} value={kind} onChange={(k) => { setKind(k); setRunning(false) }} note="Sample import, simulated in the browser.">
      <div className={d.card}>
        <div className={d.fill}>
          <Progress
            size="lg"
            value={value}
            label={unknown ? 'Reading the file' : done ? 'Contacts imported' : 'Importing contacts'}
            showValue={!unknown}
            indeterminate={unknown}
            detail={unknown ? 'Row count not known yet' : `${Math.round((TOTAL * value) / 100).toLocaleString('en-US')} of ${TOTAL.toLocaleString('en-US')} rows`}
            milestones={kind === 'Milestones' ? [{ at: 25, label: 'Uploaded' }, { at: 60, label: 'Checked' }, { at: 100, label: 'Saved' }] : undefined}
          />
        </div>
        <Button variant={done ? 'secondary' : 'primary'} disabled={unknown} onClick={() => { if (done) set(0); setRunning(!running) }}>
          {running ? 'Pause' : done ? 'Import again' : value > 0 ? 'Resume import' : 'Start import'}
        </Button>
      </div>
    </Scene>
  )
}

const team = [['Maya Okafor', 'Product designer'], ['Theo Lindqvist', 'Platform engineer'], ['Sana Rahman', 'Support lead']] as const

function Loaded({ shape }: { shape: string }) {
  if (shape === 'Rows') return <ul className={d.people}>{team.map(([name, role]) => <li key={name}><Avatar name={name} src={v2Avatar(name)} aria-hidden="true" /><span className={d.fileText}><span>{name}</span><span className={d.quiet}>{role}</span></span></li>)}</ul>
  if (shape === 'Card') return <div className={d.fill}><div className={d.cover}>74%</div><div><p className={d.title}>Billing redesign</p><p className={d.detail}>14 of 19 tasks done. Due 16 May.</p></div></div>
  if (shape === 'Stats') return <dl className={d.figures}><div><dt>Open tickets</dt><dd>23</dd></div><div><dt>First reply</dt><dd>42m</dd></div><div><dt>Solved</dt><dd>187</dd></div></dl>
  return (
    <div className={d.comment}>
      <Avatar name="Maya Okafor" src={v2Avatar('Maya Okafor')} aria-hidden="true" />
      <div>
        <p className={d.title}>Maya Okafor</p>
        <p className={d.detail}>The export keeps the column order now. Ready for another look.</p>
      </div>
    </div>
  )
}

function SkeletonDemo() {
  const [loading, setLoading] = useState(true)
  const [shape, setShape] = useState('Text')
  const reload = () => {
    setLoading(true)
    void later(1600).then(() => setLoading(false))
  }
  return (
    <Scene wide="md" options={['Text', 'Rows', 'Card', 'Stats']} value={shape} onChange={(v) => { setShape(v); setLoading(true) }} label="Shape" note="Sample content. Nothing is fetched.">
      <div className={d.card}>
        <div className={d.fill}>
          <Skeleton key={shape} loading={loading} lines={shape === 'Text' ? 2 : 3} avatar={shape === 'Text'} variant={shape.toLowerCase() as 'text' | 'rows' | 'card' | 'stats'}>
            <Loaded shape={shape} />
          </Skeleton>
        </div>
        <div className={d.between}>
          <span className={d.quiet} role="status">{loading ? 'Loading' : 'Updated just now'}</span>
          <Button size="sm" variant="secondary" onClick={() => (loading ? setLoading(false) : reload())}>{loading ? 'Show content' : 'Reload'}</Button>
        </div>
      </div>
    </Scene>
  )
}

const slugOf = (name: string) => name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'your-team'
function StepperDemo() {
  const [current, setCurrent] = useState(1)
  const [orientation, setOrientation] = useState('Horizontal')
  const [person, setPerson] = useState('Maya Okafor')
  const [name, setName] = useState('')
  const [invite, setInvite] = useState('')
  const [tried, setTried] = useState(false)
  const missing = tried && current === 1 && !name.trim()
  const steps = [
    { id: 'profile', label: 'Profile', description: 'Your name' },
    { id: 'workspace', label: 'Workspace', description: 'Name and link', error: missing ? 'Name needed' : undefined },
    { id: 'team', label: 'Team', description: 'Invite people' },
    { id: 'review', label: 'Review', description: 'Confirm' },
  ]
  const last = current >= steps.length
  const next = () => {
    if (last) { setCurrent(0); setName(''); setInvite(''); setTried(false); return }
    if (current === 1 && !name.trim()) { setTried(true); return }
    setTried(false)
    setCurrent(current + 1)
  }
  return (
    <Scene wide="lg" options={['Horizontal', 'Vertical']} value={orientation} onChange={setOrientation} label="Orientation" note="Sample setup. Nothing is saved.">
      <div className={`${d.card} ${d.stretch}`}>
        <div className={orientation === 'Vertical' ? d.side : d.over}>
          <Stepper orientation={orientation.toLowerCase() as 'horizontal' | 'vertical'} details="all" current={current} steps={steps} onStepSelect={(i) => { setTried(false); setCurrent(i) }} progress={Math.min([person, name, invite, ''][current]?.length ?? 0, 8) / 8} />
          <form className={d.field} onSubmit={(e) => { e.preventDefault(); next() }} noValidate>
            {current === 0 && <Input label="Full name" value={person} onChange={(e) => setPerson(e.target.value)} />}
            {current === 1 && <Input label="Workspace name" placeholder="Company or team" value={name} error={missing ? 'Enter a workspace name.' : undefined} description={`meridian.example/${slugOf(name)}`} onChange={(e) => setName(e.target.value)} />}
            {current === 2 && <Input label="Invite by email" type="email" placeholder="theo@halden.example" description="Optional. You can invite people later." value={invite} onChange={(e) => setInvite(e.target.value)} />}
            {current === 3 && <Facts rows={[['Name', person || 'Not set'], ['Workspace', name || 'Not set'], ['Invite', invite || 'Nobody yet']]} />}
            {last && <p className={d.done}><Check size={iconSize.md} aria-hidden="true" /> {name || 'Your workspace'} is ready.</p>}
          </form>
        </div>
        <div className={d.between}>
          <Button variant="ghost" disabled={current === 0 || last} onClick={() => { setTried(false); setCurrent(current - 1) }}>Back</Button>
          <Button onClick={next}>{last ? 'Start over' : current === steps.length - 1 ? 'Create workspace' : 'Continue'}</Button>
        </div>
      </div>
    </Scene>
  )
}

function ToastDemo() {
  const [open, set] = useState(false)
  const [resolved, setResolved] = useState(false)
  return (
    <Scene wide="md" note="Sample ticket. Nothing is sent.">
      <div className={d.card}>
        <div className={d.ticket}>
          <Avatar name="Lena Ortiz" src={v2Avatar('Lena Ortiz')} aria-hidden="true" />
          <span className={d.fileText}><span>Refund for a duplicate charge</span><span className={d.quiet}>Lena Ortiz, 12 minutes ago</span></span>
          <Badge tone={resolved ? 'success' : 'warning'} dot>{resolved ? 'Resolved' : 'Open'}</Badge>
        </div>
        <Button onClick={() => { setResolved(!resolved); set(!resolved) }} variant={resolved ? 'secondary' : 'primary'}>{resolved ? 'Reopen ticket' : 'Resolve ticket'}</Button>
      </div>
      <div className={d.toastSlot}>
        <Toast title="Ticket resolved" description="Lena gets a copy by email." open={open} onOpenChange={set} action={{ label: 'Undo', onClick: () => setResolved(false) }} />
      </div>
    </Scene>
  )
}

function DropdownDemo() {
  const [done, setDone] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  // The trigger reports the outcome itself, then morphs back to its name.
  const pick = (result: string) => () => {
    setDone(result)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setDone(''), 1800)
  }
  return (
    <Scene note="Sample project. Actions are simulated.">
      <DropdownMenu
        label={done || 'Project actions'}
        icon={done ? <Check size={iconSize.sm} /> : <MoreHorizontal size={iconSize.sm} />}
        title="Billing redesign"
        items={[
          { label: 'Copy link', icon: <Link2 size={iconSize.sm} />, shortcut: 'C', onSelect: pick('Link copied') },
          { label: 'Duplicate', icon: <Copy size={iconSize.sm} />, shortcut: 'D', onSelect: pick('Project duplicated') },
          { label: 'Export', icon: <Upload size={iconSize.sm} />, description: 'Tasks and comments as CSV', onSelect: pick('Export started') },
          { label: 'Archive', icon: <Archive size={iconSize.sm} />, destructive: true, separatorBefore: true, onSelect: pick('Project archived') },
        ]}
      />
      <span className={d.srOnly} role="status">{done}</span>
    </Scene>
  )
}

const mentioned = [
  { name: 'Maya Okafor', role: 'Product designer, Billing', bio: 'Owns invoices and the checkout flow.', projects: 4, reviews: 28, meta: 'Lagos, 14:20 local time' },
  { name: 'Theo Lindqvist', role: 'Platform engineer', bio: 'Looks after deploys, search and the API.', projects: 6, reviews: 41, meta: 'Stockholm, 15:20 local time' },
]
function HoverCardDemo() {
  const person = (p: (typeof mentioned)[number]) => (
    <HoverCard content={<HoverCardProfile name={p.name} role={p.role} avatar={v2Avatar(p.name, 192)} bio={p.bio} stats={[{ label: 'Projects', value: p.projects }, { label: 'Reviews', value: p.reviews }]} meta={p.meta} />}>
      <a className={d.personLink} href={`#${p.name.split(' ')[0]!.toLowerCase()}`} onClick={(e) => e.preventDefault()}><span aria-hidden="true"><Avatar name={p.name} src={v2Avatar(p.name)} size="sm" /></span>{p.name}</a>
    </HoverCard>
  )
  return (
    <Scene wide="md" note="Sample profiles.">
      <p className={d.sentence}>{person(mentioned[0]!)} asked {person(mentioned[1]!)} to review the invoice export.</p>
    </Scene>
  )
}

const tools = [
  [{ label: 'Bold', key: 'B', icon: <Bold size={iconSize.md} />, toggle: true }, { label: 'Italic', key: 'I', icon: <Italic size={iconSize.md} />, toggle: true }, { label: 'Add link', key: 'K', icon: <Link2 size={iconSize.md} />, toggle: true }],
  [{ label: 'Comment', key: 'M', icon: <MessageSquare size={iconSize.md} />, toggle: false }, { label: 'Share', key: 'S', icon: <Share2 size={iconSize.md} />, toggle: false }, { label: 'Who can see this', key: 'V', icon: <HelpCircle size={iconSize.md} />, toggle: false }],
]
function TooltipDemo() {
  const [on, setOn] = useState<string[]>([])
  return (
    <Scene>
      <div className={d.toolbar} role="group" aria-label="Document tools">
        <GlideHighlight hover="button" className={d.highlight} />
        {tools.map((group, index) => (
          <div key={index} className={d.group}>
            {group.map((tool) => (
              <Tooltip key={tool.label} content={tool.label} shortcut={tool.key}>
                <Button iconOnly variant="ghost" className={d.tool} aria-label={tool.label} aria-pressed={tool.toggle ? on.includes(tool.label) : undefined} onClick={() => tool.toggle && setOn((all) => (all.includes(tool.label) ? all.filter((x) => x !== tool.label) : [...all, tool.label]))}>{tool.icon}</Button>
              </Tooltip>
            ))}
          </div>
        ))}
      </div>
    </Scene>
  )
}

function UserMenuDemo() {
  return (
    <div className={`${d.scene} ${d.lg} ${d.top}`}>
      <div className={d.appbar}>
        <p className={d.title}>Meridian</p>
        <UserMenu showName defaultStatus="available" user={{ name: 'Maya Okafor', email: 'maya@halden.example', plan: 'Team', avatarSrc: v2Avatar('Maya Okafor') }} items={[{ label: 'Profile', icon: <User size={iconSize.sm} />, keys: ['⌘', 'P'] }, { label: 'Settings', icon: <Settings size={iconSize.sm} />, keys: ['⌘', ','] }, { label: 'Billing', icon: <CreditCard size={iconSize.sm} /> }]} signOutKeys={['⇧', '⌘', 'Q']} onSignOut={() => later(1000)} />
      </div>
      <Muted>Sample account. Signing out is simulated.</Muted>
    </div>
  )
}

function Publisher() {
  const toasts = useToastStack()
  const deploy = () => {
    const id = toasts.toast({ type: 'loading', title: 'Deploying main', description: 'Build 482' })
    void later(1800).then(() => toasts.update(id, { type: 'success', title: 'Deploy finished', description: 'Build 482 is live.' }))
  }
  const fail = () => toasts.toast({
    type: 'error', title: 'Export failed', description: 'The file was too large to send.',
    action: {
      label: 'Retry',
      onClick: (id) => {
        toasts.update(id, { type: 'loading', title: 'Exporting again', description: 'Splitting into two files', action: undefined })
        void later(1500).then(() => toasts.update(id, { type: 'success', title: 'Export ready', description: 'Two files sent to your email.' }))
      },
    },
  })
  return (
    <Scene wide="md" note="Sample notices. Nothing is sent.">
      <div className={d.card}>
        <div className={d.heading}><div><p className={d.title}>Release notices</p><Muted>Send one, then another. Up to three stay in view.</Muted></div></div>
        <div className={d.triggers}>
          <Button onClick={deploy}><Upload size={iconSize.sm} aria-hidden="true" /> Deploy</Button>
          <Button variant="secondary" onClick={() => toasts.toast({ type: 'info', title: 'Theo joined the project', description: 'He can comment and review.' })}>Invite</Button>
          <Button variant="secondary" onClick={fail}>Fail an export</Button>
          <Button variant="secondary" onClick={() => toasts.toast({ type: 'warning', title: 'Seats almost full', description: '19 of 20 seats are in use.' })}>Warn</Button>
          <Button variant="ghost" onClick={() => toasts.dismiss()}>Dismiss all</Button>
        </div>
      </div>
    </Scene>
  )
}

function UsageDemo() {
  const [extra, setExtra] = useState(0)
  const [limit, setLimit] = useState('500')
  return (
    <Scene wide="lg" note="Sample usage for this billing month.">
      <div className={`${d.card} ${d.stretch}`}>
        <UsageMeter label="Bandwidth" unit="GB" decimals={0} limit={Number(limit)} segments={[{ id: 'production', label: 'Production', value: 286 + extra }, { id: 'staging', label: 'Staging', value: 97 }, { id: 'preview', label: 'Preview', value: 55 }]} />
        <div className={d.between}>
          <div className={d.actions}>
            <Button size="sm" onClick={() => setExtra(extra + 36)}><Plus size={iconSize.sm} aria-hidden="true" /> Add traffic</Button>
            <Button size="sm" variant="ghost" disabled={!extra} onClick={() => setExtra(0)}><RotateCcw size={iconSize.sm} aria-hidden="true" /> Reset</Button>
          </div>
          <SegmentedControl label="Plan limit" value={limit} onValueChange={setLimit} options={[{ value: '500', label: '500 GB' }, { value: '1000', label: '1 TB' }]} />
        </div>
      </div>
    </Scene>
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
