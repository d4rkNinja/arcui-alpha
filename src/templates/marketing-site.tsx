'use client'
import { iconSize } from '../design-system/tokens/tokens'
import { House, Tag, Mail } from 'lucide-react'
import { TemplateShell, type TemplateProps } from './template-shell'
import { CtaSection } from '../blocks/marketing/cta-section/cta-section'
import { StatsBand } from '../blocks/marketing/stats-band/stats-band'
import { CustomerLogos } from '../blocks/marketing/customer-logos'
import { TestimonialStories, type Perspective } from '../blocks/marketing/testimonial-stories'
import { PricingCalculator } from '../blocks/billing/pricing-calculator'
import { FaqSection } from '../blocks/marketing/faq-section/faq-section'
import { ContactSection } from '../blocks/marketing/contact-section/contact-section'
import { SiteFooter } from '../blocks/marketing/site-footer/site-footer'

const stories: Perspective[] = [
  { id: 'sofia', name: 'Sofia Lindqvist', role: 'Finance lead, Northwind', quote: 'Invoices go out the morning the cycle closes, and each line traces back to events.' },
  { id: 'daniel', name: 'Daniel Okafor', role: 'Head of support, Halcyon', quote: 'When a customer asks about a charge, I can show the requests behind it.' },
  { id: 'hana', name: 'Hana Kobayashi', role: 'Platform engineer, Fernway', quote: 'Sending an event twice is safe, so our retry code stayed short.' },
]

export function MarketingSite({ brand }: TemplateProps) {
  const name = brand?.name ?? 'Tallyhouse'
  return <TemplateShell layout="site" brand={{ name, accent: 'rose', ...brand }} pages={[
    { id: 'home', label: 'Product', icon: <House size={iconSize.md} />, content: (go) => <>
      <CtaSection primaryAction={{ label: 'Start free trial', onClick: () => go('pricing') }} secondaryAction={{ label: 'Talk to sales', onClick: () => go('contact') }} />
      <StatsBand />
      <CustomerLogos count={640} title="Where {count} teams meter their usage" />
      <TestimonialStories items={stories} caption="Sample customer stories" />
      <SiteFooter brand={{ name }} newsletter={null} onNavigate={(link) => { if (link.label === 'Pricing') go('pricing'); else if (link.label === 'Contact') go('contact') }} />
    </> },
    { id: 'pricing', label: 'Pricing', icon: <Tag size={iconSize.md} />, content: (go) => <><PricingCalculator /><FaqSection title="Questions about billing" contact={{ label: 'Still have a question?', description: 'Our team replies within a day.', onClick: () => go('contact') }} /></> },
    { id: 'contact', label: 'Contact', icon: <Mail size={iconSize.md} />, content: <ContactSection /> },
  ]} />
}
