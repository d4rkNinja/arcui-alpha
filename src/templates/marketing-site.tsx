'use client'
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
    { id: 'home', label: 'Home', icon: <House size={16} />, content: <><CtaSection /><StatsBand /><CustomerLogos /><TestimonialStories /><SiteFooter /></> },
    { id: 'pricing', label: 'Pricing', icon: <Tag size={16} />, content: <PricingCalculator /> },
    { id: 'faq', label: 'FAQ', icon: <CircleHelp size={16} />, content: <FaqSection /> },
  ]} />
}
