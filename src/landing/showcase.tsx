import { useState } from 'react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/disclosure/tabs/tabs'
import { findItem } from '../examples/catalog'
import { LazyMount, Reveal, WordReveal } from './reveal'
import s from './landing.module.css'

const tabs = [
  { value: 'filter-toolbar', label: 'Filter toolbar', text: 'Filters as chips, an add menu that becomes a bottom sheet on phones, and a search that grows from an icon.' },
  { value: 'sortable-data-table', label: 'Table', text: 'Sort, select and scan large rows. Column headers are buttons and the sort order is announced.' },
  { value: 'line-chart', label: 'Chart', text: 'A line chart with a crosshair, a keyboard path through every point and a data table for screen readers.' },
  { value: 'parallel-execution-timeline', label: 'Agent timeline', text: 'Parallel agent steps on a shared time axis, for runs that take longer than one request.' },
] as const

function Demo({ name }: { name: string }) {
  const item = findItem(name)
  if (!item) return <p className={s.sample}>This item is not in the catalogue yet.</p>
  const Component = item.Demo
  return <Component />
}

export function Showcase() {
  const [tab, setTab] = useState<string>(tabs[0].value)
  const current = tabs.find((t) => t.value === tab) ?? tabs[0]
  return (
    <section id="showcase" className={s.section} aria-labelledby="showcase-title">
      <header className={s.head}>
        <h2 id="showcase-title" className={s.h2} tabIndex={-1}><WordReveal text="Real components, not screenshots" /></h2>
        <Reveal as="p" className={s.sub} index={1}>Each tab mounts the item from the library when you open it. Use it the way you would in your app.</Reveal>
      </header>
      <Reveal index={2}>
        <Tabs value={tab} onValueChange={setTab}>
          <div className={s.tabsRow}>
            <div className={s.tabsScroll}>
              <TabsList aria-label="Showcase items">
                {tabs.map((t) => <TabsTrigger key={t.value} value={t.value}>{t.label}</TabsTrigger>)}
              </TabsList>
            </div>
            <a className={s.link} href={`#/item/${current.value}`}>Open {current.label.toLowerCase()} in the docs</a>
          </div>
          <p className={s.tabText}>{current.text}</p>
          {tabs.map((t) => (
            <TabsContent key={t.value} value={t.value}>
              <div className={s.stage}>
                <LazyMount height="var(--landing-stage-min)"><Demo name={t.value} /></LazyMount>
              </div>
            </TabsContent>
          ))}
        </Tabs>
      </Reveal>
    </section>
  )
}
