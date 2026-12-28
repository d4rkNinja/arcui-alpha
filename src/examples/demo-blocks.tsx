/** Block demos composed as full product and marketing page fragments. */
import { iconSize } from '../design-system/tokens/tokens'
import { useEffect, useRef, useState, type ComponentType, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { AnimatePresence, motion, type MotionProps } from 'motion/react'
import { CalendarDays, CheckCircle2, ClipboardCheck, FileText, Folder, Inbox, Lock, Mail, Plus, Search, ShieldCheck, User, Users } from 'lucide-react'
import { popover, scrim } from '../design-system/motion/presets'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { Button } from '../components/actions/button/button'
import { Avatar } from '../components/data-display/avatar/avatar'
import { useKbdPlatform } from '../components/data-display/kbd/kbd'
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

const instantFade: MotionProps = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { duration: 0 },
}

/** The small arch used as fictional product chrome in the surrounding scenes. */
function ArcMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d="M4 15a6 6 0 0 1 12 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="10" cy="15" r="1.4" fill="currentColor" />
    </svg>
  )
}

/** Keep Tab inside the modal palette while leaving Escape and the visible close button as the way out. */
function trapPaletteFocus(event: ReactKeyboardEvent<HTMLDivElement>) {
  if (event.key !== 'Tab') return
  const focusable = [...event.currentTarget.querySelectorAll<HTMLElement>('button, input, [href], [tabindex]')]
    .filter((node) => !node.hasAttribute('disabled') && node.tabIndex >= 0 && node.offsetParent !== null)
  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  if (!first || !last) return
  if (!focusable.includes(document.activeElement as HTMLElement)) {
    event.preventDefault()
    first.focus()
  } else if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}

/** Every block demo is full width. Notes stay outside the product frame so simulated behaviour is explicit. */
function DemoScene({ children, note, controls }: { children: ReactNode; note: string; controls?: ReactNode }) {
  return (
    <div className={x.demo}>
      {children}
      {controls && <div className={x.controls}>{controls}</div>}
      <p className={x.note}>{note}</p>
    </div>
  )
}

/** A browser frame for marketing and authentication blocks: the block itself is the page content. */
function BrowserFrame({ url, label, padded = false, bodyClassName, children }: { url: string; label: string; padded?: boolean; bodyClassName?: string; children: ReactNode }) {
  return (
    <section className={x.browserFrame} aria-label={label}>
      <div className={x.browserBar}>
        <span className={x.browserLights} aria-hidden="true"><span /><span /><span /></span>
        <span className={x.address}><Lock size={iconSize.sm} aria-hidden="true" /><span>{url}</span></span>
        <span className={x.browserBalance} aria-hidden="true" />
      </div>
      <div className={cx(x.browserBody, padded && x.browserBodyPadded, bodyClassName)}>{children}</div>
    </section>
  )
}

/** A quiet application frame for blocks that live inside a product rather than on a marketing page. */
function AppFrame({ product, area, label, actions, bodyClassName, children }: { product: string; area: string; label: string; actions?: ReactNode; bodyClassName?: string; children: ReactNode }) {
  return (
    <section className={x.appFrame} aria-label={label}>
      <header className={x.appBar}>
        <div className={x.appIdentity}>
          <span className={x.appMark}><ArcMark /></span>
          <span className={x.appNames}><strong>{product}</strong><span>{area}</span></span>
        </div>
        {actions && <div className={x.appActions}>{actions}</div>}
      </header>
      <div className={cx(x.appBody, bodyClassName)}>{children}</div>
    </section>
  )
}

const commands: CommandItem[] = [
  { id: 'new-issue', label: 'Create issue', group: 'Actions', icon: <Plus size={iconSize.md} />, description: 'Add work to Checkout redesign' },
  { id: 'assign', label: 'Assign reviewer', group: 'Actions', icon: <Users size={iconSize.md} />, description: 'Choose someone to review' },
  { id: 'due', label: 'Set due date', group: 'Actions', icon: <CalendarDays size={iconSize.md} /> },
  { id: 'invite', label: 'Invite teammate', group: 'Actions', icon: <User size={iconSize.md} /> },
  { id: 'checklist', label: 'Open launch checklist', group: 'Go to', icon: <ClipboardCheck size={iconSize.md} />, description: '12 tasks for October' },
  { id: 'docs', label: 'Open project brief', group: 'Go to', icon: <FileText size={iconSize.md} />, description: 'Goals, scope and decisions' },
  { id: 'files', label: 'Project files', group: 'Go to', icon: <Folder size={iconSize.md} />, description: '8 shared files' },
]

function PaletteDemo() {
  const [open, setOpen] = useState(false)
  const [last, setLast] = useState('')
  const triggerRef = useRef<HTMLButtonElement>(null)
  const reduced = useReducedMotion() ?? false
  const mac = useKbdPlatform() === 'mac'
  const overlayMotion: MotionProps = reduced ? instantFade : scrim
  const paletteMotion: MotionProps = reduced ? instantFade : popover('bottom')
  const restoreFocus = () => window.requestAnimationFrame(() => triggerRef.current?.focus())
  const closePalette = () => { setOpen(false); restoreFocus() }
  const onPaletteKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    // The input itself clears a query on the first Escape and closes on the second; options and buttons close at once.
    if (event.key === 'Escape' && !(event.target instanceof HTMLInputElement)) {
      event.preventDefault()
      closePalette()
      return
    }
    trapPaletteFocus(event)
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        if (open) {
          setOpen(false)
          restoreFocus()
        } else {
          setOpen(true)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open])

  return (
    <DemoScene note={last ? `Simulated command: ${last}. Sample project data.` : 'Sample project data. Commands run only in this preview.'}>
      <AppFrame
        product="Northwind"
        area="Projects"
        label="Northwind projects with command palette"
        bodyClassName={x.commandBody}
        actions={<>
          <Button ref={triggerRef} variant="secondary" size="sm" shortcut={mac ? '⌘K' : 'Ctrl K'} aria-keyshortcuts={mac ? 'Meta+K' : 'Control+K'} onClick={() => setOpen(true)}>
            <Search size={iconSize.md} aria-hidden="true" /><span className={x.commandLabel}>Search or command</span>
          </Button>
          <Avatar name="Emma Collins" src={v2Avatar('emma-collins-command')} size="sm" />
        </>}
      >
        <div className={x.appContent}>
          <div className={x.projectSummary}>
            <div>
              <h2 className={x.projectTitle}>Checkout redesign</h2>
              <span>31 of 40 issues done · target Oct 14</span>
            </div>
            <Button size="sm"><Plus size={iconSize.sm} aria-hidden="true" />New issue</Button>
          </div>
          <ul className={x.workList} aria-label="Sample project work">
            {[
              ['CHK-138', 'Saved card list clips the expiry date', 'Bug', 'warning'],
              ['CHK-136', 'Add edit links to the review step', 'Design', 'info'],
              ['CHK-133', 'Show the delivery estimate before payment', 'Research', 'info'],
              ['CHK-131', 'Track drop-off between review and pay', 'Analytics', 'info'],
              ['CHK-127', 'Preselect the last used card', 'Feature', 'info'],
            ].map(([id, title, label, tone]) => (
              <li key={id} className={x.workItem}>
                <div><strong>{id}</strong><span>{title}</span></div>
                <span className={x.status} data-tone={tone}>{label}</span>
              </li>
            ))}
          </ul>
        </div>
        <AnimatePresence>
          {open && (
            <motion.div key="palette-overlay" className={x.paletteOverlay} {...overlayMotion} onKeyDown={onPaletteKeyDown}>
              <button type="button" className={x.paletteBackdrop} aria-label="Dismiss command palette" tabIndex={-1} onClick={closePalette} />
              <motion.div className={x.paletteCard} role="dialog" aria-modal="true" aria-label="Command palette" {...paletteMotion}>
                <CommandPalette items={commands} autoFocus onClose={closePalette} onSelect={(command) => { setLast(command.label); closePalette() }} />
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </AppFrame>
    </DemoScene>
  )
}

const note = (id: string, name: string, title: string, description: string, time: string, read = false) => ({ id, title, description, time, read, actor: { name, photo: v2Avatar(name) } })

function NotificationDemo() {
  return (
    <DemoScene note="Sample notifications. Nothing is sent or saved.">
      <AppFrame
        product="Northwind"
        area="Inbox"
        label="Northwind inbox with notifications"
        bodyClassName={x.notificationBody}
        actions={<>
          <NotificationCenter notifications={[
            note('1', 'Emma Collins', 'Emma mentioned you', 'Can you check the pricing copy before the review?', '2m ago'),
            note('2', 'Daniel Kim', 'Deploy finished', 'atlas-web is live on staging.', '18m ago'),
            note('3', 'Ava Mitchell', 'Ava requested a review', 'Checkout summary changes are ready.', '1h ago'),
            note('4', 'Sofia Ramirez', 'Sofia shared a file', 'Brand guidelines.pdf', '3h ago', true),
          ]} />
          <Avatar name="Maya Chen" src={v2Avatar('maya-chen-inbox')} size="sm" />
        </>}
      >
        <div className={x.appContent}>
          <div className={x.inboxSummary}>
            <div><Inbox size={iconSize.md} aria-hidden="true" /><h2 className={x.inboxTitle}>Inbox</h2></div>
            <span>4 threads · today</span>
          </div>
          <ul className={x.mailList} aria-label="Sample inbox">
            {[
              [<FileText key="i1" size={iconSize.md} aria-hidden="true" />, 'Launch checklist', 'QA signed off on the review step.', '9:41'],
              [<Users key="i2" size={iconSize.md} aria-hidden="true" />, 'Design crit notes', 'Ava added two comments for checkout.', '8:15'],
              [<CheckCircle2 key="i3" size={iconSize.md} aria-hidden="true" />, 'Staging deploy', 'atlas-web finished building.', '7:52'],
              [<Mail key="i4" size={iconSize.md} aria-hidden="true" />, 'Friday readout', 'Room 4B at 2 pm.', 'Yesterday'],
            ].map(([icon, subject, preview, time]) => (
              <li key={String(subject)} className={x.mailItem}>
                <span className={x.mailIcon}>{icon}</span>
                <div><strong>{subject}</strong><span>{preview}</span></div>
                <span className={x.mailTime}>{time}</span>
              </li>
            ))}
          </ul>
        </div>
      </AppFrame>
    </DemoScene>
  )
}

function PageHeaderDemo() {
  return (
    <DemoScene note="Sample project workspace. Issues, updates and files change only locally.">
      <PageHeader />
    </DemoScene>
  )
}

function SignupDemo() {
  return (
    <DemoScene note="Sample sign up scene. Accounts and single sign-on are simulated.">
      <BrowserFrame url="arc.example/signup" label="Arc sign up page" padded bodyClassName={x.signupBody}>
        <div className={x.signupLayout}>
          <div className={x.authIntro}>
            <span className={x.inlineBrand}><ArcMark />Arc</span>
            <h2>Project work, feedback and files in one place.</h2>
            <p>Create a workspace for your team and keep every review in context.</p>
            <div className={x.workspaceCard}>
              <div className={x.workspaceHead}><strong>Checkout redesign</strong><span>Sample project</span></div>
              <div className={x.progressTrack} aria-hidden="true"><span /></div>
              <ul>
                <li><span>Saved payment methods</span><strong>Done</strong></li>
                <li><span>Single review step</span><strong>In progress</strong></li>
                <li><span>Staged rollout</span><strong>Oct 14</strong></li>
              </ul>
            </div>
          </div>
          <div className={x.signupSlot}><SignupForm /></div>
        </div>
      </BrowserFrame>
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

  const verify = () => {
    if (status === 'loading') return
    if (code.length < 6) {
      setError('Enter all 6 digits.')
      setStatus('error')
      return
    }
    setError('')
    setStatus('loading')
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      if (code === '482913') {
        setStatus('success')
        setError('')
      } else {
        setStatus('error')
        setError('That code does not match. Check the latest email and try again.')
      }
    }, 650)
  }

  return (
    <DemoScene note="Sample verification. Use code 482913; nothing is sent.">
      <BrowserFrame url="arc.example/sign-in/verify" label="Arc email verification page" padded>
        <div className={x.verifyPage}>
          <div className={x.verifyTop}><span className={x.inlineBrand}><ArcMark />Arc</span><span>Step 2 of 2</span></div>
          <div className={x.verifyMain}>
            <div className={x.verifyCard}>
              <span className={x.verifyIcon}><ShieldCheck size={iconSize.lg} aria-hidden="true" /></span>
              <h2>Check your email</h2>
              <p>We sent a six digit code to maya@northwind.studio.</p>
              <OtpInput
                label="Verification code"
                value={code}
                disabled={status === 'loading'}
                error={error}
                description="The code expires in 10 minutes."
                onChange={(next) => { setCode(next); setError(''); setStatus('idle') }}
              />
              <Button className={x.verifyButton} status={status} successLabel="Verified" errorLabel="Try again" onClick={verify}>Verify</Button>
            </div>
          </div>
          <div className={x.verifyFoot}><span>Sample authentication flow</span><span>Privacy</span></div>
        </div>
      </BrowserFrame>
    </DemoScene>
  )
}

function PlanComparisonDemo() {
  return (
    <DemoScene note="Sample pricing. Selecting a plan only changes this preview.">
      <BrowserFrame url="arc.example/pricing" label="Arc pricing page" padded>
        <PlanComparison />
      </BrowserFrame>
    </DemoScene>
  )
}

function ComparisonTableDemo() {
  return (
    <DemoScene note="Sample comparison. Starting a trial only changes this preview.">
      <BrowserFrame url="relay.example/compare" label="Relay comparison page">
        <ComparisonTable maxHeight="calc(var(--unit) * 120)" cta={{ label: 'Start free trial', doneLabel: 'Trial started' }} />
      </BrowserFrame>
    </DemoScene>
  )
}

function ContactDemo() {
  const [variant, setVariant] = useState<ContactSectionVariant>('form')
  return (
    <DemoScene
      note="Sample contact page. Messages are never sent."
      controls={<SegmentedControl label="Contact layout" value={variant} onValueChange={(next) => setVariant(next as ContactSectionVariant)} options={[{ value: 'form', label: 'Form' }, { value: 'channels', label: 'Channels' }, { value: 'offices', label: 'Offices' }]} />}
    >
      <BrowserFrame url="arc.example/contact" label="Arc contact page">
        <ContactSection key={variant} variant={variant} />
      </BrowserFrame>
    </DemoScene>
  )
}

function CtaDemo() {
  const [variant, setVariant] = useState<CtaVariant>('split')
  const [dismissed, setDismissed] = useState(false)
  const restore = variant === 'banner' && dismissed
  return (
    <DemoScene
      note="Sample marketing page. Actions confirm only in this preview."
      controls={<SegmentedControl label="Call to action layout" value={variant} onValueChange={(next) => { setVariant(next as CtaVariant); setDismissed(false) }} options={[{ value: 'centered', label: 'Centered' }, { value: 'split', label: 'Split' }, { value: 'banner', label: 'Banner' }]} />}
    >
      <BrowserFrame url="northwind.example/start" label="Northwind call to action page">
        {restore
          ? <div className={x.restoreBanner}><p>The banner is hidden.</p><Button size="sm" variant="secondary" onClick={() => setDismissed(false)}>Show the banner again</Button></div>
          : <CtaSection key={variant} variant={variant} onDismiss={variant === 'banner' ? () => setDismissed(true) : undefined} />}
      </BrowserFrame>
    </DemoScene>
  )
}

function FaqDemo() {
  const [variant, setVariant] = useState<FaqSectionVariant>('accordion')
  const [asked, setAsked] = useState(false)
  return (
    <DemoScene
      note="Sample help page. Contact actions stay in this preview."
      controls={<SegmentedControl label="FAQ layout" value={variant} onValueChange={(next) => setVariant(next as FaqSectionVariant)} options={[{ value: 'accordion', label: 'Accordion' }, { value: 'columns', label: 'Two column' }, { value: 'search', label: 'Searchable' }]} />}
    >
      <BrowserFrame url="arc.example/support" label="Arc support page">
        <FaqSection
          key={variant}
          variant={variant}
          items={variant === 'accordion' ? faqExampleItems.filter((_, index) => [0, 1, 2, 4, 6].includes(index)) : faqExampleItems}
          contact={{ label: 'Still have a question?', description: 'Our team replies within a day.', action: asked ? 'Sample only' : 'Contact us', onClick: () => setAsked(true) }}
        />
      </BrowserFrame>
    </DemoScene>
  )
}

function LogoMarqueeDemo() {
  return (
    <DemoScene note="Fictional brands and marks. Logo motion can be paused.">
      <BrowserFrame url="northwind.example/integrations" label="Northwind integrations page">
        <LogoMarquee />
      </BrowserFrame>
    </DemoScene>
  )
}

function SiteFooterDemo() {
  const [variant, setVariant] = useState<SiteFooterVariant>('columns')
  const [last, setLast] = useState('')
  return (
    <DemoScene
      note={last ? `Opened ${last} locally. Sample footer; nothing leaves this preview.` : 'Sample footer. Links and the newsletter stay in this preview.'}
      controls={<SegmentedControl label="Footer layout" value={variant} onValueChange={(next) => setVariant(next as SiteFooterVariant)} options={[{ value: 'columns', label: 'Columns' }, { value: 'minimal', label: 'Minimal' }, { value: 'logo', label: 'Logo' }]} />}
    >
      <BrowserFrame url="arc.example" label="Arc home page footer">
        <div className={x.footerPage}>
          <div className={x.endMatter}>
            <h2 className={x.endTitle}>Release notes</h2>
            <p>October 2026 · sample article</p>
            <p className={x.endExcerpt}>Checkout review links, saved payment methods and smaller project headers are now available.</p>
          </div>
          <SiteFooter key={variant} variant={variant} year={2026} onNavigate={(link) => setLast(link.label)} />
        </div>
      </BrowserFrame>
    </DemoScene>
  )
}

function StatsBandDemo() {
  const [layout, setLayout] = useState<StatsBandLayout>('divided')
  return (
    <DemoScene
      note="Sample metrics, not live product data. Counting starts when the band appears."
      controls={<SegmentedControl label="Stats layout" value={layout} onValueChange={(next) => setLayout(next as StatsBandLayout)} options={[{ value: 'divided', label: 'Divided' }, { value: 'plain', label: 'Plain' }]} />}
    >
      <BrowserFrame url="arc.example/platform" label="Arc platform page">
        <StatsBand layout={layout} title="Platform performance" description="All regions · Oct 2025 to Sep 2026" />
      </BrowserFrame>
    </DemoScene>
  )
}

function EmptyStatesDemo() {
  return (
    <DemoScene note="Sample application states. Actions change only this preview.">
      <AppFrame
        product="Northwind"
        area="Search"
        label="Northwind search empty states"
        bodyClassName={x.emptyBody}
        actions={<Avatar name="Emma Collins" src={v2Avatar('emma-collins-search')} size="sm" />}
      >
        <div className={x.searchContext}>
          <div><strong>Results for “Q3 roadmap”</strong><span>Archived projects · owned by Emma Collins</span></div>
          <span>Sample filters</span>
        </div>
        <EmptyStates />
      </AppFrame>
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
