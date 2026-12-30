'use client'
/** Every variant, size and tone of the items that have them, shown together in the docs "Variants" view. */
import { iconSize } from '../design-system/tokens/tokens'
import type { ComponentType, ReactNode } from 'react'
import { useState } from 'react'
import { Folder, Home, Star } from 'lucide-react'
import { kit, Stack } from '../components/kit/kit'
import { Button } from '../components/actions/button/button'
import { ActionSwap } from '../components/actions/action-swap/action-swap'
import { ButtonGroup } from '../components/actions/button-group/button-group'
import { ConfirmMorph } from '../components/actions/confirm-morph/confirm-morph'
import { CopyButton } from '../components/actions/copy-button/copy-button'
import { FloatingButtonGroup } from '../components/actions/floating-button-group/floating-button-group'
import { HoldToConfirm } from '../components/actions/hold-to-confirm/hold-to-confirm'
import { ThemeSwitch } from '../components/actions/theme-switch/theme-switch'
import { Accordion } from '../components/disclosure/accordion/accordion'
import { Alert } from '../components/feedback/alert/alert'
import { AnnouncementBar } from '../components/feedback/announcement-bar/announcement-bar'
import { Countdown } from '../components/feedback/countdown/countdown'
import { EmptyState } from '../components/feedback/empty-state/empty-state'
import { Progress } from '../components/feedback/progress/progress'
import { Skeleton } from '../components/feedback/skeleton/skeleton'
import { Stepper } from '../components/feedback/stepper/stepper'
import Toast from '../components/feedback/toast/toast'
import { DesignSyncCard } from '../components/disclosure/design-sync-card/design-sync-card'
import { ProductShowcaseCard } from '../components/disclosure/product-showcase-card/product-showcase-card'
import { WeatherForecastCard } from '../components/disclosure/weather-forecast-card/weather-forecast-card'
import { ExpandableCard } from '../components/disclosure/expandable-card/expandable-card'
import { Breadcrumb } from '../components/navigation/breadcrumb/breadcrumb'
import { Badge } from '../components/data-display/badge/badge'
import { Kbd } from '../components/data-display/kbd/kbd'
import { StatusDot } from '../components/data-display/status-dot/status-dot'
import { Sparkline } from '../components/charts/sparkline/sparkline'
import { BillingToggle } from '../components/inputs/billing-toggle/billing-toggle'
import { InlineEdit } from '../components/inputs/inline-edit/inline-edit'
import { NumberField } from '../components/inputs/number-field/number-field'
import { RadioCards } from '../components/inputs/radio-cards/radio-cards'
import { Rating } from '../components/inputs/rating/rating'
import { ScrubInput } from '../components/inputs/scrub-input/scrub-input'
import { Select } from '../components/inputs/select/select'
import { WaveText } from '../components/typography/wave-text/wave-text'
import { ContactSection } from '../blocks/marketing/contact-section/contact-section'
import { CtaSection } from '../blocks/marketing/cta-section/cta-section'
import { FaqSection } from '../blocks/marketing/faq-section/faq-section'
import { LogoMarquee } from '../blocks/marketing/logo-marquee/logo-marquee'
import { SiteFooter } from '../blocks/marketing/site-footer/site-footer'
import { StatsBand } from '../blocks/marketing/stats-band/stats-band'
import { ShapeLoader } from '../components/motion/shape-loader/shape-loader'
import { DotLoader } from '../components/motion/dot-loader/dot-loader'
import { AssistantCharacter } from '../components/special/assistant-character/assistant-character'

const Group = ({ name, children }: { name: string; children: ReactNode }) => (
  <Stack>
    <h2 className={kit.heading}>{name}</h2>
    <div className={`${kit.row} ${kit.wrap}`}>{children}</div>
  </Stack>
)
const Column = ({ name, children }: { name: string; children: ReactNode }) => (
  <Stack>
    <h2 className={kit.heading}>{name}</h2>
    {children}
  </Stack>
)
const sizes = ['sm', 'md', 'lg'] as const
const each = <T extends string>(values: readonly T[], render: (value: T) => ReactNode, stacked = false) => {
  const Wrap = stacked ? Column : Group
  return values.map((value) => (
    <Wrap key={value} name={value}>
      {render(value)}
    </Wrap>
  ))
}
const page = (children: ReactNode) => <Stack>{children}</Stack>

export const variantDemos: Record<string, ComponentType> = {
  accordion: () => page(<>
    {each(['md', 'lg'] as const, (size) => <Accordion size={size} items={[{ title: `Size ${size}`, content: 'Content' }]} />, true)}
    <Column name="multiple, with icons and notes"><Accordion multiple items={[{ title: 'Files', content: 'Sample answer.', icon: <Folder />, meta: '12 items' }, { title: 'Favourites', content: 'Sample answer.', icon: <Star />, meta: '3 items' }]} /></Column>
  </>),
  breadcrumb: () => page(<>
    <Column name="with an icon"><Breadcrumb items={[{ label: 'Home', href: '#/preview/breadcrumb', icon: <Home /> }, { label: 'Projects', href: '#/preview/breadcrumb' }, { label: 'Sample project' }]} /></Column>
    <Column name="folded"><Breadcrumb maxItems={3} items={['Home', 'Projects', 'Launch', 'Design', 'Final copy'].map((label) => ({ label, href: '#/preview/breadcrumb' }))} /></Column>
  </>),
  'empty-state': () => page(each(['default', 'compact'] as const, (size) => <EmptyState size={size} title="No saved views" description="Save your filters for later." action={<Button size="sm">Create view</Button>} />, true)),
  'expandable-card': () => page(<>
    <Column name="Meeting"><DesignSyncCard /></Column>
    <Column name="Product"><ProductShowcaseCard /></Column>
    <Column name="Forecast"><WeatherForecastCard /></Column>
    <Column name="with progress"><ExpandableCard icon={<Folder />} title="Release notes" description="Sample data" progress={1}>Everything on the list is done.</ExpandableCard></Column>
  </>),
  progress: () => page(<>
    <Column name="milestones"><Progress value={62} label="Sample import" showValue detail="62 of 100 rows" milestones={[{ at: 0, label: 'Upload' }, { at: 50, label: 'Check' }, { at: 100, label: 'Done' }]} /></Column>
    <Column name="indeterminate"><Progress indeterminate label="Preparing" /></Column>
    <Column name="sm"><Progress size="sm" value={40} label="Small" showValue /></Column>
  </>),
  skeleton: () => page(each(['text', 'rows', 'card', 'stats'] as const, (variant) => <Skeleton variant={variant} avatar={variant === 'text'} />, true)),
  stepper: () => page(<Column name="icons and optional steps"><Stepper current={1} progress={0.5} steps={[{ id: 'a', label: 'Files', icon: <Folder /> }, { id: 'b', label: 'Favourites', icon: <Star />, optional: true }, { id: 'c', label: 'Finish' }]} /></Column>),
  toast: () => page(each(['success', 'info', 'warning', 'danger'] as const, (tone) => <Toast tone={tone} title={`Sample ${tone} message`} description="This is sample data." />, true)),
  'action-swap': () => page(each(sizes, (size) => <ActionSwap size={size} states={[{ id: 'a', label: 'Follow' }, { id: 'b', label: 'Following' }]} />)),
  alert: () => page(each(['info', 'success', 'warning', 'danger'] as const, (tone) => <Alert tone={tone} title={`${tone} message`}>Details about this state.</Alert>, true)),
  'announcement-bar': () => page(each(['neutral', 'inverted'] as const, (tone) => <AnnouncementBar tone={tone} messages={[{ id: tone, message: 'Version 1.0 is out.' }]} />, true)),
  badge: () => page(<>
    {each(['soft', 'outline'] as const, (variant) => (['neutral', 'success', 'info', 'warning', 'danger'] as const).map((tone) => <Badge key={tone} variant={variant} tone={tone}>{tone}</Badge>))}
    <Group name="sizes">{sizes.map((size) => <Badge key={size} size={size}>{size}</Badge>)}</Group>
  </>),
  'billing-toggle': function Demo() {
    const [value, set] = useState('monthly')
    return page(each(['md', 'lg'] as const, (size) => <BillingToggle size={size} value={value} onValueChange={set} />))
  },
  button: () => page(<>
    {each(['primary', 'secondary', 'soft', 'ghost', 'danger'] as const, (variant) => (
      <>
        {sizes.map((size) => <Button key={size} variant={variant} size={size}>Size {size}</Button>)}
        <Button variant={variant} loading>Loading</Button>
        <Button variant={variant} disabled>Disabled</Button>
        <Button variant={variant} iconOnly aria-label={`Favourite, ${variant}`}><Star size={iconSize.md} /></Button>
      </>
    ))}
  </>),
  'button-group': () => page(each(['outline', 'solid'] as const, (variant) => (['sm', 'md'] as const).map((size) => <ButtonGroup key={size} variant={variant} size={size} label={`Edit ${variant} ${size}`} items={[{ id: 'a', label: 'Copy' }, { id: 'b', label: 'Paste' }]} />))),
  'confirm-morph': () => page(each(['danger', 'neutral'] as const, (tone) => <ConfirmMorph tone={tone} label="Archive" />)),
  'contact-section': () => page(each(['form', 'channels', 'offices'] as const, (variant) => <ContactSection variant={variant} />, true)),
  'copy-button': () => page(each(['outline', 'plain'] as const, (variant) => <CopyButton variant={variant} value="npm i motion" />)),
  countdown: function Demo() {
    const [target] = useState(() => Date.now() + 86_400_000)
    return page(each(['large', 'compact'] as const, (variant) => <Countdown variant={variant} target={target} />, true))
  },
  'cta-section': () => page(each(['centered', 'split', 'banner'] as const, (variant) => <CtaSection variant={variant} />, true)),
  'faq-section': () => page(each(['accordion', 'columns', 'search'] as const, (variant) => <FaqSection variant={variant} />, true)),
  'floating-button-group': () => page(each(['muted', 'floating'] as const, (variant) => (['sm', 'md'] as const).map((size) => <FloatingButtonGroup key={size} variant={variant} size={size} label={`Format ${variant} ${size}`} items={[{ id: 'a', label: 'Bold' }, { id: 'b', label: 'Link' }]} />))),
  'hold-to-confirm': () => page(each(['accent', 'danger', 'neutral'] as const, (tone) => <HoldToConfirm tone={tone} label={`Hold to confirm, ${tone}`} onConfirm={() => {}} />)),
  'inline-edit': () => page(each(['title', 'body'] as const, (variant) => <InlineEdit variant={variant} label={`${variant} text`} value="Edit me" onSave={() => {}} />, true)),
  kbd: () => page(each(sizes, (size) => <Kbd size={size}>K</Kbd>)),
  'logo-marquee': () => page(each(['color', 'mono'] as const, (tone) => <LogoMarquee tone={tone} />, true)),
  'number-field': () => page(each(sizes, (size) => <NumberField size={size} label={`Seats ${size}`} />, true)),
  'radio-cards': () => page(each(['grid', 'list'] as const, (layout) => <RadioCards layout={layout} aria-label={`Plan ${layout}`} defaultValue="a" options={[{ value: 'a', label: 'Starter' }, { value: 'b', label: 'Team' }]} />, true)),
  rating: () => page(each(sizes, (size) => <Rating size={size} label={`Rating ${size}`} />, true)),
  'scrub-input': () => page(each(['sm', 'md'] as const, (size) => <ScrubInput size={size} label={`Width ${size}`} />, true)),
  select: () => page(each(['field', 'inline'] as const, (variant) => <Select variant={variant} label={`City ${variant}`} placeholder="Choose" options={[{ value: 'a', label: 'Lisbon' }, { value: 'b', label: 'Tokyo' }]} />, true)),
  'site-footer': () => page(each(['columns', 'minimal', 'logo'] as const, (variant) => <SiteFooter variant={variant} />, true)),
  sparkline: () => page(each(['accent', 'success', 'warning', 'danger'] as const, (tone) => <Sparkline tone={tone} label={`Trend ${tone}`} data={[3, 5, 4, 8, 7, 11]} />, true)),
  'stats-band': () => page(each(['plain', 'divided'] as const, (layout) => <StatsBand layout={layout} />, true)),
  'status-dot': () => page(<>
    {each(sizes, (size) => (['success', 'info', 'warning', 'danger', 'neutral'] as const).map((tone) => <StatusDot key={tone} size={size} tone={tone} status={tone} label={tone} showLabel />))}
  </>),
  'theme-switch': function Demo() {
    const [theme, set] = useState<'light' | 'dark'>('light')
    return page(each(['reveal', 'eclipse', 'split', 'rise'] as const, (variant) => <ThemeSwitch variant={variant} theme={theme} onThemeChange={(next) => set(next)} />))
  },
  'wave-text': () => page(each(['wave', 'bounce', 'scatter'] as const, (variant) => <WaveText variant={variant} text="Hello there" />)),
  'shape-loader': () => page(each(['loading', 'done', 'error'] as const, (state) => <ShapeLoader state={state} />)),
  'dot-loader': () => page(each(['wave', 'rows', 'columns', 'spiral', 'pulse', 'checker'] as const, (pattern) => <DotLoader pattern={pattern} label={pattern} />)),
  'assistant-character': () => page(<Group name="moods">{(['idle', 'listening', 'thinking', 'writing', 'done', 'error'] as const).map((mood) => <AssistantCharacter key={mood} mood={mood} />)}</Group>),
}
