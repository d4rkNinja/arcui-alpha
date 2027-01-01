import { useState } from 'react'
import { Button } from '../components/actions/button/button'
import { CopyButton } from '../components/actions/copy-button/copy-button'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { findItem, items } from '../examples/catalog'
import { installCommand, REGISTRY_URL } from '../documentation/item-page'
import { LazyMount, Reveal, WordReveal } from './reveal'
import { Gallery } from '../documentation/pages'
import { facts } from './measured'
import s from './landing.module.css'

function Demo({ name }: { name: string }) {
  const item = findItem(name)
  if (!item) return null
  const Component = item.Demo
  return <Component />
}

export function AiSection() {
  const ai = items.filter((i) => i.ai)
  const picks = [
    ['approval-workflow', 'Approval workflow', 'Pauses a run until a person approves each risky step.'],
    ['tool-call-inspector', 'Tool call inspector', 'Shows the arguments, result and timing of every tool call in a run.'],
  ] as const
  return (
    <section id="ai" className={s.section} aria-labelledby="ai-title">
      <header className={s.head}>
        <h2 id="ai-title" className={s.h2} tabIndex={-1}><WordReveal text="Components for agents that do real work" /></h2>
        <Reveal as="p" className={s.sub} index={1}>
          {ai.length} AI items cover prompts, streamed answers, tool calls, approvals, memory and recovery. They run on sample data here and take your own through props.
        </Reveal>
      </header>
      <div className={s.aiGrid}>
        {picks.map(([name, title, text], i) => (
          <Reveal key={name} index={i} className={s.aiCard}>
            <h3 className={s.h3}>{title}</h3>
            <p className={s.aiText}>{text}</p>
            <div className={s.stage}><LazyMount height="var(--landing-stage-min)"><Demo name={name} /></LazyMount></div>
            <a className={s.link} href={`#/item/${name}`}>Open {title.toLowerCase()} in the docs</a>
          </Reveal>
        ))}
      </div>
      <Reveal index={2}><a className={s.link} href="#/ai-library">Browse all {ai.length} AI items</a></Reveal>
    </section>
  )
}

const examples = ['button', 'filter-toolbar', 'line-chart', 'saas-app']

export function Install() {
  const [name, setName] = useState(examples[0])
  const init = 'npx github:d4rkNinja/arcui-alpha init'
  const add = installCommand(name)
  return (
    <section id="install" className={s.section} aria-labelledby="install-title">
      <header className={s.head}>
        <h2 id="install-title" className={s.h2} tabIndex={-1}><WordReveal text="Install it with the shadcn CLI" /></h2>
        <Reveal as="p" className={s.sub} index={1}>Set up once, then add items one at a time. The files land in your project with their dependencies.</Reveal>
      </header>
      <ol className={s.steps}>
        <Reveal as="li" index={0}>
          <h3 className={s.h4}>Set up the project</h3>
          <p>Writes the registry entry to <code>components.json</code>, installs the tokens and motion engine, and adds the agent skills.</p>
          <div className={s.stepEnd}>
            <Command value={init} label="Copy setup command" />
            <p className={s.sample}>Run it once in the root of your project.</p>
          </div>
        </Reveal>
        <Reveal as="li" index={1}>
          <h3 className={s.h4}>Add an item</h3>
          <p>Pick an example. The command copies that item and whatever it depends on.</p>
          <div className={s.stepChoice}>
            <SegmentedControl label="Example item" value={name} onValueChange={setName} overflow="scroll" options={examples.map((n) => ({ value: n, label: n }))} />
          </div>
          <div className={s.stepEnd}>
            <Command value={add} label="Copy add command" />
            <p className={s.sample}>The registry lives at <code>{REGISTRY_URL}</code>. Pick any name from the docs.</p>
          </div>
        </Reveal>
      </ol>
    </section>
  )
}

function Command({ value, label }: { value: string; label: string }) {
  return (
    <div className={s.command}>
      <span aria-hidden="true">$</span>
      <code>{value}</code>
      <CopyButton variant="plain" iconOnly value={value} label={label} />
    </div>
  )
}

export function Facts() {
  // Nothing is shown until figures have been measured. An empty or pending card is not a fact.
  if (!facts.rows.length) return null
  return (
    <section id="facts" className={s.section} aria-labelledby="facts-title">
      <header className={s.head}>
        <h2 id="facts-title" className={s.h2} tabIndex={-1}><WordReveal text="What we measured" /></h2>
        <Reveal as="p" className={s.sub} index={1}>Figures from the {facts.date} run on this page, in Chromium with Playwright. Run the same checks on your own build before you rely on them.</Reveal>
      </header>
      <ul className={s.factList}>
        {facts.rows.map((row, i) => (
          <Reveal as="li" key={row.label} index={i}>
            <span className={s.factValue}>{row.value}</span>
            <span className={s.factLabel}>{row.label}</span>
            <span className={s.sample}>{row.note}</span>
          </Reveal>
        ))}
      </ul>
    </section>
  )
}

export function Browse() {
  return (
    <section id="browse" className={s.section} aria-labelledby="browse-title">
      <header className={s.head}>
        <h2 id="browse-title" className={s.h2} tabIndex={-1}><WordReveal text="Open any item and try it" /></h2>
        <Reveal as="p" className={s.sub} index={1}>Each card is the real item, shown inert. Open one to use it, read the props and copy the install command.</Reveal>
      </header>
      <Gallery />
    </section>
  )
}

export function Footer() {
  const links: [string, string][] = [['Getting started', '#/getting-started'], ['Design system', '#/design-system'], ['Animation system', '#/animation'], ['Components', '#/components'], ['Charts', '#/charts'], ['Templates', '#/templates'], ['Changelog', '#/changelog']]
  return (
    <footer className={s.footer}>
      <div className={s.footerRow}>
        <p>UI System. Components, tokens and motion for React 19.</p>
        <nav aria-label="Footer"><ul>{links.map(([label, href]) => <li key={href}><a href={href}>{label}</a></li>)}</ul></nav>
      </div>
      <p className={s.sample}>MIT licensed. Some items are vendored from Arc and credited in THIRD_PARTY_NOTICES.md.</p>
      <Button variant="ghost" size="sm" onClick={() => window.scrollTo({ top: 0 })}>Back to top</Button>
    </footer>
  )
}
