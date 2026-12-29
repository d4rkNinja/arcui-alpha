/** Block demos. The block is the whole scene: a layout switch above it, one honest note below it. */
import { iconSize } from '../design-system/tokens/tokens'
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { Plus } from 'lucide-react'
import { CalendarDays, ClipboardCheck, FileText, Folder, User, Users } from 'lucide-react'
import { Button } from '../components/actions/button/button'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { CommandPalette, type CommandItem } from '../blocks/navigation/command-palette/command-palette'
import { PageHeader } from '../blocks/navigation/page-header/page-header'
import { NotificationCenter } from '../blocks/settings/notification-center/notification-center'
import { SignupForm } from '../blocks/authentication/signup-form/signup-form'
import { LoginCentered } from '../blocks/authentication/login-centered/login-centered'
import { OtpInput } from '../blocks/authentication/otp-input/otp-input'
import { PlanComparison } from '../blocks/ecommerce/plan-comparison/plan-comparison'
import { ComparisonTable } from '../blocks/marketing/comparison-table/comparison-table'
import { ContactSection, type ContactSectionVariant } from '../blocks/marketing/contact-section/contact-section'
import { CtaSection, type CtaVariant } from '../blocks/marketing/cta-section/cta-section'
import { FaqSection, faqExampleItems, type FaqSectionVariant } from '../blocks/marketing/faq-section/faq-section'
import { LogoMarquee } from '../blocks/marketing/logo-marquee/logo-marquee'
import { SiteFooter, type SiteFooterVariant } from '../blocks/marketing/site-footer/site-footer'
import { StatsBand, type StatsBandLayout } from '../blocks/marketing/stats-band/stats-band'
import { EmptyStates } from '../blocks/onboarding/empty-states/empty-states'
import { v2Avatar } from '../utilities/arc/v2-avatars'
import { cx } from '../utilities/cx'
import x from './demo-blocks.module.css'

/** A layout or state switch above the block, the block itself, and one note about what is simulated. */
function DemoScene({ children, note, controls, width = 'full', framed = false }: { children: ReactNode; note: string; controls?: ReactNode; width?: 'sm' | 'md' | 'full'; framed?: boolean }) {
  return (
    <div className={x.demo}>
      <div className={cx(x.subject, x[width], framed && x.framed)}>{children}</div>
      {controls && <div className={x.controls}>{controls}</div>}
      <p className={x.note} role="status">{note}</p>
    </div>
  )
}

/** A layout switch: the options are [value, label] pairs. */
function Switch<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (value: T) => void; options: [T, string][] }) {
  return <SegmentedControl label={label} value={value} onValueChange={(next) => onChange(next as T)} options={options.map(([v, l]) => ({ value: v, label: l }))} />
}

const person = (id: string, name: string, role: string): CommandItem => ({ id, label: name, description: role, group: 'Project members', icon: <img src={v2Avatar(name)} alt="" />, verb: 'Assign' })
const dueDate = (id: string, label: string, date: string): CommandItem => ({ id, label, description: date, group: 'Due date', icon: <CalendarDays size={iconSize.md} />, verb: 'Set date' })

const commands: CommandItem[] = [
  { id: 'new-issue', label: 'Create issue', group: 'Actions', icon: <Plus size={iconSize.md} />, description: 'In Usage billing', shortcut: 'C' },
  { id: 'assign', label: 'Assign reviewer', group: 'Actions', icon: <Users size={iconSize.md} />, keywords: ['review', 'member'], children: [person('priya', 'Priya Nair', 'Design lead'), person('daniel', 'Daniel Okafor', 'Engineering'), person('lena', 'Lena Fischer', 'Product'), person('mateo', 'Mateo Rivera', 'Engineering')] },
  { id: 'due', label: 'Set due date', group: 'Actions', icon: <CalendarDays size={iconSize.md} />, keywords: ['deadline', 'schedule'], children: [dueDate('today', 'Today', 'Fri, Nov 20'), dueDate('tomorrow', 'Tomorrow', 'Sat, Nov 21'), dueDate('next-week', 'Next week', 'Mon, Nov 23'), dueDate('milestone', 'At launch', 'Wed, Dec 9')] },
  { id: 'invite', label: 'Invite teammate', group: 'Actions', icon: <User size={iconSize.md} />, description: 'By email' },
  { id: 'checklist', label: 'Open launch checklist', group: 'Go to', icon: <ClipboardCheck size={iconSize.md} />, description: '12 tasks', shortcut: 'G L', verb: 'Open' },
  { id: 'docs', label: 'Open project brief', group: 'Go to', icon: <FileText size={iconSize.md} />, description: 'Goals and scope', verb: 'Open' },
  { id: 'files', label: 'Project files', group: 'Go to', icon: <Folder size={iconSize.md} />, description: '8 shared files', keywords: ['documents'], verb: 'Open' },
]

function PaletteDemo() {
  return (
    <DemoScene width="md" note="Sample commands. Running one only confirms it here.">
      <div className={x.paletteStage}>
        <CommandPalette items={commands} />
      </div>
    </DemoScene>
  )
}

const note = (id: string, name: string, title: string, description: string, time: string, read = false) => ({ id, title, description, time, read, actor: { name, photo: v2Avatar(name) } })

const inbox = [
  note('1', 'Priya Nair', 'Priya mentioned you', 'Can you check the invoice copy before the review?', '2m'),
  { id: '2', title: 'Deploy finished', description: 'billing-api is live on staging.', time: '18m', tone: 'success' as const },
  note('3', 'Lena Fischer', 'Lena requested a review', 'Spend alert changes are ready.', '1h'),
  note('4', 'Mateo Rivera', 'Mateo shared a file', 'Rollout plan.pdf', '3h', true),
]

const projects = [
  ['Usage billing', 'Due Dec 9'],
  ['Public API keys', 'In review'],
  ['Audit log export', 'Shipped Nov 14'],
  ['Single sign-on', 'Planning'],
]

function NotificationDemo() {
  const [state, setState] = useState<'unread' | 'read' | 'empty'>('unread')
  const list = state === 'empty' ? [] : state === 'read' ? inbox.map((item) => ({ ...item, read: true })) : inbox
  return (
    <DemoScene
      width="md"
      note="Sample notifications. Nothing is sent or saved."
      controls={<Switch label="Inbox state" value={state} onChange={setState} options={[['unread', 'Unread'], ['read', 'All read'], ['empty', 'Empty']]} />}
    >
      <div className={x.bellStage}>
        <div className={x.bellBar}>
          <span>Tallyhouse</span>
          <NotificationCenter key={state} notifications={list} align="end" />
        </div>
        <ul className={x.bellPage} aria-label="Projects">
          {projects.map(([name, detail]) => (
            <li key={name}>
              <span>{name}</span>
              <small>{detail}</small>
            </li>
          ))}
        </ul>
      </div>
    </DemoScene>
  )
}

function PageHeaderDemo() {
  return (
    <DemoScene note="Sample project. Changes stay in this preview. Scroll the card to see the header condense.">
      <PageHeader />
    </DemoScene>
  )
}

const rejectSignup = () => Promise.reject(new Error('An account with this email already exists.'))

function SignupDemo() {
  const [state, setState] = useState<'form' | 'error'>('form')
  return (
    <DemoScene
      width="sm"
      note="Sample sign up. No account is created."
      controls={<Switch label="Response" value={state} onChange={setState} options={[['form', 'Accepts'], ['error', 'Server error']]} />}
    >
      <SignupForm key={state} onSubmit={state === 'error' ? rejectSignup : undefined} />
    </DemoScene>
  )
}

function LoginDemo() {
  return (
    <DemoScene note="Sample sign in. Passkeys, email codes and single sign-on are simulated.">
      <LoginCentered />
    </DemoScene>
  )
}

function OtpDemo() {
  const [code, setCode] = useState('482')
  const [error, setError] = useState('')
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')
  const timer = useRef(0)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const verify = (entered = code) => {
    if (status === 'loading') return
    if (entered.length < 6) {
      setError('Enter all 6 digits.')
      setStatus('error')
      return
    }
    setError('')
    setStatus('loading')
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      if (entered === '482913') {
        setStatus('success')
      } else {
        setStatus('error')
        setError('That code does not match. Check the latest email.')
      }
    }, 650)
  }

  return (
    <DemoScene width="sm" note="Sample verification. Type 913 to finish the code 482913. Nothing is sent.">
      <div className={x.verifyCard}>
        <h2>Check your email</h2>
        <p>We sent a six digit code to priya@tallyhouse.example.</p>
        <OtpInput
          label="Verification code"
          value={code}
          disabled={status === 'loading' || status === 'success'}
          success={status === 'success'}
          error={error}
          description={status === 'success' ? 'Code accepted.' : 'The code expires in 10 minutes.'}
          onChange={(next) => {
            setCode(next)
            setError('')
            setStatus('idle')
            if (next.length === 6 && code.length < 6) verify(next)
          }}
        />
        <Button className={x.wide} size="lg" status={status} successLabel="Verified" errorLabel="Try again" onClick={() => verify()}>Verify</Button>
        <Button variant="ghost" size="sm" onClick={() => { window.clearTimeout(timer.current); setCode(''); setError(''); setStatus('idle') }}>Clear code</Button>
      </div>
    </DemoScene>
  )
}

function PlanComparisonDemo() {
  return (
    <DemoScene width="md" note="Sample pricing. Selecting a plan only changes this preview.">
      <PlanComparison />
    </DemoScene>
  )
}

function ComparisonTableDemo() {
  return (
    <DemoScene framed note="Sample comparison. Starting a trial only changes this preview.">
      <ComparisonTable maxHeight="calc(var(--unit) * 150)" cta={{ label: 'Start trial', doneLabel: 'Started' }} />
    </DemoScene>
  )
}

function ContactDemo() {
  const [variant, setVariant] = useState<ContactSectionVariant>('form')
  return (
    <DemoScene
      framed
      note="Sample contact page. Messages are never sent."
      controls={<Switch label="Contact layout" value={variant} onChange={setVariant} options={[['form', 'Form'], ['channels', 'Channels'], ['offices', 'Offices']]} />}
    >
      <ContactSection key={variant} variant={variant} />
    </DemoScene>
  )
}

function CtaDemo() {
  const [variant, setVariant] = useState<CtaVariant>('centered')
  const [dismissed, setDismissed] = useState(false)
  return (
    <DemoScene
      note="Sample marketing section. Actions confirm only in this preview."
      controls={<Switch label="Call to action layout" value={variant} onChange={(next) => { setVariant(next); setDismissed(false) }} options={[['centered', 'Centered'], ['split', 'Split'], ['banner', 'Banner']]} />}
    >
      {variant === 'banner' && dismissed
        ? <div className={x.restoreBanner}><p>The banner is hidden.</p><Button size="sm" variant="secondary" onClick={() => setDismissed(false)}>Show the banner again</Button></div>
        : <div className={x.rounded}><CtaSection key={variant} variant={variant} onDismiss={variant === 'banner' ? () => setDismissed(true) : undefined} /></div>}
    </DemoScene>
  )
}

function FaqDemo() {
  const [variant, setVariant] = useState<FaqSectionVariant>('accordion')
  const [asked, setAsked] = useState(false)
  return (
    <DemoScene
      framed
      note="Sample help page. Contact actions stay in this preview."
      controls={<Switch label="FAQ layout" value={variant} onChange={setVariant} options={[['accordion', 'Accordion'], ['columns', 'Two column'], ['search', 'Searchable']]} />}
    >
      <FaqSection
        key={variant}
        variant={variant}
        items={variant === 'accordion' ? faqExampleItems.filter((_, index) => [0, 1, 2, 4, 6].includes(index)) : faqExampleItems}
        contact={{ label: 'Still have a question?', description: 'Our team replies within a day.', action: asked ? 'Sample only' : 'Contact us', onClick: () => setAsked(true) }}
      />
    </DemoScene>
  )
}

function LogoMarqueeDemo() {
  const [tone, setTone] = useState<'mono' | 'color'>('mono')
  return (
    <DemoScene
      framed
      note="Fictional brands and marks. Logo motion can be paused."
      controls={<Switch label="Logo colour" value={tone} onChange={setTone} options={[['mono', 'Mono'], ['color', 'Colour']]} />}
    >
      <LogoMarquee tone={tone} />
    </DemoScene>
  )
}

function SiteFooterDemo() {
  const [variant, setVariant] = useState<SiteFooterVariant>('columns')
  const [last, setLast] = useState('')
  return (
    <DemoScene
      framed
      note={last ? `Opened ${last} locally. Sample footer; nothing leaves this preview.` : 'Sample footer. Links and the newsletter stay in this preview.'}
      controls={<Switch label="Footer layout" value={variant} onChange={setVariant} options={[['columns', 'Columns'], ['minimal', 'Minimal'], ['logo', 'Logo']]} />}
    >
      <SiteFooter key={variant} variant={variant} year={2026} onNavigate={(link) => setLast(link.label)} />
    </DemoScene>
  )
}

function StatsBandDemo() {
  const [layout, setLayout] = useState<StatsBandLayout>('plain')
  return (
    <DemoScene
      framed
      note="Sample metrics, not live product data."
      controls={<Switch label="Stats layout" value={layout} onChange={setLayout} options={[['plain', 'Plain'], ['divided', 'Divided']]} />}
    >
      <StatsBand layout={layout} title="Events platform" description="All regions, Oct 2025 to Sep 2026" />
    </DemoScene>
  )
}

function EmptyStatesDemo() {
  return (
    <DemoScene width="md" note="Sample application states. Actions change only this preview.">
      <EmptyStates />
    </DemoScene>
  )
}

export const blockDemos: Record<string, ComponentType> = {
  'command-palette': PaletteDemo,
  'page-header': PageHeaderDemo,
  'notification-center': NotificationDemo,
  'signup-form': SignupDemo,
  'login-centered': LoginDemo,
  'otp-input': OtpDemo,
  'plan-comparison': PlanComparisonDemo,
  'comparison-table': ComparisonTableDemo,
  'contact-section': ContactDemo,
  'cta-section': CtaDemo,
  'faq-section': FaqDemo,
  'logo-marquee': LogoMarqueeDemo,
  'site-footer': SiteFooterDemo,
  'stats-band': StatsBandDemo,
  'empty-states': EmptyStatesDemo,
}
