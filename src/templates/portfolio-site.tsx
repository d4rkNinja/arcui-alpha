'use client'
import { iconSize } from '../design-system/tokens/tokens'
import { User, Images, Mail, CalendarDays } from 'lucide-react'
import { PageIntro, TemplateShell, type TemplateProps } from './template-shell'
import { TextReveal } from '../components/typography/text-reveal/text-reveal'
import { StoryExpander, type ArticleItem } from '../components/special/story-expander/story-expander'
import { articleArt } from '../components/special/story-expander/story-expander-art'
import { DepthGallery, type DepthGalleryItem } from '../components/special/depth-gallery/depth-gallery'
import { cover } from '../blocks/marketing/gallery-layouts-art'
import { ContactSection, type ContactChannel } from '../blocks/marketing/contact-section/contact-section'
import { CopyButton } from '../components/actions/copy-button/copy-button'
import { FaqSection, type FaqItem } from '../blocks/marketing/faq-section/faq-section'
import styles from './template-shell.module.css'

const projects: DepthGalleryItem[] = [
  { id: 'billing', title: 'Billing console', subtitle: 'Tallyhouse', meta: 'Product design, 2026', image: cover('dashboard', 0) },
  { id: 'onboarding', title: 'Mobile onboarding', subtitle: 'Halcyon', meta: 'Research and prototype, 2025', image: cover('phone', 1) },
  { id: 'reports', title: 'Revenue reports', subtitle: 'Northwind', meta: 'Data visualisation, 2025', image: cover('chart', 2) },
  { id: 'roadmap', title: 'Roadmap board', subtitle: 'Fernway', meta: 'Design system, 2024', image: cover('board', 3) },
  { id: 'inbox', title: 'Support inbox', subtitle: 'Cobalt', meta: 'Product design, 2024', image: cover('chat', 4) },
]

const notes: ArticleItem[] = [
  { id: 'tables', tag: 'Craft', title: 'Tables people can read', meta: '6 min read', image: articleArt.desk, imageAlt: 'A desk with a screen and a lamp', body: <><p>Most tables fail on alignment before they fail on features. Numbers go right, text goes left, and units live in the heading.</p><p>After that, remove one column. The one nobody sorts by is usually the one to lose.</p></> },
  { id: 'handover', tag: 'Process', title: 'A handover that survives Monday', meta: '4 min read', image: articleArt.ridges, imageAlt: 'Layered hills at sunset', body: <><p>I ship a working prototype with the states drawn: empty, loading, error and full. Engineers ask about the rest, so I write that down too.</p></> },
  { id: 'research', tag: 'Research', title: 'Five interviews, one page', meta: '5 min read', image: articleArt.harbour, imageAlt: 'Painted houses beside the water', body: <><p>Each interview ends as three quotes and one decision it changes. If it changes nothing, the question was wrong.</p></> },
  { id: 'states', tag: 'Practice', title: 'Draw the empty state first', meta: '3 min read', image: articleArt.city, imageAlt: 'City buildings in evening light', body: <><p>The first screen a person sees usually has nothing in it. I design that one before the full one, because it has to explain the job on its own.</p></> },
]

const email = 'hello@studiovale.example'
const channels: ContactChannel[] = [
  { value: 'email', label: 'Email', meta: 'Replies within two working days', icon: <Mail size={iconSize.lg} aria-hidden="true" />, detail: <div className={styles.detail}><h3>Send a short brief</h3><p>Say what you are building, who it is for and when you need it.</p><div className={styles.copyRow}><span>{email}</span><CopyButton value={email} label="Copy email" /></div></div> },
  { value: 'call', label: 'Intro call', meta: 'Thirty minutes, no charge', icon: <CalendarDays size={iconSize.lg} aria-hidden="true" />, detail: <div className={styles.detail}><h3>Talk it through</h3><p>Email two times that suit you and I will confirm one. Calls run on weekday afternoons, Lisbon time.</p><div className={styles.copyRow}><span>{email}</span><CopyButton value={email} label="Copy email" /></div></div> },
]

const questions: FaqItem[] = [
  { question: 'What should the brief include?', answer: 'The product, the people who use it, the problem you want solved and the date you need it by. A few sentences on each is enough.' },
  { question: 'How long does a project take?', answer: 'A focused screen or flow takes two to three weeks. A design system takes two to three months.' },
  { question: 'Do you work with our engineers?', answer: 'Yes. I hand over a working prototype with the empty, loading and error states drawn, and stay while it is built.' },
  { question: 'What happens after the intro call?', answer: 'I send a one page plan with scope, dates and a fixed price. Nothing starts until you agree to it.' },
]

export function PortfolioSite({ brand }: TemplateProps) {
  return <TemplateShell layout="site" brand={{ name: 'Studio Vale', accent: 'amber', theme: 'editorial', ...brand }} pages={[
    { id: 'work', label: 'Work', icon: <Images size={iconSize.md} />, ownHeading: true, content: <div className={styles.showcase}>
      <PageIntro title={<TextReveal as="h1" text="Independent designer building calm, precise interfaces." />} lead="Product design and design systems for software teams. Selected sample projects below." />
      <DepthGallery items={projects} label="Selected projects" defaultIndex={2} />
    </div> },
    { id: 'about', label: 'Notes', icon: <User size={iconSize.md} />, ownHeading: true, content: <div className={styles.column}>
      <PageIntro title="Notes on the work" lead="I work alone or alongside your team, from research to a prototype you can click." />
      <StoryExpander items={notes} />
    </div> },
    { id: 'contact', label: 'Contact', icon: <Mail size={iconSize.md} />, content: <>
      <ContactSection variant="channels" title="Start a project" description="Choose how to reach me." channels={channels} />
      <FaqSection title="Before you write" description="What people usually ask first." items={questions} contact={null} />
    </> },
  ]} />
}
