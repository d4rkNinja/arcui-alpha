/** Demos for the vendored data display, typography and block items. */
import { iconSize } from '../design-system/tokens/tokens'
import { useEffect, useRef, useState, type ComponentType } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { CalendarDays, Check, FileText, Folder, Play, Plus, RefreshCw, RotateCcw, TriangleAlert, User, X } from 'lucide-react'
import { collapse, enter } from '../design-system/motion/presets'
import { Button } from '../components/actions/button/button'
import { CopyButton } from '../components/actions/copy-button/copy-button'
import { AnimatedCounter } from '../components/data-display/animated-counter/animated-counter'
import { Avatar } from '../components/data-display/avatar/avatar'
import { Badge } from '../components/data-display/badge/badge'
import { MetricCard } from '../components/data-display/metric-card/metric-card'
import { PlanMatrix } from '../components/data-display/plan-matrix/plan-matrix'
import { ReorderableList, type ReorderableItem } from '../components/data-display/reorderable-list/reorderable-list'
import { SortableDataTable } from '../components/data-display/sortable-data-table/sortable-data-table'
import { StatusDot } from '../components/data-display/status-dot/status-dot'
import { Timeline, type TimelineEvent } from '../components/data-display/timeline/timeline'
import { TreeTable } from '../components/data-display/tree-table/tree-table'
import { TreeView } from '../components/data-display/tree-view/tree-view'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { InViewTitle, type InViewTitleVariant } from '../components/typography/in-view-title/in-view-title'
import { TextMorph } from '../components/typography/text-morph/text-morph'
import { TextReveal } from '../components/typography/text-reveal/text-reveal'
import { TextShimmer } from '../components/typography/text-shimmer/text-shimmer'
import { WaveText, type WaveTextHandle, type WaveTextVariant } from '../components/typography/wave-text/wave-text'
import { SlotText } from '../components/special/slot-text/slot-text'
import { CommandPalette } from '../blocks/navigation/command-palette/command-palette'
import { PageHeader } from '../blocks/navigation/page-header/page-header'
import { NotificationCenter } from '../blocks/settings/notification-center/notification-center'
import { SignupForm } from '../blocks/authentication/signup-form/signup-form'
import { LoginCentered } from '../blocks/authentication/login-centered/login-centered'
import { OtpInput } from '../blocks/authentication/otp-input/otp-input'
import { PlanComparison } from '../blocks/ecommerce/plan-comparison/plan-comparison'
import { ComparisonTableBlock } from '../blocks/marketing/comparison-table/comparison-table'
import { ContactSectionBlock } from '../blocks/marketing/contact-section/contact-section'
import { CtaSectionBlock } from '../blocks/marketing/cta-section/cta-section'
import { FaqSectionBlock } from '../blocks/marketing/faq-section/faq-section'
import { LogoMarquee } from '../blocks/marketing/logo-marquee/logo-marquee'
import { SiteFooterBlock } from '../blocks/marketing/site-footer/site-footer'
import { StatsBandBlock } from '../blocks/marketing/stats-band/stats-band'
import { EmptyStates } from '../blocks/onboarding/empty-states/empty-states'
import { v2Avatar } from '../utilities/arc/v2-avatars'
import { ChatThreadDemo } from './data-a/chat-thread'
import { ImageCompareDemo } from './data-a/image-compare'
import { CarouselDemo } from './data-a/carousel'
import { CardStackDemo } from './data-a/card-stack'
import { CardDemo } from './data-a/card'
import { BadgeDemo } from './data-a/badge'
import { AvatarGroupDemo } from './data-a/avatar-group'
import { AvatarDemo } from './data-a/avatar'
import { AnimatedCounterDemo } from './data-a/animated-counter'
import { Center, Column, Muted, Row } from './stage'
import { KbdDemo } from './data-a/kbd'
import { JsonViewerDemo } from './data-a/json-viewer'
import { FilterToolbarDemo } from './data-a/filter-toolbar'
import { CodeBlockDemo } from './data-a/code-block'
import d from './demo-data.module.css'
import b from './demo-data-b.module.css'

const NOW = Date.UTC(2026, 2, 4, 12)
const HOUR = 3_600_000
const later = (ms = 900) => new Promise<void>((resolve) => setTimeout(resolve, ms))
const face = (name: string, size: 'sm' | 'md' = 'sm') => <Avatar name={name} src={v2Avatar(name)} size={size} />


function MetricDemo() {
  const data = {
    '7': { label: 'Weekly active members', value: 3174, change: '+9.3%', goal: 3500, trend: [2890, 2935, 2902, 3018, 3066, 3121, 3174], labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] },
    '30': { label: 'Monthly active members', value: 11806, change: '+4.1%', goal: 12500, trend: [11240, 11385, 11190, 11520, 11690, 11806], labels: ['Week 1', 'Week 2', 'Week 3', 'Week 4', 'Week 5', 'Today'] },
    '90': { label: 'Quarterly active members', value: 27450, change: '-1.8%', goal: 30000, trend: [27960, 28610, 28140, 28330, 27720, 27450], labels: ['Oct', 'Early Nov', 'Late Nov', 'Dec', 'Jan', 'Feb'] },
  }
  const [range, setRange] = useState<keyof typeof data>('7')
  const [state, setState] = useState<'ready' | 'loading' | 'error'>('ready')
  const attempts = useRef(0)
  const current = data[range]
  const refresh = async () => {
    setState('loading')
    await later()
    setState(attempts.current++ % 2 === 0 ? 'error' : 'ready')
  }
  return (
    <div className={`${b.scene} ${b.narrow}`}>
      <MetricCard label={current.label} value={current.value} change={current.change} context={`Sample data, last ${range} days`} trend={current.trend} trendLabels={current.labels} goal={current.goal} loading={state === 'loading'} error={state === 'error' ? 'The figure did not load. Check the connection and try again.' : undefined} onRetry={() => void refresh()} />
      <div className={b.controls}>
        <SegmentedControl label="Period" value={range} onValueChange={(v) => setRange(v as keyof typeof data)} options={[{ value: '7', label: '7D' }, { value: '30', label: '30D' }, { value: '90', label: '90D' }]} />
        <Button variant="ghost" disabled={state === 'loading'} onClick={() => void refresh()}><RefreshCw size={iconSize.sm} aria-hidden="true" /> Refresh</Button>
      </div>
      <p className={b.note}>Refresh is simulated. The first one fails.</p>
    </div>
  )
}

const sprintPlan: ReorderableItem[] = [
  { id: '1', title: 'Fix the checkout timeout', detail: 'Payments', meta: face('Emma Collins') },
  { id: '2', title: 'Redesign empty states', detail: 'Design system', meta: face('Daniel Kim') },
  { id: '3', title: 'Add audit log export', detail: 'Security', meta: face('Ava Mitchell') },
  { id: '4', title: 'Rewrite the setup guide', detail: 'Docs', meta: face('Marcus Johnson') },
]
function ReorderDemo() {
  const [items, set] = useState(sprintPlan)
  const moved = items.some((item, i) => sprintPlan[i].id !== item.id)
  return (
    <div className={`${b.scene} ${b.medium}`}>
      <div className={b.head}>
        <div className={b.title}><strong>Release priorities</strong><span>Next up: {items[0].title}</span></div>
        <Button variant="ghost" disabled={!moved} onClick={() => set(sprintPlan)}><RotateCcw size={iconSize.sm} aria-hidden="true" /> Reset</Button>
      </div>
      <ReorderableList items={items} onReorder={set} label="Release priorities" />
    </div>
  )
}

const planPrices = [
  { id: 'starter', name: 'Starter', amount: '$0', unit: 'per month' },
  { id: 'growth', name: 'Growth', amount: '$18', unit: 'per seat' },
  { id: 'scale', name: 'Scale', amount: '$36', unit: 'per seat' },
]
const planGroups = [
  { id: 'workspace', label: 'Workspace', rows: [
    { label: 'Projects', values: { starter: '5', growth: 'Unlimited', scale: 'Unlimited' } },
    { label: 'Saved views', values: { starter: true, growth: true, scale: true } },
    { label: 'Automations', hint: 'Rules that run when a task changes', values: { starter: false, growth: true, scale: true } },
    { label: 'Custom fields', values: { starter: false, growth: true, scale: true } },
  ] },
  { id: 'people', label: 'People', rows: [
    { label: 'Guest seats', values: { starter: '3', growth: '25', scale: 'Unlimited' } },
    { label: 'Threads on every task', values: { starter: true, growth: true, scale: true } },
    { label: 'Approval steps', values: { starter: false, growth: false, scale: true } },
  ] },
  { id: 'security', label: 'Security', rows: [
    { label: 'Two-step sign-in', values: { starter: true, growth: true, scale: true } },
    { label: 'Single sign-on', values: { starter: false, growth: false, scale: true } },
    { label: 'Activity history', values: { starter: '7 days', growth: '90 days', scale: '2 years' } },
  ] },
]
function PlanDemo() {
  const [chosen, setChosen] = useState('starter')
  return (
    <div className={`${b.scene} ${b.wide}`}>
      <PlanMatrix
        title="Compare plans"
        description="Sample pricing"
        defaultPlan="growth"
        plans={planPrices.map(({ id, name, amount, unit }) => ({
          id,
          name,
          featured: id === 'growth',
          price: <span className={b.price}><strong>{amount}</strong><span>{unit}</span></span>,
          action: (
            <Button size="sm" variant={id === 'growth' && chosen !== id ? 'primary' : 'secondary'} disabled={chosen === id} onClick={() => setChosen(id)} aria-label={chosen === id ? `${name} is your plan` : `Choose ${name}`}>
              {chosen === id ? 'Your plan' : 'Choose'}
            </Button>
          ),
        }))}
        groups={planGroups}
      />
      <p className={b.note} role="status">Choosing a plan is simulated.</p>
    </div>
  )
}

type Project = { name: string; owner: string; status: string; due: string; order: number; tasks: number } & Record<string, unknown>
const tableRows: Project[] = [
  { name: 'Invoice export', owner: 'Emma Collins', status: 'In review', due: 'Mar 11', order: 2, tasks: 5 },
  { name: 'Role permissions', owner: 'Daniel Kim', status: 'On track', due: 'Mar 18', order: 3, tasks: 12 },
  { name: 'Search rebuild', owner: 'Jasmine Brooks', status: 'At risk', due: 'Mar 24', order: 4, tasks: 21 },
  { name: 'Usage alerts', owner: 'Marcus Johnson', status: 'Done', due: 'Mar 3', order: 1, tasks: 0 },
  { name: 'Public API keys', owner: 'Ava Mitchell', status: 'On track', due: 'Apr 7', order: 5, tasks: 9 },
  { name: 'Audit log', owner: 'Sofia Ramirez', status: 'In review', due: 'Apr 22', order: 6, tasks: 7 },
]
const tone: Record<string, 'neutral' | 'info' | 'success' | 'warning'> = { Done: 'neutral', 'In review': 'info', 'On track': 'success', 'At risk': 'warning' }
function TableDemo() {
  const [mode, setMode] = useState('data')
  return (
    <div className={`${b.scene} ${b.wide}`}>
      <SortableDataTable<Project>
        caption="Projects"
        title="Projects"
        description="Sample data"
        selectable
        itemName={{ one: 'project', other: 'projects' }}
        bulkActions={(keys) => <CopyButton size="sm" label="Copy names" value={keys.join('\n')} />}
        rowKey={(r) => r.name}
        rows={mode === 'empty' ? [] : tableRows}
        loading={mode === 'loading'}
        emptyMessage="No projects yet. New projects appear here."
        defaultSort={{ key: 'order', direction: 'asc' }}
        columns={[
          { key: 'name', label: 'Project', sortable: true, width: '25%' },
          { key: 'owner', label: 'Owner', sortable: true, width: '27%', render: (v) => <Row>{face(String(v))}{String(v)}</Row> },
          { key: 'status', label: 'Status', sortable: true, width: '20%', render: (v) => <Badge tone={tone[String(v)]}>{String(v)}</Badge> },
          { key: 'order', label: 'Due', sortable: true, numeric: false, width: '13%', render: (_, r) => <span className={d.dueCell}>{r.due}</span> },
          { key: 'tasks', label: 'Open', sortable: true, numeric: true, width: '15%' },
        ]}
      />
      <div className={b.controls}>
        <SegmentedControl label="Table state" value={mode} onValueChange={setMode} options={[{ value: 'data', label: 'Projects' }, { value: 'loading', label: 'Loading' }, { value: 'empty', label: 'Empty' }]} />
      </div>
    </div>
  )
}

const presence = [
  { value: 'online', label: 'Online' },
  { value: 'away', label: 'Away since 2:10 pm' },
  { value: 'busy', label: 'Busy until 4:30 pm' },
  { value: 'offline', label: 'Offline' },
]
const services = [
  { name: 'Public API', status: 'online', label: 'Operational' },
  { name: 'Webhooks', status: 'degraded', label: 'Degraded' },
  { name: 'Data exports', status: 'offline', label: 'Down', tone: 'danger' as const },
]
function StatusDemo() {
  const [status, setStatus] = useState('online')
  const mine = presence.find((item) => item.value === status)!
  return (
    <div className={`${b.scene} ${b.narrow}`}>
      <div className={b.surface}>
        <div className={b.you}>
          <Avatar name="Nathan Cole" src={v2Avatar('Nathan Cole')} size="lg" status={status as 'online'} />
          <div className={b.youText}><strong>Nathan Cole</strong><StatusDot status={status} label={mine.label} announce /></div>
        </div>
        <SegmentedControl label="Your status" fullWidth value={status} onValueChange={setStatus} options={presence.map(({ value }) => ({ value, label: value[0].toUpperCase() + value.slice(1) }))} />
        <ul className={b.services} aria-label="Sample services">
          {services.map((service) => (
            <li key={service.name}><span>{service.name}</span><StatusDot status={service.status} label={service.label} tone={service.tone} /></li>
          ))}
        </ul>
      </div>
      <p className={b.note}>Sample presence and service health.</p>
    </div>
  )
}

const event = (id: string, actor: string, title: string, hours: number, meta: string, detail = 'The totals now match the ledger to the cent. Ready once finance has checked one export.'): TimelineEvent => ({ id, actor, title, meta, detail, at: NOW - hours * HOUR, avatar: v2Avatar(actor) })
const updates = [['Ava Mitchell', 'approved the export format'], ['Daniel Kim', 'shipped the fix to staging'], ['Sofia Ramirez', 'attached a sample invoice']]
const activity: TimelineEvent[] = [
  event('1', 'Emma Collins', 'merged the tax rounding fix', 0.19, 'Pull request 917'),
  { id: '2', title: 'Staging deploy passed', meta: 'Build 2,040 in 3m 48s', detail: '316 checks passed. No bundle size change.', at: NOW - HOUR, tone: 'success', icon: <Check size={iconSize.md} /> },
  event('3', 'Ava Mitchell', 'commented on the invoice layout', 2, 'Design review', '"Can the purchase order number sit beside the due date? Accounts teams search for both."'),
  event('4', 'Marcus Johnson', 'asked for a review of the CSV export', 5, 'Billing, sprint 12'),
  { id: '5', title: 'Production deploy failed', meta: 'Build 2,037 stopped at tests', detail: 'One export test timed out. A retry passed 20 minutes later.', at: NOW - 22 * HOUR, tone: 'danger', icon: <TriangleAlert size={iconSize.md} /> },
  event('6', 'Daniel Kim', 'opened the invoice export project', 26, 'Project created'),
]
function TimelineDemo() {
  const [events, setEvents] = useState(activity)
  const [mode, setMode] = useState('data')
  const add = () => {
    setMode('data')
    setEvents((all) => {
      const [actor, title] = updates[all.length % updates.length]
      return [event(`n${all.length}`, actor, title, 0, 'Just now'), ...all]
    })
  }
  return (
    <div className={`${b.scene} ${b.medium}`}>
      <div className={b.surface}>
        <div className={b.head}>
          <div className={b.title}><strong>Invoice export</strong><span>Sample project activity</span></div>
          <Button size="sm" onClick={add}><Plus size={iconSize.sm} aria-hidden="true" /> Add update</Button>
        </div>
        <Timeline label="Project activity" now={NOW} events={mode === 'empty' ? [] : events} loading={mode === 'loading'} maxHeight={420} />
      </div>
      <div className={b.controls}>
        <SegmentedControl label="Feed state" value={mode} onValueChange={setMode} options={[{ value: 'data', label: 'Updates' }, { value: 'loading', label: 'Loading' }, { value: 'empty', label: 'Empty' }]} />
      </div>
    </div>
  )
}

type Cost = { name: string; owner: string; resources: number; cost: number }
type CostRow = { id: string; data: Cost; children?: CostRow[] }
const node = (id: string, name: string, owner: string, resources: number, cost: number, children?: CostRow[]): CostRow => ({ id, data: { name, owner, resources, cost }, ...(children ? { children } : {}) })
const budget: CostRow[] = [
  node('web', 'Web apps', 'Emma', 31, 5280, [
    node('store', 'Storefront', 'Sofia', 17, 3140, [node('store-prod', 'store-prod', 'Sofia', 13, 2710), node('store-preview', 'store-test', 'Sofia', 4, 430)]),
    node('dash', 'Dashboard', 'Emma', 9, 1520, [node('dash-web', 'dashboard-web', 'Emma', 6, 1180), node('dash-jobs', 'dashboard-jobs', 'Emma', 3, 340)]),
    node('img', 'Image service', 'Daniel', 5, 620),
  ]),
  node('data', 'Data', 'Ava', 18, 4610, [node('db', 'Primary database', 'Ava', 6, 3050), node('queue', 'Job queue', 'Ava', 12, 1560)]),
  node('tools', 'Internal tools', 'Marcus', 9, 940, [node('admin', 'Admin panel', 'Marcus', 5, 610), node('docs', 'Docs site', 'Marcus', 4, 330)]),
  node('logs', 'Logs and alerts', 'Nathan', 6, 815, [node('store-logs', 'Log storage', 'Nathan', 4, 590), node('pager', 'Alert routing', 'Nathan', 2, 225)]),
]
const leafCost = (rows: CostRow[]): Record<string, number> => Object.fromEntries(rows.flatMap((r) => (r.children ? Object.entries(leafCost(r.children)) : [[r.id, r.data.cost]])))
const leaves = leafCost(budget)
const defaultOpen = ['web', 'store']

function TreeTableDemo() {
  const [expanded, setExpanded] = useState(defaultOpen)
  const [selected, setSelected] = useState<string[]>([])
  const count = selected.filter((id) => id in leaves).length
  const total = (selected.length ? selected : Object.keys(leaves)).reduce((sum, id) => sum + (leaves[id] ?? 0), 0)
  return (
    <div className={`${b.scene} ${b.wide}`}>
      <TreeTable<Cost>
        label="Cloud costs"
        title="Cloud costs"
        description={<span role="status">{selected.length ? `${count} ${count === 1 ? 'service' : 'services'} selected, per month` : 'All services, per month. Sample data.'}</span>}
        action={
          <>
            {selected.length > 0 && <Button size="sm" variant="ghost" onClick={() => setSelected([])}><X size={iconSize.sm} aria-hidden="true" /> Clear</Button>}
            <strong className={b.figureSmall}><AnimatedCounter value={total} prefix="$" /></strong>
          </>
        }
        selectable
        expanded={expanded}
        onExpandedChange={setExpanded}
        selected={selected}
        onSelectedChange={setSelected}
        rows={budget}
        rowLabel={(x) => x.name}
        columns={[
          { id: 'name', header: 'Name', width: 'minmax(0, 2.4fr)', cell: (x) => x.name, sortValue: (x) => x.name },
          { id: 'owner', header: 'Owner', hideBelow: 480, width: 'minmax(calc(var(--unit) * 28), 1fr)', cell: (x) => <span className={b.owner}>{face(x.owner)}{x.owner}</span>, sortValue: (x) => x.owner },
          { id: 'resources', header: 'Resources', align: 'end', width: 'minmax(calc(var(--unit) * 28), 1fr)', cell: (x) => x.resources, sortValue: (x) => x.resources, hideBelow: 600 },
          { id: 'cost', header: 'Monthly', align: 'end', width: 'minmax(calc(var(--unit) * 24), 1fr)', cell: (x) => `$${x.cost.toLocaleString('en-US')}`, sortValue: (x) => x.cost },
        ]}
      />
    </div>
  )
}

const file = (id: string, label: string) => ({ id, label, icon: <FileText size={iconSize.sm} /> })
const files = [
  { id: 'src', label: 'src', children: [
    { id: 'app', label: 'app', children: [file('layout', 'layout.tsx'), file('page', 'page.tsx')] },
    { id: 'components', label: 'components', children: [{ ...file('btn', 'button.tsx'), meta: 'Edited' }, file('css', 'button.module.css'), { ...file('grid', 'data-table.tsx'), meta: 'New' }] },
    { id: 'lib', label: 'lib', children: [file('api', 'api-client.ts'), file('format', 'format.ts')] },
  ] },
  { id: 'public', label: 'public', children: [file('icon', 'favicon.svg')] },
  file('pkg', 'package.json'),
  file('readme', 'README.md'),
]

const fileDetails: Record<string, { path: string; size: string; edited: string; by: string }> = {
  btn: { path: 'src/components/button.tsx', size: '2.4 KB', edited: 'Today, 9:41 AM', by: 'Emma Collins' },
  css: { path: 'src/components/button.module.css', size: '1.1 KB', edited: 'Mar 2', by: 'Emma Collins' },
  grid: { path: 'src/components/data-table.tsx', size: '8.7 KB', edited: 'Today, 8:05 AM', by: 'Daniel Kim' },
  layout: { path: 'src/app/layout.tsx', size: '0.9 KB', edited: 'Feb 18', by: 'Ava Mitchell' },
  page: { path: 'src/app/page.tsx', size: '1.8 KB', edited: 'Mar 1', by: 'Ava Mitchell' },
  api: { path: 'src/lib/api-client.ts', size: '3.2 KB', edited: 'Feb 27', by: 'Marcus Johnson' },
  format: { path: 'src/lib/format.ts', size: '0.6 KB', edited: 'Jan 30', by: 'Marcus Johnson' },
  icon: { path: 'public/favicon.svg', size: '0.4 KB', edited: 'Jan 12', by: 'Sofia Ramirez' },
  pkg: { path: 'package.json', size: '1.3 KB', edited: 'Feb 24', by: 'Daniel Kim' },
  readme: { path: 'README.md', size: '2.0 KB', edited: 'Feb 9', by: 'Sofia Ramirez' },
}
const folders = ['src', 'app', 'components', 'lib', 'public']
function TreeDemo() {
  const [open, setOpen] = useState(['src', 'components'])
  const [picked, setPicked] = useState('btn')
  const detail = fileDetails[picked]
  const allOpen = folders.every((id) => open.includes(id))
  return (
    <div className={`${b.scene} ${b.wide}`}>
      <div className={`${b.surface} ${b.browser}`}>
        <div className={b.head}>
          <div className={b.title}><strong>atlas-web</strong><span>Sample repository</span></div>
          <Button size="sm" variant="secondary" onClick={() => setOpen(allOpen ? [] : folders)}>{allOpen ? 'Collapse all' : 'Expand all'}</Button>
        </div>
        <div className={b.panes}>
          <TreeView bare defaultSelectedId="btn" nodes={files} expandedIds={open} onExpandedChange={setOpen} onSelect={(node) => { if (!node.children) setPicked(node.id) }} aria-label="atlas-web files" />
          <div className={b.file} aria-live="polite">
            <p className={b.fileName}>{detail.path.split('/').pop()}</p>
            <p className={b.filePath}>{detail.path}</p>
            <dl className={b.facts}>
              <div><dt>Size</dt><dd>{detail.size}</dd></div>
              <div><dt>Last edit</dt><dd>{detail.edited}</dd></div>
              <div><dt>Edited by</dt><dd>{detail.by}</dd></div>
            </dl>
          </div>
        </div>
      </div>
    </div>
  )
}

const chapters = [
  { title: 'What shipped this week', body: 'Releases, approvals and rollbacks, in the order they happened.' },
  { title: 'Who can change what', body: 'Roles for every member, with the last change next to each one.' },
  { title: 'Where the money goes', body: 'Invoices, seats and usage for the current billing period.' },
]
function TitleDemo() {
  const [variant, setVariant] = useState('blur')
  return (
    <div className={`${b.scene} ${b.medium}`}>
      <div key={variant} className={b.chapters} role="region" aria-label="Sample page, scroll to bring in each title" tabIndex={0}>
        {chapters.map((chapter) => (
          <section key={chapter.title}>
            <InViewTitle className={b.chapterTitle} text={chapter.title} variant={variant as InViewTitleVariant} once={false} />
            <p>{chapter.body}</p>
          </section>
        ))}
      </div>
      <div className={b.controls}>
        <SegmentedControl label="Reveal style" value={variant} onValueChange={setVariant} options={[['blur', 'Blur'], ['word', 'Words'], ['line', 'Lines'], ['tracking', 'Tracking'], ['wipe', 'Wipe']].map(([value, label]) => ({ value, label }))} />
      </div>
    </div>
  )
}

const deploySteps = [
  { status: 'Ready to deploy', action: 'Deploy', note: 'Build 2,041 passed its checks.' },
  { status: 'Deploying', action: 'Cancel deploy', note: 'Uploading to production. Simulated.' },
  { status: 'Deployed', action: 'Start again', note: 'Build 2,041 is live in this sample.' },
]
function MorphTextDemo() {
  const [step, setStep] = useState(0)
  const current = deploySteps[step]
  useEffect(() => {
    if (step !== 1) return
    const timer = setTimeout(() => setStep(2), 2400)
    return () => clearTimeout(timer)
  }, [step])
  return (
    <div className={b.hero}>
      <div className={b.statusLine} role="status">
        <span className={b.dot} data-step={step} aria-hidden="true" />
        <TextMorph className={b.headline}>{current.status}</TextMorph>
      </div>
      <Button variant={step === 0 ? 'primary' : 'secondary'} onClick={() => setStep(step === 0 ? 1 : 0)}><TextMorph>{current.action}</TextMorph></Button>
      <p className={b.note}>{current.note}</p>
    </div>
  )
}

const releases = [
  { title: 'Invoices now send themselves', body: 'Pick a day of the month and the draft goes out on it.' },
  { title: 'Roles, down to the button', body: 'Decide who can view, edit, approve or remove.' },
  { title: 'Search finds old threads', body: 'Comments and attachments are part of every result.' },
]
function RevealDemo() {
  const [run, setRun] = useState(0)
  const release = releases[run % releases.length]
  return (
    <div className={b.hero}>
      <div key={run} className={b.headlineSlot}>
        <TextReveal className={b.headline} text={release.title} />
        <TextReveal as="p" className={b.support} text={release.body} delay={0.2} />
      </div>
      <Button variant="secondary" onClick={() => setRun(run + 1)}><RefreshCw size={iconSize.sm} aria-hidden="true" /> Next headline</Button>
    </div>
  )
}

const summarySteps = ['Reading 38 tickets', 'Grouping them by theme', 'Writing the summary', 'Summary of 38 tickets']
const themes = [['Card declined at checkout', '14 tickets'], ['Invite emails arriving late', '11 tickets'], ['CSV export missing columns', '7 tickets']]
function ShimmerDemo() {
  const [step, setStep] = useState(0)
  const done = step === summarySteps.length - 1
  useEffect(() => {
    if (done) return
    const timer = setTimeout(() => setStep(step + 1), 2200)
    return () => clearTimeout(timer)
  }, [step, done])
  return (
    <div className={`${b.scene} ${b.narrow}`}>
      <div className={b.surface}>
        <div className={b.head}>
          <span role="status"><TextShimmer className={b.summaryLine} active={!done}>{summarySteps[step]}</TextShimmer></span>
          <Button size="sm" variant="secondary" onClick={() => setStep(done ? 0 : summarySteps.length - 1)}>{done ? 'Run again' : 'Skip'}</Button>
        </div>
        <AnimatePresence initial={false}>
          {done && (
            <motion.div key="themes" className={b.summaryBody} {...collapse}>
              <ul className={b.summaryList}>
                {themes.map(([theme, count]) => <li key={theme}><span>{theme}</span><span>{count}</span></li>)}
              </ul>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <p className={b.note}>Simulated. No model runs here.</p>
    </div>
  )
}

function WaveDemo() {
  const [variant, setVariant] = useState('wave')
  const wave = useRef<WaveTextHandle>(null)
  return (
    <div className={b.hero}>
      <WaveText key={variant} ref={wave} as="p" className={b.headline} text="Welcome to the team" variant={variant as WaveTextVariant} />
      <div className={b.controls}>
        <SegmentedControl label="Wave style" value={variant} onValueChange={setVariant} options={['wave', 'bounce', 'scatter'].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }))} />
        <Button variant="secondary" onClick={() => wave.current?.play()}><Play size={iconSize.sm} aria-hidden="true" /> Play</Button>
      </div>
    </div>
  )
}

const revenue = {
  today: { value: 6385, before: 5920, change: '+7.9%', than: 'yesterday' },
  week: { value: 42760, before: 39415, change: '+8.5%', than: 'last week' },
  month: { value: 184209, before: 171630, change: '+7.3%', than: 'last month' },
  year: { value: 2038514, before: 1496200, change: '+36.2%', than: 'last year' },
}
const dollars = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`
function SlotDemo() {
  const [range, setRange] = useState<keyof typeof revenue>('week')
  const current = revenue[range]
  return (
    <div className={`${b.scene} ${b.narrow}`}>
      <div className={b.surface}>
        <div className={b.head}><span className={b.label}>Net revenue, sample data</span><Badge tone="success">{current.change}</Badge></div>
        <div className={b.figure}><SlotText value={current.value} format={dollars} announce /></div>
        <p className={b.compare}><SlotText value={current.before} format={dollars} /> {current.than}</p>
        <SegmentedControl label="Period" fullWidth value={range} onValueChange={(v) => setRange(v as 'week')} options={[{ value: 'today', label: 'Today' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'year', label: 'Year' }]} />
      </div>
    </div>
  )
}

const commands = [
  { id: 'new', label: 'New project', group: 'Actions', icon: <Plus size={iconSize.md} />, shortcut: 'N' },
  { id: 'invite', label: 'Invite teammate', group: 'Actions', icon: <User size={iconSize.md} />, shortcut: 'I' },
  { id: 'due', label: 'Set due date', group: 'Actions', icon: <CalendarDays size={iconSize.md} />, shortcut: 'D' },
  { id: 'docs', label: 'Open docs', group: 'Go to', icon: <FileText size={iconSize.md} />, description: 'Guides and props' },
  { id: 'files', label: 'Project files', group: 'Go to', icon: <Folder size={iconSize.md} /> },
]
function PaletteDemo() {
  const [open, setOpen] = useState(false)
  const [last, setLast] = useState('')
  return (
    <Center>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div key={String(open)} {...enter} style={{ width: '100%', display: 'grid', justifyItems: 'center' }}>
          {open
            ? <Column width="lg"><CommandPalette items={commands} autoFocus onClose={() => setOpen(false)} onSelect={(c) => { setLast(c.label); setOpen(false) }} /></Column>
            : <Button variant="secondary" onClick={() => setOpen(true)}>Open command palette</Button>}
        </motion.div>
      </AnimatePresence>
      {last && !open && <Muted>Ran {last}, simulated</Muted>}
    </Center>
  )
}

function OtpDemo() {
  const [code, setCode] = useState('')
  return (
    <Center>
      <OtpInput label="Verification code" value={code} onChange={setCode} description="Any six digits work in this demo." />
      <Muted>{code.length === 6 ? 'Code complete' : `${6 - code.length} digits to go`}</Muted>
    </Center>
  )
}

const note = (id: string, name: string, title: string, description: string, time: string, read = false) => ({ id, title, description, time, read, actor: { name, photo: v2Avatar(name) } })

export const dataDemos: Record<string, ComponentType> = {
  'animated-counter': AnimatedCounterDemo,
  avatar: AvatarDemo,
  'avatar-group': AvatarGroupDemo,
  badge: BadgeDemo,
  card: CardDemo,
  'card-stack': CardStackDemo,
  carousel: CarouselDemo,
  'chat-thread': ChatThreadDemo,
  'code-block': CodeBlockDemo,
  'filter-toolbar': FilterToolbarDemo,
  'image-compare': ImageCompareDemo,
  'json-viewer': JsonViewerDemo,
  kbd: KbdDemo,
  'metric-card': MetricDemo,
  'plan-matrix': PlanDemo,
  'reorderable-list': ReorderDemo,
  'sortable-data-table': TableDemo,
  'status-dot': StatusDemo,
  timeline: TimelineDemo,
  'tree-table': TreeTableDemo,
  'tree-view': TreeDemo,
  'in-view-title': TitleDemo,
  'text-morph': MorphTextDemo,
  'text-reveal': RevealDemo,
  'text-shimmer': ShimmerDemo,
  'wave-text': WaveDemo,
  'slot-text': SlotDemo,
  'command-palette': PaletteDemo,
  'page-header': () => <PageHeader />,
  'notification-center': () => (
    <Center>
      <NotificationCenter notifications={[
        note('1', 'Emma Collins', 'Emma mentioned you', 'Can you check the pricing copy?', '2m ago'),
        note('2', 'Daniel Kim', 'Deploy finished', 'atlas-web is live on staging.', '18m ago'),
        note('3', 'Ava Mitchell', 'Ava requested a review', 'Checkout summary changes.', '1h ago'),
        note('4', 'Sofia Ramirez', 'Sofia shared a file', 'Brand guidelines.pdf', '3h ago', true),
      ]} />
      <Muted>Open the notifications</Muted>
    </Center>
  ),
  'signup-form': () => <SignupForm />,
  'login-centered': () => <LoginCentered />,
  'otp-input': OtpDemo,
  'plan-comparison': () => <PlanComparison />,
  'comparison-table': () => <ComparisonTableBlock />,
  'contact-section': () => <ContactSectionBlock />,
  'cta-section': () => <CtaSectionBlock />,
  'faq-section': () => <FaqSectionBlock />,
  'logo-marquee': () => <LogoMarquee />,
  'site-footer': () => <SiteFooterBlock />,
  'stats-band': () => <StatsBandBlock />,
  'empty-states': () => <EmptyStates />,
}
