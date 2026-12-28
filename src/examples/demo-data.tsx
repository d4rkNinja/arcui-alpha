/** Demos for the vendored data display, typography and block items. */
import { iconSize } from '../design-system/tokens/tokens'
import { useState, type ComponentType } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, Bookmark, CalendarDays, Check, Clock, Copy, FileText, Folder, ListFilter, Plane, Plus, RefreshCw, RotateCcw, Save, Search, Send, Share2, SquarePen, Sun, Trash2, TrendingUp, TriangleAlert, User, UserMinus, UserPlus, Users, Wallet, WifiOff, X } from 'lucide-react'
import { enter } from '../design-system/motion/presets'
import { Button } from '../components/actions/button/button'
import { AnimatedCounter } from '../components/data-display/animated-counter/animated-counter'
import { Avatar } from '../components/data-display/avatar/avatar'
import { AvatarGroup } from '../components/data-display/avatar-group/avatar-group'
import { Badge } from '../components/data-display/badge/badge'
import { Card } from '../components/data-display/card/card'
import { CardStack } from '../components/data-display/card-stack/card-stack'
import { Carousel } from '../components/data-display/carousel/carousel'
import { ChatThread, type ChatMessage } from '../components/data-display/chat-thread/chat-thread'
import { CodeBlock } from '../components/data-display/code-block/code-block'
import { FilterToolbar, type FilterChip } from '../components/data-display/filter-toolbar/filter-toolbar'
import { ImageCompare } from '../components/data-display/image-compare/image-compare'
import { JsonViewer } from '../components/data-display/json-viewer/json-viewer'
import { Kbd } from '../components/data-display/kbd/kbd'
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
import { WaveText, type WaveTextVariant } from '../components/typography/wave-text/wave-text'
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
import { art } from '../utilities/art'
import { Center, Column, Foot, Lines, Meta, Muted, Photo, Row, Surface, Title, Window } from './stage'
import s from './stage.module.css'
import d from './demo-data.module.css'
import stage from './stage.module.css'

const NOW = Date.UTC(2026, 2, 4, 12)
const HOUR = 3_600_000
const later = (ms = 900) => new Promise<void>((resolve) => setTimeout(resolve, ms))
const face = (name: string, size: 'sm' | 'md' = 'sm') => <Avatar name={name} src={v2Avatar(name)} size={size} />

function CounterDemo() {
  const [v, set] = useState(12840)
  return (
    <Center width="lg">
      <Window title="Response report" width="lg">
        <Meta><FileText size={iconSize.sm} aria-hidden="true" /> Sample survey · updated 4 minutes ago</Meta>
        <div className={d.reportHero}>
          <div className={d.counterPanel}>
            <span className={d.metricName}>Total responses</span>
            <span className={d.counterValue}><AnimatedCounter value={v} animateOnView /></span>
          </div>
          <dl className={d.reportFacts}>
            <div><dt>Completion</dt><dd>68%</dd></div>
            <div><dt>Today</dt><dd>240</dd></div>
            <div><dt>Target</dt><dd>18,000</dd></div>
          </dl>
        </div>
        <Lines count={2} />
        <Foot>
          <Button size="sm" onClick={() => set(v + 240)}><Plus size={iconSize.sm} aria-hidden="true" /> Add 240 responses</Button>
          <span data-push=""><Badge tone="info">Sample data</Badge></span>
        </Foot>
      </Window>
      <Muted>Sample analytics. Importing only changes this preview.</Muted>
    </Center>
  )
}

function AvatarDemo() {
  const reviewers = [
    { name: 'Emma Collins', role: 'Product design', note: 'Reviewing copy', status: 'online' as const, size: 'md' as const },
    { name: 'Marcus Johnson', role: 'Engineering', note: 'Offline until Monday', status: 'offline' as const, size: 'md' as const },
    { name: 'Ava Mitchell', role: 'Research', note: 'Away in interviews', status: 'away' as const, size: 'md' as const },
  ]
  return (
    <Center width="lg">
      <Window title="Launch reviewers" width="lg">
        <Meta><Users size={iconSize.sm} aria-hidden="true" /> Sample team directory · 4 reviewers</Meta>
        <div className={d.personFeature}>
          <Avatar name="Priya Shah" size="lg" status="busy" />
          <Title detail="Design lead · final approval">Priya Shah</Title>
          <Badge tone="warning">Busy</Badge>
        </div>
        <ul className={d.peopleList}>
          {reviewers.map((person) => (
            <li key={person.name}>
              <Avatar name={person.name} src={v2Avatar(person.name)} size={person.size} status={person.status} />
              <Title detail={person.role}>{person.name}</Title>
              <span>{person.note}</span>
            </li>
          ))}
          <li>
            <Avatar name="Design System" size="md" shape="square" />
            <Title detail="Shared team">Design system reviewers</Title>
            <span>12 members</span>
          </li>
        </ul>
        <Foot>
          <Muted>Approval is due Friday.</Muted>
          <span data-push=""><Button size="sm" variant="secondary">Manage reviewers</Button></span>
        </Foot>
      </Window>
      <Muted>Sample people. Presence is illustrative only.</Muted>
    </Center>
  )
}

const crew = ['Emma Collins', 'Marcus Johnson', 'Ava Mitchell', 'Sofia Ramirez', 'Daniel Kim', 'Jasmine Brooks', 'Nathan Cole', 'Diane Foster'].map((name) => ({ name, src: v2Avatar(name) }))
function AvatarGroupDemo() {
  const [n, setN] = useState(5)
  return (
    <Center width="lg">
      <Window title="Checkout flows v3" width="lg">
        <Meta><FileText size={iconSize.sm} aria-hidden="true" /> Design file · edited 12 minutes ago</Meta>
        <div className={d.sharePanel}>
          <div>
            <Title detail={`${n} of ${crew.length} reviewers can edit`}>Shared with the launch crew</Title>
            <p>Open the group to see everyone already inside the file.</p>
          </div>
          <AvatarGroup members={crew.slice(0, n)} size="md" expandable />
        </div>
        <Lines count={2} />
        <Foot>
          <Button size="sm" variant="secondary" disabled={n <= 1} onClick={() => setN(n - 1)}><UserMinus size={iconSize.sm} aria-hidden="true" /> Remove</Button>
          <Button size="sm" variant="secondary" disabled={n >= crew.length} onClick={() => setN(n + 1)}><UserPlus size={iconSize.sm} aria-hidden="true" /> Add reviewer</Button>
          <span data-push=""><Button size="sm"><Share2 size={iconSize.sm} aria-hidden="true" /> Share file</Button></span>
        </Foot>
      </Window>
      <Muted>Sample sharing controls. Nobody is invited from this preview.</Muted>
    </Center>
  )
}

function BadgeDemo() {
  const [variant, setVariant] = useState('soft')
  const [tags, setTags] = useState(['Design'])
  const v = variant as 'soft' | 'outline'
  const issues = [
    { id: 'CHK-136', title: 'Add edit links to the review step', owner: 'Emma Collins', status: 'In review', tone: 'info' as const, icon: <Clock size={iconSize.xs} aria-hidden="true" /> },
    { id: 'CHK-135', title: 'Wallet sheet opens twice after retry', owner: 'Marcus Johnson', status: 'Pending', tone: 'warning' as const, icon: <TriangleAlert size={iconSize.xs} aria-hidden="true" /> },
    { id: 'CHK-131', title: 'Show delivery estimates before payment', owner: 'Ava Mitchell', status: 'Draft', tone: 'neutral' as const, icon: <SquarePen size={iconSize.xs} aria-hidden="true" /> },
    { id: 'CHK-127', title: 'Preselect the last used card', owner: 'Daniel Kim', status: 'Done', tone: 'success' as const, icon: <Check size={iconSize.xs} aria-hidden="true" /> },
  ]
  return (
    <Center width="xl">
      <Window title="Release triage" width="xl">
        <div className={d.toolbarLine}>
          <Meta><ListFilter size={iconSize.sm} aria-hidden="true" /> 4 sample issues · checkout launch</Meta>
          <SegmentedControl label="Badge style" value={variant} onValueChange={setVariant} options={[{ value: 'soft', label: 'Soft' }, { value: 'outline', label: 'Outline' }]} />
        </div>
        <ul className={d.issueList}>
          {issues.map((issue) => (
            <li key={issue.id}>
              <div className={d.issueCopy}><strong>{issue.title}</strong><span>{issue.id} · {issue.owner}</span></div>
              <Badge variant={v} tone={issue.tone} icon={issue.icon}>{issue.status}</Badge>
            </li>
          ))}
        </ul>
        <Foot>
          <span className={d.filterText}>Active label</span>
          {tags.map((t) => <Badge key={t} variant={v} tone="info" removeLabel={`Remove ${t}`} onRemove={() => setTags(tags.filter((x) => x !== t))}>{t}</Badge>)}
          {tags.length < 1 && <Button size="sm" variant="ghost" onClick={() => setTags(['Design'])}>Restore label</Button>}
          <span data-push=""><Badge variant={v} tone="info">12 open</Badge></span>
        </Foot>
      </Window>
      <Muted>Sample triage. Removing the label affects only this preview.</Muted>
    </Center>
  )
}

function CardDemo() {
  const [saved, setSaved] = useState(false)
  return (
    <Center width="xl">
      <Window title="Collection results" width="xl">
        <Row between>
          <Meta><Search size={iconSize.sm} aria-hidden="true" /> 18 sample pieces · lobby suite</Meta>
          <Badge tone="info">Quick look</Badge>
        </Row>
        <div className={d.cardScene}>
          <Card
            title="Lobby lounge"
            description="Cobalt velvet, chrome and walnut."
            media={<div className={d.media}><Photo src={art.chair} alt="Blue velvet lounge chair" /></div>}
            avatar={face('Sofia Ramirez')}
            meta="Sofia Ramirez"
            details={<p>Cobalt velvet over a walnut frame, with a chrome side table. Sample content for the quick look.</p>}
            status={saved ? 'Saved just now' : '2 hours ago'}
            action={<Button size="sm" aria-pressed={saved} onClick={() => setSaved(!saved)}><Bookmark size={iconSize.sm} aria-hidden="true" /> {saved ? 'Saved' : 'Save'}</Button>}
          />
          <aside className={d.cardNotes} aria-label="Curator notes">
            <Title detail="Sofia Ramirez">Curator note</Title>
            <Lines count={4} />
            <div className={d.noteFact}><strong>Palette</strong><span>Cobalt, walnut, chrome</span></div>
            <div className={d.noteFact}><strong>Placement</strong><span>North lounge wall</span></div>
          </aside>
        </div>
        <Foot>
          <Muted>Result 2 of 18 in this sample collection.</Muted>
          <span data-push=""><Button size="sm" variant="ghost">Next result <ArrowRight size={iconSize.sm} data-nudge="" aria-hidden="true" /></Button></span>
        </Foot>
      </Window>
      <Muted>Sample collection. Saving stays inside this preview.</Muted>
    </Center>
  )
}

const trips = [
  { id: 'LIS', city: 'Lisbon', country: 'Portugal', dates: '14–17 Oct', flight: '3h 35m direct from Berlin', weather: '22° and mostly sunny', price: 'From €780 per person' },
  { id: 'NAP', city: 'Naples', country: 'Italy', dates: '2 to 6 Nov', flight: '2h 05m direct from Berlin', weather: '19° with sea breeze', price: 'From €640 per person' },
  { id: 'INN', city: 'Innsbruck', country: 'Austria', dates: '9 to 12 Dec', flight: '1h 20m direct from Berlin', weather: '2° and snow', price: 'From €520 per person' },
]
function CardStackDemo() {
  const [last, setLast] = useState('Drag a card, use the arrow keys, or choose an action.')
  return (
    <Center width="lg">
      <Window title="Trip shortlist" width="lg">
        <Row between>
          <Meta><Plane size={iconSize.sm} aria-hidden="true" /> 3 sample destinations · team offsite</Meta>
          <Badge tone="info">Round 1</Badge>
        </Row>
        <CardStack
          label="Trips"
          items={trips}
          getKey={(t) => t.id}
          getLabel={(t) => t.city}
          labels={{ left: 'Skip', right: 'Shortlist' }}
          onDecide={(t, decision) => setLast(`${t.city} ${decision === 'right' ? 'shortlisted' : 'skipped'}, simulated`)}
          onUndo={(t) => setLast(`${t.city} is back in the deck`)}
          onReset={() => setLast('The sample deck was restored')}
          renderCard={(t) => (
            <div className={d.deck}>
              <Row between><Badge tone="info">{t.id}</Badge><Muted>{t.dates}</Muted></Row>
              <div className={d.deckTitle}><Title detail={t.country}>{t.city}</Title></div>
              <ul className={d.facts}>
                <li className={d.fact}><Plane size={iconSize.sm} aria-hidden="true" />{t.flight}</li>
                <li className={d.fact}><Sun size={iconSize.sm} aria-hidden="true" />{t.weather}</li>
                <li className={d.fact}><Wallet size={iconSize.sm} aria-hidden="true" />{t.price}</li>
              </ul>
            </div>
          )}
        />
        <Foot>
          <Muted>{last}</Muted>
          <span data-push=""><Badge>Sample trips</Badge></span>
        </Foot>
      </Window>
    </Center>
  )
}

const products = [['Writing desk', '$920', 'Solid ash', art.desk], ['Opal table lamp', '$640', 'Dimmable glass', art.lamp], ['Wool throw', '$180', 'Saffron weave', art.throw], ['Stoneware vase', '$240', 'Cobalt glaze', art.vase], ['Velvet lounge chair', '$1,480', 'Cobalt fabric', art.chair]] as const
function CarouselDemo() {
  return (
    <Center width="xl">
      <Window title="Autumn catalogue" width="xl">
        <Row between>
          <Meta><FileText size={iconSize.sm} aria-hidden="true" /> Featured furniture · sample products</Meta>
          <Badge tone="info">5 pieces</Badge>
        </Row>
        <Carousel label="Featured products" slideSize="min(38cqw, calc(var(--unit) * 64))" defaultIndex={1} interval={3600}>
          {products.map(([name, price, note, src]) => (
            <figure key={name} className={d.slide}>
              <div className={d.slideArt}><Photo src={src} alt={name} /></div>
              <figcaption className={d.caption}>
                <div className={d.slideHead}><strong>{name}</strong><span>{price}</span></div>
                <span className={d.slideNote}>{note}</span>
              </figcaption>
            </figure>
          ))}
        </Carousel>
        <Foot>
          <Muted>Drag, swipe, use the arrows, or start rotation from the carousel controls.</Muted>
          <span data-push=""><Button size="sm" variant="ghost">View catalogue <ArrowRight size={iconSize.sm} data-nudge="" aria-hidden="true" /></Button></span>
        </Foot>
      </Window>
      <Muted>Sample catalogue. Rotation starts only after pressing play.</Muted>
    </Center>
  )
}

const chatStart: ChatMessage[] = [
  { id: '1', authorId: 'chloe', text: 'All 48,210 rows came through. Thank you both!', createdAt: NOW - HOUR },
  { id: '2', authorId: 'chloe', createdAt: NOW - HOUR + 30_000, attachments: [{ id: 'a', name: 'sunrise.png', kind: 'image', url: art.mountains, width: 320, height: 320, alt: 'Sunrise over mountains' }] },
  { id: '3', authorId: 'chloe', text: 'Sunrise at the offsite', createdAt: NOW - HOUR + 60_000, reactions: [{ emoji: '❤️', count: 1 }] },
  { id: '4', authorId: 'me', text: 'Glad it worked. Enjoy the view!', createdAt: NOW - 60_000, status: 'read' },
]
function ChatDemo() {
  const [messages, setMessages] = useState(chatStart)
  const [typing, setTyping] = useState<string[]>([])
  return (
    <Column width="xl" style={{ maxWidth: 'calc(var(--unit) * 140)' }}>
      <div className={d.chat}>
        <div className={d.chatHead}>
          <AvatarGroup size="sm" members={[{ name: 'Chloe Nguyen', src: v2Avatar('Chloe Nguyen') }, { name: 'Daniel Kim', src: v2Avatar('Daniel Kim') }]} />
          <Title detail="Chloe Nguyen, Daniel Kim">CSV export limit</Title>
          <WifiOff size={iconSize.md} aria-label="Offline, replies are simulated" role="img" />
        </div>
        <div className={d.chatBody}>
          <ChatThread
            currentUserId="me"
            participants={[{ id: 'me', name: 'You', avatar: v2Avatar('Emma Collins') }, { id: 'chloe', name: 'Chloe', avatar: v2Avatar('Chloe Nguyen') }]}
            messages={messages}
            typing={typing}
            readBy={{ chloe: '4' }}
            placeholder="Reply to Chloe"
          onReact={(id, emoji) => setMessages((all) => all.map((m) => {
            if (m.id !== id) return m
            const rs = m.reactions ?? []
            const hit = rs.find((r) => r.emoji === emoji)
            return { ...m, reactions: hit ? rs.map((r) => (r === hit ? { ...r, mine: !r.mine, count: r.count + (r.mine ? -1 : 1) } : r)).filter((r) => r.count > 0) : [...rs, { emoji, count: 1, mine: true }] }
          }))}
          onSend={(draft) => {
            setMessages((all) => [...all, { id: `me-${all.length}`, authorId: 'me', text: draft.text, createdAt: NOW + all.length * 1000, status: 'sent' }])
            setTyping(['chloe'])
            void later(1800).then(() => {
              setTyping([])
              setMessages((all) => [...all, { id: `c-${all.length}`, authorId: 'chloe', text: 'Got it. This reply is simulated.', createdAt: NOW + all.length * 1000 }])
            })
          }}
        />
        </div>
      </div>
    </Column>
  )
}

const snippet = `<Button variant="secondary">
  Review changes
</Button>`

const filterFields = [
  { id: 'status', label: 'Status', options: ['Open', 'In review', 'Done'] },
  { id: 'owner', label: 'Owner', options: ['Emma Collins', 'Ava Mitchell', 'Daniel Kim'] },
  { id: 'label', label: 'Label', options: ['Bug', 'Design', 'Docs'] },
]
const startFilters: FilterChip[] = [{ id: 'status', label: 'Status', value: 'In review' }, { id: 'owner', label: 'Owner', value: 'Emma Collins' }]
const filterIssues = [
  { title: 'Add edit links to the review step', status: 'In review', owner: 'Emma Collins', label: 'Design' },
  { title: 'Show delivery estimates before payment', status: 'In review', owner: 'Emma Collins', label: 'Docs' },
  { title: 'Wallet sheet opens twice after retry', status: 'Open', owner: 'Daniel Kim', label: 'Bug' },
  { title: 'Preselect the last used card', status: 'Done', owner: 'Ava Mitchell', label: 'Design' },
  { title: 'Saved card list clips the expiry date', status: 'Open', owner: 'Emma Collins', label: 'Bug' },
]
function FilterDemo() {
  const [filters, set] = useState(startFilters)
  const shown = filterIssues.filter((issue) => filters.every((f) => issue[f.id as keyof typeof issue] === f.value))
  return (
    <Surface width="xl" style={{ maxWidth: 'calc(var(--unit) * 180)' }}>
      <Title detail={`${shown.length} of ${filterIssues.length} sample issues`}>Checkout issues</Title>
      <FilterToolbar filters={filters} onRemove={(id) => set((f) => f.filter((x) => x.id !== id))} onClearAll={() => set([])} addFilter={{ fields: filterFields, onAdd: (chip) => set((f) => [...f.filter((x) => x.id !== chip.id), chip]) }} />
      <ul className={stage.list}>
        {shown.map((issue) => <li key={issue.title} className={stage.item}><span>{issue.title}</span><span>{issue.status}</span></li>)}
      </ul>
      {!shown.length && <Muted>No sample issue matches these filters.</Muted>}
    </Surface>
  )
}

function CompareDemo() {
  const [orientation, setOrientation] = useState<'horizontal' | 'vertical'>('horizontal')
  const [position, setPosition] = useState(50)
  return (
    <Center>
      <Column width="xl" style={{ maxWidth: 'calc(var(--unit) * 135)' }}><ImageCompare orientation={orientation} position={position} onPositionChange={setPosition} before={<Photo src={art.stone} alt="Coast before colour grading" />} after={<Photo src={art.coast} alt="Coast after colour grading" />} /></Column>
      <Row>
        <SegmentedControl label="Orientation" value={orientation} onValueChange={(v) => setOrientation(v as 'vertical')} options={[{ value: 'horizontal', label: 'Horizontal' }, { value: 'vertical', label: 'Vertical' }]} />
        <Button size="sm" variant="secondary" aria-label="Reset divider" onClick={() => setPosition(50)}><RotateCcw size={iconSize.sm} /></Button>
      </Row>
    </Center>
  )
}

const order = {
  id: 'ord_8Kd2Q7', object: 'order', status: 'fulfilled', livemode: false, created: 1757851200, currency: 'usd', amount_total: 48600,
  customer: { id: 'cus_19', name: 'Priya Shah', email: 'priya@example.com', country: 'GB', tier: 'standard' },
  items: [{ sku: 'lamp-01', quantity: 1 }, { sku: 'throw-04', quantity: 2 }, { sku: 'vase-02', quantity: 1 }],
  shipping: { carrier: 'DHL', service: 'express', tracking: 'JD0146', eta: '2026-09-12' },
  discount: null,
  tax: 3600,
  refunded: false,
}

function JsonDemo() {
  return (
    <Column width="xl" style={{ maxWidth: 'calc(var(--unit) * 163)' }}>
      <div className={d.apiHead}>
        <Row><Badge tone="info">GET</Badge><span className={d.mono}>/orders/ord_8Kd2Q7</span></Row>
        <Row><Badge tone="success">200 OK</Badge><span className={d.mono}>84 ms</span></Row>
      </div>
      <JsonViewer rootName="order" data={order} defaultExpandDepth={1} maxHeight={360} />
      <Muted>Search for <code className={d.mono}>refund</code></Muted>
    </Column>
  )
}

function KbdDemo() {
  const [platform, setPlatform] = useState<'mac' | 'pc'>('pc')
  const [last, setLast] = useState('Simulated draft actions')
  return (
    <Column width="lg" style={{ maxWidth: 'calc(var(--unit) * 110)' }}>
      <Row between><Muted>Shortcuts</Muted><SegmentedControl label="Platform" value={platform} onValueChange={(v) => setPlatform(v as 'mac')} options={[{ value: 'mac', label: 'macOS' }, { value: 'pc', label: 'Windows' }]} /></Row>
      <Surface width="lg" style={{ padding: 'var(--space-2) 0', gap: 0 }}>
        <div className={d.shortcut}><strong>Quarterly update</strong><span><Badge size="sm">Draft</Badge></span></div>
        <ul className={d.shortcutList}>
          {([['Save draft', 'mod+s', <Save key="i" size={iconSize.md} />], ['Duplicate', 'mod+d', <Copy key="i" size={iconSize.md} />], ['Send to team', 'mod+enter', <Send key="i" size={iconSize.md} />], ['Discard changes', 'mod+backspace', <Trash2 key="i" size={iconSize.md} />]] as const).map(([label, keys, icon]) => (
            <li key={label} className={`${d.shortcut} ${label === 'Discard changes' ? d.danger : ''}`}>{icon}<span>{label}</span><span><Kbd keys={keys} platform={platform} listen onTrigger={(e) => { e.preventDefault(); setLast(`${label}, simulated`) }} /></span></li>
          ))}
        </ul>
      </Surface>
      <p className={s.muted} style={{ textAlign: 'center' }}>{last}</p>
    </Column>
  )
}

function MetricDemo() {
  const data = {
    '7': { value: 2486, change: '+18.4%', trend: [2100, 2180, 2050, 2240, 2310, 2405, 2486], labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] },
    '30': { value: 9120, change: '+6.2%', trend: [8590, 8710, 8480, 8820, 8960, 9120], labels: ['Week 1', 'Week 2', 'Week 3', 'Week 4', 'Week 5', 'Today'] },
    '90': { value: 24310, change: '+31.7%', trend: [18460, 19200, 21040, 20380, 22900, 24310], labels: ['Oct', 'Early Nov', 'Late Nov', 'Dec', 'Jan', 'Feb'] },
  }
  const [range, setRange] = useState<keyof typeof data>('7')
  const current = data[range]
  return (
    <Center width="md">
      <Column width="md" style={{ maxWidth: 'calc(var(--unit) * 74.5)' }}><MetricCard label="Weekly active users" value={current.value} change={current.change} context={`Sample data, last ${range} days`} trend={current.trend} trendLabels={current.labels} goal={30000} /></Column>
      <SegmentedControl label="Period" value={range} onValueChange={(v) => setRange(v as keyof typeof data)} options={[{ value: '7', label: '7D' }, { value: '30', label: '30D' }, { value: '90', label: '90D' }]} />
    </Center>
  )
}

const sprintPlan: ReorderableItem[] = [
  { id: '1', title: 'Clarify onboarding', detail: 'Product brief' },
  { id: '2', title: 'Review empty states', detail: 'Design system' },
  { id: '3', title: 'Ship the update', detail: 'Release checklist' },
  { id: '4', title: 'Record the walkthrough', detail: 'Help center' },
]
function ReorderDemo() {
  const [items, set] = useState(sprintPlan)
  const moved = items.filter((item, i) => sprintPlan[i].id !== item.id).length
  return (
    <Center width="lg">
      <Window title="This week, in order" width="lg">
        <Meta><ListFilter size={iconSize.sm} aria-hidden="true" /> Sample plan · drag a row or use its arrows</Meta>
        <ReorderableList items={items} onReorder={set} />
        <Foot>
          <Muted>{moved ? `Next up: ${items[0].title}` : 'Matches the agreed order.'}</Muted>
          <span data-push=""><Button size="sm" variant="ghost" disabled={!moved} onClick={() => set(sprintPlan)}><RotateCcw size={iconSize.sm} /> Reset order</Button></span>
        </Foot>
      </Window>
    </Center>
  )
}

type Project = { name: string; owner: string; status: string; due: string; order: number; score: number } & Record<string, unknown>
const tableRows: Project[] = [
  { name: 'Docs refresh', owner: 'Marcus Johnson', status: 'Done', due: 'Sep 18', order: 1, score: 97 },
  { name: 'Aurora redesign', owner: 'Emma Collins', status: 'In review', due: 'Oct 2', order: 3, score: 92 },
  { name: 'Billing migration', owner: 'Noah Williams', status: 'On track', due: 'Oct 14', order: 4, score: 86 },
  { name: 'Mobile setup', owner: 'Daniel Kim', status: 'On track', due: 'Nov 6', order: 5, score: 78 },
  { name: 'Cinder analytics', owner: 'Jasmine Brooks', status: 'At risk', due: 'Sep 28', order: 2, score: 64 },
]
const tone: Record<string, 'neutral' | 'info' | 'success' | 'warning'> = { Done: 'neutral', 'In review': 'info', 'On track': 'success', 'At risk': 'warning' }

const presence = [
  { name: 'Emma Collins', role: 'Reviewing checkout copy', status: 'online' },
  { name: 'Daniel Kim', role: 'In a pairing session', status: 'busy' },
  { name: 'Ava Mitchell', role: 'Back at 2 pm', status: 'away' },
  { name: 'Marcus Johnson', role: 'Offline since yesterday', status: 'offline' },
]
function StatusDemo() {
  const [status, setStatus] = useState('online')
  const around = presence.filter((person) => person.status === 'online').length + (status === 'online' ? 1 : 0)
  return (
    <Center width="lg">
      <Window title="Studio presence" width="lg">
        <div className={d.you}>
          <Avatar name="Chloe Nguyen" src={v2Avatar('Chloe Nguyen')} status={status === 'online' ? 'online' : status === 'offline' ? 'offline' : undefined} />
          <div className={d.youText}><Title>Chloe Nguyen (you)</Title><StatusDot status={status} showLabel announce /></div>
        </div>
        <SegmentedControl label="Your status" fullWidth value={status} onValueChange={setStatus} options={['online', 'away', 'busy', 'offline'].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }))} />
        <ul className={d.peopleList}>
          {presence.map((person) => (
            <li key={person.name}><div>{face(person.name)}</div><Title detail={person.role}>{person.name}</Title><span><StatusDot status={person.status} showLabel /></span></li>
          ))}
        </ul>
        <Muted>{around} available now. Sample team.</Muted>
      </Window>
    </Center>
  )
}

const event = (id: string, actor: string, title: string, hours: number, meta: string): TimelineEvent => ({ id, actor, title, meta, at: NOW - hours * HOUR, avatar: v2Avatar(actor), detail: `${title} in this sample project.` })
const updates = [['Ava Mitchell', 'approved the new copy'], ['Daniel Kim', 'deployed to staging'], ['Sofia Ramirez', 'shared a prototype']]
function TimelineDemo() {
  const [events, setEvents] = useState([
    event('1', 'Emma Collins', 'merged checkout changes', 0.19, 'Pull request 482'),
    { id: '2', title: 'Staging deploy passed', meta: 'Build 1,284 · 4m 12s', detail: 'Build 1,284 finished in 4m 12s in this sample project.', at: NOW - HOUR, tone: 'success' as const, icon: <Check size={iconSize.md} /> },
    event('3', 'Ava Mitchell', 'commented on Billing settings', 2, 'Design review'),
    event('4', 'Marcus Johnson', 'requested an Apple Pay review', 5, 'Sprint 38'),
  ])
  const add = () => setEvents((all) => {
    const [actor, title] = updates[all.length % updates.length]
    return [event(`n${all.length}`, actor, title, 0, 'Just now'), ...all]
  })
  return (
    <Surface width="xl" style={{ maxWidth: 'calc(var(--unit) * 135)' }}>
      <Row between><Title>Checkout redesign</Title><Button size="sm" onClick={add}><Plus size={iconSize.sm} /> Add update</Button></Row>
      <Timeline label="Project activity" now={NOW} events={events} maxHeight={250} />
    </Surface>
  )
}

type Cost = { name: string; owner: string; resources: number; cost: number; region?: string }
type CostRow = { id: string; data: Cost; children?: CostRow[] }
const node = (id: string, name: string, owner: string, resources: number, cost: number, children?: CostRow[], region?: string): CostRow => ({ id, data: { name, owner, resources, cost, region }, ...(children ? { children } : {}) })
const budget: CostRow[] = [
  node('p', 'Platform', 'Nathan', 48, 4450, [
    node('gw', 'API gateway', 'Daniel', 16, 2150, [node('prod', 'api-prod', 'Daniel', 12, 1840, undefined, 'us-east-1'), node('stg', 'api-staging', 'Daniel', 4, 310, undefined, 'us-east-1')]),
    node('auth', 'Auth service', 'Olivia', 8, 1180, [node('auth-api', 'auth-api', 'Olivia', 5, 720), node('auth-sessions', 'auth-sessions', 'Olivia', 3, 460)]),
    node('ci', 'Build runners', 'Marcus', 24, 1120),
  ]),
  node('d', 'Data', 'Chloe', 21, 4150, [node('wh', 'Warehouse', 'Chloe', 9, 2900), node('etl', 'Pipelines', 'Chloe', 12, 1250)]),
  node('g', 'Growth', 'Ava', 7, 600, [node('camp', 'Campaigns', 'Ava', 4, 380), node('exp', 'Experiments', 'Ava', 3, 220)]),
  node('l', 'Legacy services', 'Nathan', 4, 635, [node('mail', 'Mail relay', 'Nathan', 3, 410), node('cron', 'Cron host', 'Nathan', 1, 225)]),
]
const leafCost = (rows: CostRow[]): Record<string, number> => Object.fromEntries(rows.flatMap((r) => (r.children ? Object.entries(leafCost(r.children)) : [[r.id, r.data.cost]])))
const leaves = leafCost(budget)
const defaultOpen = ['p', 'gw']

function TreeTableDemo() {
  const [expanded, setExpanded] = useState(defaultOpen)
  const [selected, setSelected] = useState<string[]>([])
  const total = selected.reduce((sum, id) => sum + (leaves[id] ?? 0), 0)
  return (
    <Column width="xl" style={{ maxWidth: 'calc(var(--unit) * 163)' }}>
      <TreeTable<Cost>
        label="Infrastructure spend"
        selectable
        expanded={expanded}
        onExpandedChange={setExpanded}
        selected={selected}
        onSelectedChange={setSelected}
        rows={budget}
        rowLabel={(x) => x.name}
        columns={[
          { id: 'name', header: 'Name', width: 'minmax(0, 2fr)', cell: (x) => <span className={d.nameCell}>{x.name}{x.region && <span className={s.muted}>{x.region}</span>}</span>, sortValue: (x) => x.name },
          { id: 'owner', header: 'Owner', hideBelow: 420, cell: (x) => <Row>{face(x.owner)}{x.owner}</Row>, sortValue: (x) => x.owner },
          { id: 'resources', header: 'Resources', align: 'end', cell: (x) => x.resources, sortValue: (x) => x.resources, hideBelow: 520 },
          { id: 'cost', header: 'Monthly', align: 'end', cell: (x) => `$${x.cost.toLocaleString('en-US')}`, sortValue: (x) => x.cost },
        ]}
      />
      <div className={d.treeFoot}>
        <Muted>{selected.length ? `${selected.length} selected, $${total.toLocaleString('en-US')} a month` : 'Select rows to total spend'}</Muted>
        <Row>
          <Button size="sm" variant="ghost" disabled={!selected.length} onClick={() => setSelected([])}><X size={iconSize.sm} /> Clear</Button>
          <Button size="sm" variant="ghost" onClick={() => { setSelected([]); setExpanded(defaultOpen) }}><RotateCcw size={iconSize.sm} /> Reset</Button>
        </Row>
      </div>
    </Column>
  )
}

const files = [
  { id: 'src', label: 'src', children: [
    { id: 'components', label: 'components', children: [{ id: 'btn', label: 'button.tsx', icon: <FileText size={iconSize.sm} /> }, { id: 'css', label: 'button.module.css', icon: <FileText size={iconSize.sm} /> }] },
    { id: 'page', label: 'page.tsx', icon: <FileText size={iconSize.sm} /> },
  ] },
  { id: 'readme', label: 'README.md', icon: <FileText size={iconSize.sm} /> },
]

const fileNotes: Record<string, { title: string; detail: string; lines: number }> = {
  src: { title: 'src', detail: 'Application source, 3 files', lines: 0 },
  components: { title: 'components', detail: 'Shared building blocks, 2 files', lines: 0 },
  btn: { title: 'button.tsx', detail: 'Edited 4 minutes ago by Emma Collins', lines: 118 },
  css: { title: 'button.module.css', detail: 'Edited yesterday by Daniel Kim', lines: 64 },
  page: { title: 'page.tsx', detail: 'Edited last week by Ava Mitchell', lines: 42 },
  readme: { title: 'README.md', detail: 'Edited Sep 2 by Marcus Johnson', lines: 27 },
}
function TreeDemo() {
  const [picked, setPicked] = useState('btn')
  const note = fileNotes[picked] ?? fileNotes.btn
  return (
    <Center width="xl">
      <Window title="Atlas web app" width="xl">
        <div className={d.explorer}>
          <TreeView nodes={files} defaultExpandedIds={['src', 'components']} onSelect={(node) => setPicked(node.id)} />
          <div className={d.inspector} aria-live="polite">
            <Title detail={note.detail}>{note.title}</Title>
            {note.lines > 0 ? <><Lines count={6} /><Muted>{note.lines} lines · sample file</Muted></> : <Muted>Open a file to preview it.</Muted>}
          </div>
        </div>
      </Window>
    </Center>
  )
}

const titles = ['Make progress visible', 'Small motions, clear causes', 'Built to be reused']
function TitleDemo() {
  const [variant, setVariant] = useState('blur')
  const [run, setRun] = useState(0)
  return (
    <Center width="xl">
      <Window title="Landing page, section two" width="xl">
        <div className={d.headline}>
          <InViewTitle key={`${variant}-${run}`} text={titles[run % titles.length]} variant={variant as InViewTitleVariant} />
          <p>The title arrives once, when the section scrolls into view. The body stays put so reading never waits.</p>
        </div>
        <Lines count={3} />
        <Foot>
          <SegmentedControl label="Reveal style" fullWidth value={variant} onValueChange={setVariant} options={[['blur', 'Blur'], ['word', 'Words'], ['line', 'Lines'], ['tracking', 'Tracking'], ['wipe', 'Wipe']].map(([value, label]) => ({ value, label }))} />
          <span data-push=""><Button size="sm" variant="secondary" onClick={() => setRun(run + 1)}><RefreshCw size={iconSize.sm} /> Replay</Button></span>
        </Foot>
      </Window>
    </Center>
  )
}

const publishSteps = [
  { status: 'Draft', action: 'Publish', note: 'Only you can see it.', icon: <Send size={iconSize.sm} /> },
  { status: 'Publishing', action: 'Finish publishing', note: 'Building the page.', icon: <Clock size={iconSize.sm} /> },
  { status: 'Published', action: 'Unpublish', note: 'Live for everyone in this sample.', icon: <Check size={iconSize.sm} /> },
]
function MorphTextDemo() {
  const [i, set] = useState(0)
  const step = publishSteps[i]
  return (
    <Center width="lg">
      <Window title="Release notes 4.0" width="lg">
        <div className={d.statusLine}>
          <span className={d.statusDot} data-step={i} aria-hidden="true" />
          <span className={d.statusWord}><TextMorph>{step.status}</TextMorph></span>
        </div>
        <Lines count={4} />
        <Foot>
          <Muted>{step.note}</Muted>
          <span data-push=""><Button size="sm" onClick={() => set((i + 1) % publishSteps.length)}>{step.icon}<TextMorph>{step.action}</TextMorph></Button></span>
        </Foot>
      </Window>
    </Center>
  )
}

function RevealDemo() {
  const lines = ['A little light before dawn', 'One system, every screen', 'Motion that explains']
  const [run, set] = useState(0)
  return (
    <Center width="lg">
      <Window title="Announcement preview" width="lg">
        <div className={d.headline}>
          <TextReveal key={run} text={lines[run % lines.length]} />
          <p>Sample announcement. The headline reveals once, then holds still.</p>
        </div>
        <Foot>
          <Muted>Headline {(run % lines.length) + 1} of {lines.length}</Muted>
          <span data-push=""><Button size="sm" variant="secondary" onClick={() => set(run + 1)}><RefreshCw size={iconSize.sm} /> Replay</Button></span>
        </Foot>
      </Window>
    </Center>
  )
}

function ShimmerDemo() {
  const [active, set] = useState(true)
  return (
    <Center width="lg">
      <Window title="Weekly research notes" width="lg">
        <div className={d.statusLine}><TextShimmer active={active}>{active ? 'Generating summary' : 'Summary ready'}</TextShimmer></div>
        {active ? <Lines count={3} /> : (
          <ul className={d.points}>
            <li>Checkout drop-off fell after the address step was merged.</li>
            <li>Two interviews asked for saved views before anything else.</li>
            <li>The empty cart illustration is still missing.</li>
          </ul>
        )}
        <Foot>
          <Muted>Sample summary. No model runs here.</Muted>
          <span data-push=""><Button size="sm" variant={active ? 'primary' : 'secondary'} onClick={() => set(!active)}>{active ? 'Finish' : 'Start again'}</Button></span>
        </Foot>
      </Window>
    </Center>
  )
}

function WaveDemo() {
  const [variant, setVariant] = useState('wave')
  return (
    <Center width="lg">
      <Window title="Inbox" width="lg">
        <div className={d.headline}>
          <WaveText key={variant} as="p" className={s.big} text="All caught up" variant={variant as WaveTextVariant} />
          <p>Nothing is waiting on you. Hover the words to send a ripple through them.</p>
        </div>
        <Foot>
          <SegmentedControl label="Wave style" value={variant} onValueChange={setVariant} options={['wave', 'bounce', 'scatter'].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }))} />
        </Foot>
      </Window>
    </Center>
  )
}

const revenue = { today: 4210, week: 31904, month: 128460, year: 1462900 }
function SlotDemo() {
  const [range, setRange] = useState<keyof typeof revenue>('week')
  return (
    <Surface style={{ maxWidth: 'calc(var(--unit) * 104)' }}>
      <Row between><Row><TrendingUp size={iconSize.md} className={d.accentIcon} aria-hidden="true" /><Muted>Revenue</Muted></Row><Badge tone="success">+12.4%</Badge></Row>
      <div className={s.big} style={{ textAlign: 'start', fontSize: 'var(--text-4xl)' }}><SlotText value={revenue[range]} format={(n) => `$${Math.round(n).toLocaleString('en-US')}`} announce /></div>
      <SegmentedControl label="Period" fullWidth value={range} onValueChange={(v) => setRange(v as 'week')} options={[{ value: 'today', label: 'Today' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'year', label: 'Year' }]} />
    </Surface>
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
  'animated-counter': CounterDemo,
  avatar: AvatarDemo,
  'avatar-group': AvatarGroupDemo,
  badge: BadgeDemo,
  card: CardDemo,
  'card-stack': CardStackDemo,
  carousel: CarouselDemo,
  'chat-thread': ChatDemo,
  'code-block': () => <Column width="xl" style={{ maxWidth: 'calc(var(--unit) * 140)' }}><CodeBlock code={snippet} filename="button.tsx" language="tsx" lineNumbers highlightLines={[2]} /></Column>,
  'filter-toolbar': FilterDemo,
  'image-compare': CompareDemo,
  'json-viewer': JsonDemo,
  kbd: KbdDemo,
  'metric-card': MetricDemo,
  'plan-matrix': () => (
    <Surface width="xl" style={{ maxWidth: 'calc(var(--unit) * 163)', padding: 'var(--space-5)' }}>
      <PlanMatrix
        defaultPlan="team"
        plans={[{ id: 'free', name: 'Free', price: '$0' }, { id: 'team', name: 'Team', price: '$12 per seat', featured: true }, { id: 'business', name: 'Business', price: '$24 per seat' }]}
        groups={[
          { id: 'planning', label: 'Planning', defaultOpen: true, rows: [
            { label: 'Projects', values: { free: '3', team: 'Unlimited', business: 'Unlimited' } },
            { label: 'Board, list, and timeline views', values: { free: true, team: true, business: true } },
            { label: 'Dependencies', hint: 'Shift dates when a task slips', values: { free: false, team: true, business: true } },
            { label: 'Workload view', values: { free: false, team: true, business: true } },
          ] },
          { id: 'collab', label: 'Collaboration', defaultOpen: true, rows: [
            { label: 'Guests', values: { free: '2', team: '20', business: 'Unlimited' } },
            { label: 'Comments and mentions', values: { free: true, team: true, business: true } },
            { label: 'Approvals', values: { free: false, team: false, business: true } },
          ] },
          { id: 'security', label: 'Security and admin', defaultOpen: true, rows: [
            { label: 'Two-factor sign-in', values: { free: true, team: true, business: true } },
            { label: 'SAML single sign-on', values: { free: false, team: false, business: true } },
            { label: 'Audit log', values: { free: false, team: '30 days', business: '1 year' } },
          ] },
        ]}
      />
    </Surface>
  ),
  'reorderable-list': ReorderDemo,
  'sortable-data-table': () => (
    <Column width="xl" style={{ maxWidth: 'calc(var(--unit) * 163)' }}>
      <SortableDataTable<Project>
        caption="Projects"
        selectable
        itemName={{ one: 'project', other: 'projects' }}
          bulkActions={(keys) => <Button size="sm" variant="secondary" onClick={() => void navigator.clipboard?.writeText(keys.join('\n'))}><Copy size={iconSize.sm} /> Copy names</Button>}
        rowKey={(r) => r.name}
        rows={tableRows}
        defaultSort={{ key: 'score', direction: 'desc' }}
        columns={[
          { key: 'name', label: 'Project', sortable: true, width: '24%' },
          { key: 'owner', label: 'Owner', sortable: true, width: '28%', render: (v) => <Row>{face(String(v))}{String(v)}</Row> },
          { key: 'status', label: 'Status', sortable: true, width: '19%', render: (v) => <Badge tone={tone[String(v)]}>{String(v)}</Badge> },
          { key: 'order', label: 'Due', sortable: true, numeric: false, width: '14%', render: (_, r) => <span className={d.dueCell}>{r.due}</span> },
          { key: 'score', label: 'Score', sortable: true, numeric: true, width: '15%' },
        ]}
      />
    </Column>
  ),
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
