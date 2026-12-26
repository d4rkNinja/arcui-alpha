import { useState, type ComponentType } from 'react'
import { AnimatedCounter } from '../components/data-display/animated-counter/animated-counter'
import { Avatar } from '../components/data-display/avatar/avatar'
import { AvatarGroup } from '../components/data-display/avatar-group/avatar-group'
import { Badge } from '../components/data-display/badge/badge'
import { Card } from '../components/data-display/card/card'
import { CardStack } from '../components/data-display/card-stack/card-stack'
import { Carousel } from '../components/data-display/carousel/carousel'
import { ChatThread } from '../components/data-display/chat-thread/chat-thread'
import { CodeBlock } from '../components/data-display/code-block/code-block'
import { FilterToolbar } from '../components/data-display/filter-toolbar/filter-toolbar'
import { ImageCompare } from '../components/data-display/image-compare/image-compare'
import { JsonViewer } from '../components/data-display/json-viewer/json-viewer'
import { Kbd } from '../components/data-display/kbd/kbd'
import { MetricCard } from '../components/data-display/metric-card/metric-card'
import { PlanMatrix } from '../components/data-display/plan-matrix/plan-matrix'
import { ReorderableList } from '../components/data-display/reorderable-list/reorderable-list'
import { SortableDataTable } from '../components/data-display/sortable-data-table/sortable-data-table'
import { StatusDot } from '../components/data-display/status-dot/status-dot'
import { Timeline } from '../components/data-display/timeline/timeline'
import { TreeTable } from '../components/data-display/tree-table/tree-table'
import { TreeView } from '../components/data-display/tree-view/tree-view'
import { ActivityHeatmap } from '../components/charts/activity-heatmap/activity-heatmap'
import { BarChart } from '../components/charts/bar-chart/bar-chart'
import { BrushChart } from '../components/charts/brush-chart/brush-chart'
import { DonutChart } from '../components/charts/donut-chart/donut-chart'
import { Gauge } from '../components/charts/gauge/gauge'
import { LineChart } from '../components/charts/line-chart/line-chart'
import { Ridgeline } from '../components/charts/ridgeline/ridgeline'
import { SlopeChart } from '../components/charts/slope-chart/slope-chart'
import { Sparkline } from '../components/charts/sparkline/sparkline'
import { Streamgraph } from '../components/charts/streamgraph/streamgraph'
import { Treemap } from '../components/charts/treemap/treemap'
import { WaffleChart } from '../components/charts/waffle-chart/waffle-chart'
import { InViewTitle } from '../components/typography/in-view-title/in-view-title'
import { TextMorph } from '../components/typography/text-morph/text-morph'
import { TextReveal } from '../components/typography/text-reveal/text-reveal'
import { TextShimmer } from '../components/typography/text-shimmer/text-shimmer'
import { WaveText } from '../components/typography/wave-text/wave-text'
import { SlotText } from '../components/special/slot-text/slot-text'
import { Button } from '../components/actions/button/button'
import { CommandPalette } from '../blocks/navigation/command-palette/command-palette'
import { PageHeader } from '../blocks/navigation/page-header/page-header'
import { NotificationCenter } from '../blocks/settings/notification-center/notification-center'
import { SignupForm } from '../blocks/authentication/signup-form/signup-form'
import { LoginCentered } from '../blocks/authentication/login-centered/login-centered'
import { OtpInput } from '../blocks/authentication/otp-input/otp-input'
import { PlanComparison } from '../blocks/ecommerce/plan-comparison/plan-comparison'
import { ComparisonTable } from '../blocks/marketing/comparison-table/comparison-table'
import { ContactSection } from '../blocks/marketing/contact-section/contact-section'
import { CtaSection } from '../blocks/marketing/cta-section/cta-section'
import { FaqSection } from '../blocks/marketing/faq-section/faq-section'
import { LogoMarquee } from '../blocks/marketing/logo-marquee/logo-marquee'
import { SiteFooter } from '../blocks/marketing/site-footer/site-footer'
import { StatsBand } from '../blocks/marketing/stats-band/stats-band'
import { EmptyStates } from '../blocks/onboarding/empty-states/empty-states'

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun']
const points = months.map((m, i) => ({ key: m, label: m, value: 20 + i * 9 + (i % 2) * 6 }))
const multi = months.map((m, i) => ({ key: m, label: m, values: { web: 20 + i * 6, app: 10 + i * 4 } }))
const series = [{ key: 'web', label: 'Web' }, { key: 'app', label: 'App' }]
const parts = [{ key: 'a', label: 'Direct', value: 45 }, { key: 'b', label: 'Partner', value: 35 }, { key: 'c', label: 'Other', value: 20 }]
const NOW = Date.UTC(2026, 2, 4, 12)
const block = (color: string, label: string) => <div style={{ background: color, height: '10rem', display: 'grid', placeItems: 'center' }}>{label}</div>

export const dataDemos: Record<string, ComponentType> = {
  'animated-counter': function Demo() {
    const [v, set] = useState(1250)
    return (<><AnimatedCounter value={v} label="Orders" /> <Button size="sm" variant="secondary" onClick={() => set(v + 137)}>Add orders</Button></>)
  },
  avatar: () => <Avatar name="Ana Ruiz" status="online" />,
  'avatar-group': () => <AvatarGroup members={[{ name: 'Ana Ruiz' }, { name: 'Marc Bell' }, { name: 'Ines Okafor' }]} />,
  badge: () => <Badge tone="success" dot>Active</Badge>,
  card: () => <Card title="Project Atlas">Design system rollout.</Card>,
  'card-stack': () => <CardStack items={['Draft one', 'Draft two', 'Draft three']} getKey={(x) => x} getLabel={(x) => x} renderCard={(x) => <Card title={x}>Review this draft.</Card>} />,
  carousel: () => <Carousel label="Highlights">{[block('var(--accent-subtle)', 'One'), block('var(--surface-muted)', 'Two'), block('var(--accent-subtle)', 'Three')]}</Carousel>,
  'chat-thread': () => <ChatThread currentUserId="me" participants={[{ id: 'me', name: 'You' }, { id: 'ana', name: 'Ana' }]} defaultMessages={[{ id: '1', authorId: 'ana', text: 'Shipping today?', createdAt: NOW }]} />,
  'code-block': () => <CodeBlock code={'const theme = { accent: "blue" }'} language="ts" />,
  'filter-toolbar': function Demo() {
    const [filters, set] = useState([{ id: 'status', label: 'Status', value: 'Open' }, { id: 'owner', label: 'Owner', value: 'Ana' }])
    return <FilterToolbar filters={filters} onRemove={(id) => set((f) => f.filter((x) => x.id !== id))} />
  },
  'image-compare': () => <ImageCompare before={block('var(--surface-muted)', 'Before')} after={block('var(--accent-subtle)', 'After')} />,
  'json-viewer': () => <JsonViewer data={{ name: 'ui-system', tokens: { radius: 14 }, themes: ['light', 'dark'] }} />,
  kbd: () => <Kbd>K</Kbd>,
  'metric-card': () => <MetricCard label="Revenue" value={48200} context="Up 12% on last month" />,
  'plan-matrix': () => <PlanMatrix plans={[{ id: 'free', name: 'Free' }, { id: 'team', name: 'Team', featured: true }]} groups={[{ id: 'core', label: 'Core', defaultOpen: true, rows: [{ label: 'Projects', values: { free: '3', team: 'Unlimited' } }, { label: 'SSO', values: { free: false, team: true } }] }]} />,
  'reorderable-list': function Demo() {
    const [items, set] = useState([{ id: '1', title: 'Design' }, { id: '2', title: 'Build' }, { id: '3', title: 'Ship' }])
    return <ReorderableList items={items} onReorder={set} />
  },
  'sortable-data-table': () => <SortableDataTable caption="Members" rowKey={(r: { name: string; seats: number }) => r.name} rows={[{ name: 'Ana', seats: 3 }, { name: 'Marc', seats: 1 }]} columns={[{ key: 'name', label: 'Name', sortable: true }, { key: 'seats', label: 'Seats', sortable: true }]} />,
  'status-dot': () => <StatusDot status="online" showLabel />,
  timeline: () => <Timeline label="Activity" now={NOW} events={[{ id: '1', title: 'merged tokens', actor: 'Ana', at: NOW - 3_600_000 }, { id: '2', title: 'opened a review', actor: 'Marc', at: NOW - 7_200_000 }]} />,
  'tree-table': () => <TreeTable label="Budget" rows={[{ id: 'a', data: { name: 'Product', cost: 40 }, children: [{ id: 'b', data: { name: 'Design', cost: 15 } }] }]} columns={[{ id: 'name', header: 'Team', cell: (d: { name: string; cost: number }) => d.name }, { id: 'cost', header: 'Cost', cell: (d) => d.cost }]} />,
  'tree-view': () => <TreeView nodes={[{ id: 'src', label: 'src', children: [{ id: 'app', label: 'app.tsx' }] }, { id: 'readme', label: 'readme.md' }]} />,
  'activity-heatmap': () => <ActivityHeatmap label="Commits" period="last 12 weeks" days={Array.from({ length: 84 }, (_, i) => ({ date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), count: (i * 7) % 11 }))} />,
  'bar-chart': () => <BarChart label="Signups" period="This half" data={points} />,
  'brush-chart': () => <BrushChart label="Traffic" data={Array.from({ length: 60 }, (_, i) => ({ date: Date.UTC(2026, 0, 1 + i), value: 100 + ((i * 13) % 47) }))} />,
  'donut-chart': () => <DonutChart label="Revenue mix" data={parts} />,
  gauge: () => <Gauge value={72} label="Uptime score" />,
  'line-chart': () => <LineChart label="Sessions" data={multi} series={series} />,
  ridgeline: () => <Ridgeline label="Response times" series={[{ id: 'a', label: 'EU', values: [20, 30, 34, 36, 40, 52, 60] }, { id: 'b', label: 'US', values: [30, 42, 48, 50, 55, 70, 90] }]} />,
  'slope-chart': () => <SlopeChart label="Rank change" startLabel="Before" endLabel="After" data={[{ key: 'a', label: 'Search', start: 40, end: 62 }, { key: 'b', label: 'Email', start: 55, end: 48 }]} />,
  sparkline: () => <Sparkline data={[3, 5, 4, 8, 7, 11]} label="Weekly trend" />,
  streamgraph: () => <Streamgraph label="Channels" data={multi} series={series} />,
  treemap: () => <Treemap label="Storage" data={{ id: 'root', label: 'All', children: [{ id: 'a', label: 'Video', value: 60 }, { id: 'b', label: 'Images', value: 30 }, { id: 'c', label: 'Docs', value: 10 }] }} />,
  'waffle-chart': () => <WaffleChart label="Share" data={parts} />,
  'in-view-title': () => <InViewTitle text="Built to be reused" />,
  'text-morph': function Demo() {
    const [on, set] = useState(false)
    return (<><TextMorph>{on ? 'Published' : 'Draft'}</TextMorph> <Button size="sm" variant="secondary" onClick={() => set(!on)}>Change</Button></>)
  },
  'text-reveal': () => <TextReveal text="One system, every screen" />,
  'text-shimmer': () => <TextShimmer>Generating response</TextShimmer>,
  'wave-text': () => <WaveText text="Hello there" />,
  'slot-text': function Demo() {
    const [v, set] = useState(128)
    return (<><SlotText value={v} /> <Button size="sm" variant="secondary" onClick={() => set(v + 111)}>Spin</Button></>)
  },
  'command-palette': () => <CommandPalette items={[{ id: 'new', label: 'New project', group: 'Actions' }, { id: 'docs', label: 'Open docs', group: 'Go to' }]} />,
  'page-header': () => <PageHeader />,
  'notification-center': () => <NotificationCenter notifications={[{ id: '1', title: 'Build passed', time: '2m ago' }, { id: '2', title: 'New comment', time: '1h ago', read: true }]} />,
  'signup-form': () => <SignupForm />,
  'login-centered': () => <LoginCentered />,
  'otp-input': () => <OtpInput label="Verification code" />,
  'plan-comparison': () => <PlanComparison />,
  'comparison-table': () => <ComparisonTable />,
  'contact-section': () => <ContactSection />,
  'cta-section': () => <CtaSection />,
  'faq-section': () => <FaqSection />,
  'logo-marquee': () => <LogoMarquee />,
  'site-footer': () => <SiteFooter />,
  'stats-band': () => <StatsBand />,
  'empty-states': () => <EmptyStates />,
}
