'use client'
import { iconSize } from '../design-system/tokens/tokens'
import { House, Tag, CircleHelp } from 'lucide-react'
import { TemplateShell, type TemplateProps } from './template-shell'
import { CtaSection } from '../blocks/marketing/cta-section/cta-section'
import { StatsBand } from '../blocks/marketing/stats-band/stats-band'
import { CustomerLogos } from '../blocks/marketing/customer-logos'
import { TestimonialStories } from '../blocks/marketing/testimonial-stories'
import { PricingCalculator } from '../blocks/billing/pricing-calculator'
import { FaqSection } from '../blocks/marketing/faq-section/faq-section'
import { SiteFooter } from '../blocks/marketing/site-footer/site-footer'

export function MarketingSite({ brand }: TemplateProps) {
  return <TemplateShell brand={{ name: 'Northwind', accent: 'rose', ...brand }} pages={[
    { id: 'home', label: 'Home', description: 'The landing page a visitor sees first.', icon: <House size={iconSize.md} />, content: <><CtaSection /><StatsBand /><CustomerLogos /><TestimonialStories /><SiteFooter /></> },
    { id: 'pricing', label: 'Pricing', description: 'Work out a price for your team size.', icon: <Tag size={iconSize.md} />, content: <PricingCalculator /> },
    { id: 'faq', label: 'FAQ', description: 'Answers to common questions.', icon: <CircleHelp size={iconSize.md} />, content: <FaqSection /> },
  ]} />
}
