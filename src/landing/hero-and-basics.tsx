import { useState } from 'react'
import { motion } from 'motion/react'
import { Button } from '../components/actions/button/button'
import { Switch } from '../components/inputs/switch/switch'
import { StatusDot } from '../components/data-display/status-dot/status-dot'
import { AnimatedCounter } from '../components/data-display/animated-counter/animated-counter'
import { enter, pop, reveal } from '../design-system/motion/presets'
import { accent, color, density, duration, spring } from '../design-system/tokens/tokens'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { items } from '../examples/catalog'
import HeroLive from './hero-live'
import { Reveal, WordReveal } from './reveal'
import { go } from './scroll'
import s from './landing.module.css'

const count = (kind: string) => items.filter((i) => i.kind === kind).length

export function Hero() {
  return (
    <section className={s.hero} aria-labelledby="hero-title">
      <div className={s.heroCopy}>
        <h1 id="hero-title" className={s.display}>
          <WordReveal immediate text="One token source and one motion engine for every interface" />
        </h1>
        <p className={s.heroLead}>
          A React component library of {items.length} items that all read the same design tokens and the same motion presets. Add any of them to your project with the shadcn CLI. The workspace beside this text is built from the library and runs live.
        </p>
        <div className={s.actions}>
          <Button onClick={() => { window.location.hash = '#/components' }}>Browse components</Button>
          <Button variant="secondary" onClick={() => go('install')}>Install with the CLI</Button>
        </div>
        <ul className={s.stats} aria-label="What the library contains">
          {([['component', 'components'], ['chart', 'charts'], ['block', 'blocks'], ['template', 'templates']] as const).map(([kind, label]) => (
            <li key={kind}><AnimatedCounter animateOnView value={count(kind)} size="md" label={label} /></li>
          ))}
        </ul>
      </div>
      <div className={s.heroLive}><HeroLive /></div>
    </section>
  )
}

/** Cards that stack as you scroll: each one sticks below the one before it. */
export function WhatItIs() {
  return (
    <section id="what" className={s.section} aria-labelledby="what-title">
      <header className={s.head}>
        <h2 id="what-title" className={s.h2} tabIndex={-1}><WordReveal text="Two sources of truth, everything else reads from them" /></h2>
        <Reveal as="p" className={s.sub} index={1}>Change a value once and every component follows. Nothing in the library carries its own colour, size or timing.</Reveal>
      </header>
      <div className={s.stack}>
        <article className={s.stackCard} style={{ '--n': 0 } as React.CSSProperties}>
          <div className={s.stackText}>
            <h3 className={s.h3}>One token source</h3>
            <p>
              <code>src/design-system/tokens/tokens.ts</code> holds colour, spacing, radius, type, density and motion values. A script turns it into CSS variables. Components use semantic names such as <code>--surface</code> and <code>--accent</code>, and a checker rejects literal values.
            </p>
            <dl className={s.facts}>
              <div><dt>Accents</dt><dd><AnimatedCounter animateOnView value={Object.keys(accent).length} /></dd></div>
              <div><dt>Densities</dt><dd><AnimatedCounter animateOnView value={Object.keys(density).length} /></dd></div>
              <div><dt>Semantic colours</dt><dd><AnimatedCounter animateOnView value={Object.keys(color.light).length} /></dd></div>
            </dl>
          </div>
          <TokenProof />
        </article>
        <article className={s.stackCard} style={{ '--n': 1 } as React.CSSProperties}>
          <div className={s.stackText}>
            <h3 className={s.h3}>One motion engine</h3>
            <p>
              Named presets such as <code>enter</code>, <code>pop</code> and <code>swap</code> sit on a small set of springs and durations. Use a preset and the motion matches the rest of the system. Every preset has a reduced motion branch.
            </p>
            <dl className={s.facts}>
              <div><dt>Springs</dt><dd><AnimatedCounter animateOnView value={Object.keys(spring).length} /></dd></div>
              <div><dt>Durations</dt><dd><AnimatedCounter animateOnView value={Object.keys(duration).length} /></dd></div>
            </dl>
          </div>
          <PresetProof />
        </article>
        <article className={s.stackCard} style={{ '--n': 2 } as React.CSSProperties}>
          <div className={s.stackText}>
            <h3 className={s.h3}>Copy what you need</h3>
            <p>
              Each item installs with its dependencies into your own source. You own the files. Imports inside the library are relative, so a copied item works in any project.
            </p>
            <div className={s.actions}>
              <Button variant="secondary" size="sm" onClick={() => go('install')}>See the command</Button>
            </div>
          </div>
          <CopyProof />
        </article>
      </div>
    </section>
  )
}

function TokenProof() {
  const [on, setOn] = useState(true)
  return (
    <div className={s.proof} aria-label="Components reading the same tokens">
      <div className={s.proofBody}>
        <div className={s.proofRow}>
          <Button size="sm">Primary</Button>
          <Button size="sm" variant="secondary">Secondary</Button>
          <Button size="sm" variant="soft">Soft</Button>
        </div>
        <div className={s.proofRow}>
          <Switch label="Notifications" checked={on} onCheckedChange={setOn} />
          <StatusDot status="online" label="Sample" size="sm" />
        </div>
      </div>
      <p className={s.sample}>All three use <code>--accent</code>. Try the accent picker in the theming section.</p>
    </div>
  )
}

const presets = { enter, pop, reveal } as const
function PresetProof() {
  const reduced = useReducedMotion()
  const [name, setName] = useState<keyof typeof presets>('enter')
  const [n, setN] = useState(0)
  const preset = presets[name]
  return (
    <div className={s.proof}>
      <div className={s.proofRow} role="group" aria-label="Preset">
        {(Object.keys(presets) as (keyof typeof presets)[]).map((key) => (
          <Button key={key} size="sm" variant={key === name ? 'soft' : 'secondary'} aria-pressed={key === name} onClick={() => { setName(key); setN((v) => v + 1) }}>{key}</Button>
        ))}
        <Button size="sm" variant="ghost" onClick={() => setN((v) => v + 1)}>Replay</Button>
      </div>
      <div className={s.presetStage}>
        <motion.div key={`${name}-${n}`} className={s.presetCard} {...(reduced ? {} : { initial: preset.initial, animate: preset.animate, transition: preset.transition })}>
          <strong>{name}</strong>
          <span>A card arriving with the {name} preset.</span>
        </motion.div>
      </div>
    </div>
  )
}

function CopyProof() {
  return (
    <div className={s.proof}>
      <pre className={s.tree} aria-label="Files copied into your project"><code>{'src/components/ui-system/\n  design-system/\n    tokens/tokens.ts\n    motion/presets.ts\n  components/actions/button/\n    button.tsx\n    button.module.css'}</code></pre>
      <p className={s.sample}>Layout of an installed Button. The folder name comes from the CLI.</p>
    </div>
  )
}