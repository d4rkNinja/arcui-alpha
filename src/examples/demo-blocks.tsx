/** Block demos matched to the reference previews. */
import { iconSize } from '../design-system/tokens/tokens'
import { useState, type ComponentType, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { CalendarDays, FileText, Folder, Plus, User } from 'lucide-react'
import { enter } from '../design-system/motion/presets'
import { Button } from '../components/actions/button/button'
import { CommandPalette, type CommandItem } from '../blocks/navigation/command-palette/command-palette'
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
import { Center, Column, Muted } from './stage'

const commands: CommandItem[] = [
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

const note = (id: string, name: string, title: string, description: string, time: string, read = false) => ({ id, title, description, time, read, actor: { name, photo: v2Avatar(name) } })

function NotificationDemo() {
  return (
    <Center style={{ gap: 'var(--space-1)' }}>
      <NotificationCenter notifications={[
        note('1', 'Emma Collins', 'Emma mentioned you', 'Can you check the pricing copy?', '2m ago'),
        note('2', 'Daniel Kim', 'Deploy finished', 'atlas-web is live on staging.', '18m ago'),
        note('3', 'Ava Mitchell', 'Ava requested a review', 'Checkout summary changes.', '1h ago'),
        note('4', 'Sofia Ramirez', 'Sofia shared a file', 'Brand guidelines.pdf', '3h ago', true),
      ]} />
      <Muted>Open notifications</Muted>
    </Center>
  )
}

function OtpDemo() {
  const [code, setCode] = useState('482')
  return (
    <Center>
      <OtpInput label="Verification code" value={code} onChange={setCode} description="Use the six digit code from your email." />
    </Center>
  )
}

/** Limits a block to the 648px width the reference preview uses. */
function Narrow({ children }: { children: ReactNode }) {
  return <div style={{ width: '100%', maxWidth: 'calc(var(--unit) * 162)', marginInline: 'auto' }}>{children}</div>
}

export const blockDemos: Record<string, ComponentType> = {
  'command-palette': PaletteDemo,
  'page-header': () => <Narrow><PageHeader /></Narrow>,
  'notification-center': NotificationDemo,
  'signup-form': () => <SignupForm />,
  'login-centered': () => <LoginCentered />,
  'otp-input': OtpDemo,
  'plan-comparison': () => <PlanComparison />,
  'comparison-table': () => <Narrow><ComparisonTableBlock /></Narrow>,
  'contact-section': () => <ContactSectionBlock />,
  'cta-section': () => <Narrow><CtaSectionBlock /></Narrow>,
  'faq-section': () => <FaqSectionBlock />,
  'logo-marquee': () => <LogoMarquee />,
  'site-footer': () => <SiteFooterBlock />,
  'stats-band': () => <Narrow><StatsBandBlock /></Narrow>,
  'empty-states': () => <Narrow><EmptyStates /></Narrow>,
}
