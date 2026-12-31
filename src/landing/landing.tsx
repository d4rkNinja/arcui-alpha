import { Layers, Moon, Sun } from 'lucide-react'
import { motion, useScroll } from 'motion/react'
import { Button } from '../components/actions/button/button'
import { useTheme } from '../design-system/themes/theme-provider'
import { iconSize } from '../design-system/tokens/tokens'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { AiSection, Browse, Facts, Footer, Install } from './closing'
import { Hero, WhatItIs } from './hero-and-basics'
import { MotionSection } from './motion-section'
import { go } from './scroll'
import { Showcase } from './showcase'
import { Theming } from './theming'
import s from './landing.module.css'

const links: [string, string][] = [['what', 'Overview'], ['showcase', 'Showcase'], ['motion', 'Motion'], ['theming', 'Theming'], ['ai', 'AI'], ['install', 'Install']]

function Header() {
  const theme = useTheme()
  const reduced = useReducedMotion()
  const { scrollYProgress } = useScroll()
  return (
    <header className={s.header}>
      <div className={s.headerRow}>
        <a className={s.brand} href="#/"><Layers size={iconSize.lg} aria-hidden />UI System</a>
        <nav className={s.nav} aria-label="Sections">
          {links.map(([id, label]) => <button key={id} type="button" className={s.navLink} onClick={() => go(id)}>{label}</button>)}
        </nav>
        <div className={s.headerEnd}>
          <Button variant="secondary" size="sm" onClick={() => { window.location.hash = '#/getting-started' }}>Docs</Button>
          <Button iconOnly variant="ghost" size="sm" aria-label={theme.resolved === 'dark' ? 'Use light theme' : 'Use dark theme'} onClick={() => theme.set({ appearance: theme.resolved === 'dark' ? 'light' : 'dark' })}>
            {theme.resolved === 'dark' ? <Sun size={iconSize.md} aria-hidden /> : <Moon size={iconSize.md} aria-hidden />}
          </Button>
        </div>
      </div>
      {!reduced && <motion.div className={s.progress} style={{ scaleX: scrollYProgress }} aria-hidden />}
    </header>
  )
}

/** The default route. Every section is a real library component; heavy demos mount when they near the viewport. */
export function Landing() {
  return (
    <div className={s.page}>
      <a className={s.skip} href="#landing-main" onClick={(e) => { e.preventDefault(); document.getElementById('landing-main')?.focus() }}>Skip to content</a>
      <Header />
      <main id="landing-main" tabIndex={-1} className={s.main}>
        <Hero />
        <WhatItIs />
        <Showcase />
        <MotionSection />
        <Theming />
        <AiSection />
        <Install />
        <Facts />
        <Browse />
      </main>
      <Footer />
    </div>
  )
}
