'use client'
import { useState } from 'react'
import { iconSize } from '../design-system/tokens/tokens'
import { House, Tag, Mail } from 'lucide-react'
import { TemplateShell, type TemplateProps } from './template-shell'
import styles from './template-shell.module.css'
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

/** The product page. Footer links without a page in this template say so instead of doing nothing. */
function Product({ name, go }: { name: string; go: (id: string) => void }) {
  const [sample, setSample] = useState('')
  const follow = (link: { label: string }) => {
    if (link.label === 'Pricing') go('pricing')
    else if (link.label === 'Contact') go('contact')
    else if (link.label === name) window.scrollTo({ top: 0 })
    else setSample(`${link.label} is a sample link. This template has Product, Pricing and Contact pages.`)
  }
  return <>
    <CtaSection primaryAction={{ label: 'Start free trial', onClick: () => go('pricing') }} secondaryAction={{ label: 'Talk to sales', onClick: () => go('contact') }} />
    <StatsBand />
    <CustomerLogos count={640} title="Where {count} teams meter their usage" />
    <TestimonialStories items={stories} caption="Sample customer stories" />
    <SiteFooter brand={{ name }} newsletter={null} onNavigate={follow} />
    <p className={styles.footNote} role="status">{sample}</p>
  </>
}

export function MarketingSite({ brand }: TemplateProps) {
  const name = brand?.name ?? 'Tallyhouse'
  return <TemplateShell layout="site" brand={{ name, accent: 'rose', ...brand }} pages={[
    { id: 'home', label: 'Product', icon: <House size={iconSize.md} />, content: (go) => <Product name={name} go={go} /> },
    { id: 'pricing', label: 'Pricing', icon: <Tag size={iconSize.md} />, content: (go) => <><PricingCalculator /><FaqSection title="Questions about billing" contact={{ label: 'Still have a question?', description: 'Our team replies within a day.', onClick: () => go('contact') }} /></> },
    { id: 'contact', label: 'Contact', icon: <Mail size={iconSize.md} />, content: <ContactSection /> },
  ]} />
}
