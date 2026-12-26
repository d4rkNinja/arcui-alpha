'use client'
import { User, Images, Mail } from 'lucide-react'
import { TemplateShell, type TemplateProps } from './template-shell'
import { TextReveal } from '../components/typography/text-reveal/text-reveal'
import { StoryExpander } from '../components/special/story-expander/story-expander'
import { DepthGallery } from '../components/special/depth-gallery/depth-gallery'
import { ContactSection } from '../blocks/marketing/contact-section/contact-section'
import { Panel } from '../components/kit/kit'

export function PortfolioSite({ brand }: TemplateProps) {
  return <TemplateShell brand={{ name: 'Studio Vale', accent: 'amber', theme: 'editorial', ...brand }} pages={[
    { id: 'about', label: 'About', icon: <User size={16} />, content: <Panel><TextReveal text="Independent designer building calm, precise interfaces." /><StoryExpander /></Panel> },
    { id: 'work', label: 'Work', icon: <Images size={16} />, content: <Panel title="Selected work"><DepthGallery /></Panel> },
    { id: 'contact', label: 'Contact', icon: <Mail size={16} />, content: <ContactSection /> },
  ]} />
}
