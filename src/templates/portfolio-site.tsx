'use client'
import { iconSize } from '../design-system/tokens/tokens'
import { User, Images, Mail } from 'lucide-react'
import { TemplateShell, type TemplateProps } from './template-shell'
import { TextReveal } from '../components/typography/text-reveal/text-reveal'
import { StoryExpander } from '../components/special/story-expander/story-expander'
import { DepthGallery } from '../components/special/depth-gallery/depth-gallery'
import { ContactSection } from '../blocks/marketing/contact-section/contact-section'
import { Panel } from '../components/kit/kit'

export function PortfolioSite({ brand }: TemplateProps) {
  return <TemplateShell brand={{ name: 'Studio Vale', accent: 'amber', theme: 'editorial', ...brand }} pages={[
    { id: 'about', label: 'About', description: 'Who the studio is and what it writes about.', icon: <User size={iconSize.md} />, content: <Panel><TextReveal text="Independent designer building calm, precise interfaces." /><StoryExpander /></Panel> },
    { id: 'work', label: 'Work', description: 'Selected projects.', icon: <Images size={iconSize.md} />, content: <Panel title="Selected work"><DepthGallery /></Panel> },
    { id: 'contact', label: 'Contact', description: 'Start a conversation.', icon: <Mail size={iconSize.md} />, content: <ContactSection /> },
  ]} />
}
