import { RotateCcw } from 'lucide-react'
import { Suspense, useEffect, useRef, useState } from 'react'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { AnimatePresence, motion } from 'motion/react'
import { ElasticIndicator, GlideHighlight } from '../design-system/motion/indicator'
import { cascade, page, enter, item as rise, press, lift, pop, collapse, shake, success, draw, staggered, transitions } from '../design-system/motion/presets'
import * as tokens from '../design-system/tokens/tokens'
import { useTheme } from '../design-system/themes/theme-provider'
import { Button } from '../components/actions/button/button'
import { Switch } from '../components/inputs/switch/switch'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { Input } from '../components/inputs/input/input'
import { SearchField } from '../components/inputs/search-field/search-field'
import { ChipGroup } from '../components/inputs/chip-group/chip-group'
import { CodeBlock } from '../components/data-display/code-block/code-block'
import { MetricCard } from '../components/data-display/metric-card/metric-card'
import { EmptyState } from '../components/feedback/empty-state/empty-state'
import { StatusDot } from '../components/data-display/status-dot/status-dot'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/disclosure/tabs/tabs'
import { findItem, items, searchText, type Item, type Kind } from '../examples/catalog'
import changelog from '../../CHANGELOG.md?raw'
import { installCommand, REGISTRY_URL } from './item-page'
import s from './docs.module.css'

/** `narrow` keeps guides and notes at a reading width instead of stretching across the whole column. */
const Page = ({ title, lead, narrow, children }: { title: string; lead: string; narrow?: boolean; children?: React.ReactNode }) => (
  <motion.div className={narrow ? `${s.page} ${s.guide}` : s.page} {...enter}>
    <header className={s.pageHead}><h1 className={s.h1}>{title}</h1><p className={s.lead}>{lead}</p></header>
    {children}
  </motion.div>
)
const Code = ({ children, language = 'bash', filename = 'Terminal' }: { children: string; language?: string; filename?: string }) => <CodeBlock code={children} language={language} filename={filename} />
const count = (kind: Kind) => items.filter((i) => i.kind === kind).length

/** The panel on the overview: a small workspace composed from the library itself, live and interactive. */
function HeroPanel() {
  const [tab, setTab] = useState('revenue')
  const [status, setStatus] = useState<'idle' | 'loading' | 'success'>('idle')
  const [alerts, setAlerts] = useState(true)
  const weeks = ['Nov 3', 'Nov 10', 'Nov 17', 'Nov 24', 'Dec 1', 'Dec 8', 'Dec 15', 'Dec 22']
  const series: Record<string, { value: number; change: string; trend: number[]; goal: number }> = {
    revenue: { value: 48200, change: '+12% vs last month', trend: [31, 34, 33, 38, 41, 39, 44, 48], goal: 60000 },
    usage: { value: 1840, change: '+6% vs last month', trend: [1520, 1610, 1580, 1690, 1730, 1810, 1790, 1840], goal: 2400 },
    activity: { value: 312, change: '+3% vs last month', trend: [260, 280, 255, 290, 300, 295, 305, 312], goal: 400 },
  }
  const publish = () => {
    setStatus('loading')
    window.setTimeout(() => setStatus('success'), 1100)
    window.setTimeout(() => setStatus('idle'), 3000)
  }
  return (
    <Tabs value={tab} onValueChange={setTab}>
      <div className={s.heroPanel}>
        <div className={s.heroPanelRow}>
          <TabsList aria-label="Panel metric">
            <TabsTrigger value="revenue">Revenue</TabsTrigger>
            <TabsTrigger value="usage">Usage</TabsTrigger>
            <TabsTrigger value="activity">Activity</TabsTrigger>
          </TabsList>
          <span className={s.pushEnd}><StatusDot status="online" label="Sample" size="sm" /></span>
        </div>
        <div>
          {Object.entries(series).map(([key, data]) => (
            <TabsContent key={key} value={key}>
              <MetricCard
                label={key === 'revenue' ? 'Monthly revenue' : key === 'usage' ? 'Active people' : 'Sessions today'}
                value={data.value}
                prefix={key === 'revenue' ? '$' : undefined}
                context="Last 8 weeks"
                change={data.change}
                trend={data.trend}
                trendLabels={weeks}
                goal={data.goal}
              />
            </TabsContent>
          ))}
        </div>
        <div className={s.heroPanelRow}>
          <Button size="sm" status={status} successLabel="Simulated" onClick={publish}>Simulate publish</Button>
          <span className={s.pushEnd}><Switch label="Alerts" checked={alerts} onCheckedChange={setAlerts} /></span>
        </div>
      </div>
    </Tabs>
  )
}

/**
 * A template brands its whole document when it mounts, so its thumbnail runs in a preview frame of its own. Rendered in
 * place it would change, and save, the accent and brand the visitor picked for this site.
 */
function TemplateFrame({ name, title }: { name: string; title: string }) {
  const theme = useTheme()
  const query = new URLSearchParams({ embed: '1', theme: theme.resolved, density: theme.density, ...(theme.reducedMotion ? { motion: 'reduced' } : {}) })
  return <iframe className={s.cropFrame} src={`#/preview/${name}?${query}`} title={`${title} thumbnail`} tabIndex={-1} />
}

/** One item rendered live inside a listing card, inert and cropped. Mounts when it nears the viewport. */
function Thumb({ item }: { item: Item }) {
  const ref = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    const node = ref.current
    if (!node) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        setNear(true)
        observer.disconnect()
      }
    }, { rootMargin: '320px' })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  const Demo = item.Demo
  return (
    <div className={s.crop} ref={ref}>
      <div className={s.cropInner} data-kind={item.kind} inert aria-hidden="true">
        {near && (item.kind === 'template' ? <TemplateFrame name={item.name} title={item.title} /> : (
          <Suspense fallback={<p className={s.cropLoading}>Loading preview</p>}>
            <Demo />
          </Suspense>
        ))}
      </div>
    </div>
  )
}

function categoryLabel(category: string) {
  return category === 'ai' ? 'AI' : category.charAt(0).toUpperCase() + category.slice(1).replaceAll('-', ' ')
}

export function Overview() {
  const reduced = useReducedMotion()
  const arrive = (index: number) => reduced ? {} : { ...enter, transition: cascade(index, 3) }
  return (
    <div className={s.page}>
      <div className={s.hero}>
        <div className={s.heroCopy}>
          <motion.h1 {...arrive(0)}>One system <span className={s.heroSoft}>for every interface</span></motion.h1>
          <motion.p {...arrive(1)} className={s.lead}>Build with components, charts and templates that share the same design tokens and motion presets.</motion.p>
          <motion.ul {...arrive(2)} className={s.heroStats}>
            <li><strong>{count('component')}</strong> components</li>
            <li><strong>{count('chart')}</strong> charts</li>
            <li><strong>{count('block')}</strong> blocks</li>
            <li><strong>{count('template')}</strong> templates</li>
          </motion.ul>
          <motion.div {...arrive(3)} className={s.heroActions}>
            <Button onClick={() => { window.location.hash = '#/getting-started' }}>Get started</Button>
            <Button variant="secondary" onClick={() => { window.location.hash = '#/components' }}>Browse components</Button>
          </motion.div>
        </div>
        <motion.div {...arrive(2)}><HeroPanel /></motion.div>
      </div>
      <section className={s.sectionHead}>
        <h2 className={s.h2}>Everything renders live</h2>
        <p className={s.lead}>Open a preview to try the interactions, inspect the code and install the component.</p>
      </section>
      <Gallery />
    </div>
  )
}

/** Featured items rendered live, inert, inside link cards. The landing page and the docs overview share it. */
export function Gallery() {
  const featured = ['button', 'line-chart', 'dialog', 'kanban', 'command-palette', 'sortable-data-table', 'morph-select', 'animated-counter'].map((n) => findItem(n)).filter((i): i is Item => !!i)
  return (
    <ul className={`${s.previewGrid} ${s.featured}`}>
      {featured.map((i) => (
        <li key={i.name}>
          <div className={s.previewCard}>
            <Thumb item={i} />
            <a className={s.previewMeta} href={`#/item/${i.name}`}><strong>{i.title}</strong><span>{categoryLabel(i.category)}</span></a>
          </div>
        </li>
      ))}
    </ul>
  )
}

export function GettingStarted() {
  return (
    <Page narrow title="Getting started" lead="Works with Vite, Next.js and any React 19 TypeScript app.">
      <h2 className={s.h2}>1. Initialise</h2>
      <Code>{'npx github:d4rkNinja/arcui-alpha init'}</Code>
      <p>This writes the registry entry to components.json, installs the tokens and motion engine once, adds the agent skills and prints the root setup. After editing the installed tokens.ts, run <code>ui-system tokens</code>.</p>
      <h2 className={s.h2}>2. Wrap your app</h2>
      <Code language="tsx" filename="main.tsx">{"import { ThemeProvider } from '@/components/ui-system/design-system/themes/theme-provider'\n\n<ThemeProvider initial={{ appearance: 'system', accent: 'pine', density: 'default' }}>\n  <App />\n</ThemeProvider>"}</Code>
      <h2 className={s.h2}>3. Add what you need</h2>
      <Code>{`${installCommand('dialog')}\n${installCommand('line-chart')}\n${installCommand('saas-app')}`}</Code>
    </Page>
  )
}

export function DesignSystem() {
  const scales: [string, Record<string, string | number>][] = [['Spacing', tokens.space], ['Radius', tokens.radius], ['Control heights', tokens.controlHeight], ['Sizes', tokens.size], ['Font sizes', tokens.fontSize], ['Opacity', tokens.opacity], ['Z index', tokens.zIndex], ['Breakpoints (px)', tokens.breakpoint], ['Accessibility', tokens.accessibility]]
  const densities = Object.keys(tokens.density) as tokens.Density[]
  const densityKeys = [...new Set(densities.flatMap((d) => Object.keys(tokens.density[d])))].filter((k) => !k.startsWith('text-'))
  const base: Record<string, string> = { ...tokens.component, ...Object.fromEntries(Object.entries(tokens.space).map(([k, v]) => [`space-${k}`, v])), ...Object.fromEntries(Object.entries(tokens.controlHeight).map(([k, v]) => [`control-height-${k}`, v])), ...Object.fromEntries(Object.entries(tokens.radius).map(([k, v]) => [`radius-${k}`, v])) }
  const semantic = (Object.keys(tokens.color.light) as (keyof typeof tokens.color.light)[]).filter((k) => !/shadow|gradient|syntax|series|v2|mix/.test(k))
  const shadows = (Object.keys(tokens.color.light) as string[]).filter((k) => k.startsWith('shadow-'))
  return (
    <Page title="Design system" lead="Three tiers in src/design-system/tokens/tokens.ts: primitive ramps, semantic meaning per theme, and component tokens that density changes. CSS is generated from them and motion imports them.">
      <h2 className={s.h2}>1. Primitives</h2>
      <p className={s.muted}>The neutral ramp. Components never reference it directly.</p>
      <div className={s.ramp} role="img" aria-label={`Neutral ramp of ${Object.keys(tokens.neutral).length} steps`}>{Object.entries(tokens.neutral).map(([k, v]) => <span key={k} style={{ background: v }} title={`neutral-${k}`} />)}</div>
      <h2 className={s.h2}>2. Semantic colour</h2>
      <div className={s.tableWrap} tabIndex={0} role="region" aria-label="Colour tokens">
        {/* reuse-ok: a static token reference table with no sorting or selection */}
        <table className={s.table}><thead><tr><th>Token</th><th>Current</th><th>Light</th><th>Dark</th></tr></thead>
          <tbody>{semantic.map((k) => <tr key={k}><td><code>--{k}</code></td><td><span className={s.swatch} style={{ background: `var(--${k})` }} /></td><td><code>{tokens.color.light[k]}</code></td><td><code>{tokens.color.dark[k]}</code></td></tr>)}</tbody>
        </table>
      </div>
      <h2 className={s.h2}>Elevation</h2>
      <div className={s.levels}>{shadows.map((k) => <div key={k} className={s.level} style={{ boxShadow: `var(--${k})` }}><code>--{k}</code></div>)}</div>
      <h2 className={s.h2}>3. Component tokens and density</h2>
      <div className={s.tableWrap} tabIndex={0} role="region" aria-label="Density tokens">
        {/* reuse-ok: a static token reference table with no sorting or selection */}
        <table className={s.table}><thead><tr><th>Token</th>{densities.map((d) => <th key={d}>{d}</th>)}</tr></thead>
          <tbody>{densityKeys.map((k) => <tr key={k}><td><code>--{k}</code></td>{densities.map((d) => <td key={d}><code>{tokens.density[d][k] ?? base[k]}</code></td>)}</tr>)}</tbody>
        </table>
      </div>
      <h2 className={s.h2}>Scales</h2>
      <div className={s.cols}>
        {scales.map(([title, values]) => (
          // reuse-ok: a static token reference table with no sorting or selection
          <section key={title}><h3>{title}</h3><div className={s.tableWrap}><table className={s.table}><tbody>{Object.entries(values).map(([k, v]) => <tr key={k}><td><code>{k}</code></td><td><code>{v}</code></td></tr>)}</tbody></table></div></section>
        ))}
      </div>
    </Page>
  )
}
const capital = (value: string) => value.charAt(0).toUpperCase() + value.slice(1)
/** A visible name above a control. The control keeps the same accessible name, so the text is hidden from readers. */
const ThemeField = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className={s.themeField}><span className={s.fieldLabel} aria-hidden="true">{label}</span>{children}</div>
)

export function Themes() {
  const theme = useTheme()
  const [custom, setCustom] = useState<Record<string, string>>({})
  const set = (name: string, value: string) => {
    if (value) document.documentElement.style.setProperty(`--${name}`, value)
    else document.documentElement.style.removeProperty(`--${name}`)
    setCustom((c) => ({ ...c, [name]: value }))
  }
  const css = `:root {\n${Object.entries(custom).filter(([, v]) => v).map(([k, v]) => `  --${k}: ${v};`).join('\n')}\n}`
  return (
    <Page title="Themes" lead="Appearance, accent, density, brand shape and motion apply to everything on this site at once.">
      <section className={s.themeControls} aria-label="Theme controls">
        <div className={s.themeFields}>
          <ThemeField label="Appearance">
            <SegmentedControl label="Appearance" value={theme.appearance} onValueChange={(v) => theme.set({ appearance: v as typeof theme.appearance })} options={['system', 'light', 'dark'].map((v) => ({ value: v, label: capital(v) }))} />
          </ThemeField>
          <ThemeField label="Density">
            <SegmentedControl label="Density" value={theme.density} onValueChange={(v) => theme.set({ density: v as typeof theme.density })} options={Object.keys(tokens.density).map((v) => ({ value: v, label: capital(v) }))} />
          </ThemeField>
          <ThemeField label="Brand shape">
            <SegmentedControl label="Brand shape" value={theme.brand} onValueChange={(v) => theme.set({ brand: v })} options={Object.keys(tokens.brands).map((v) => ({ value: v, label: capital(v) }))} />
          </ThemeField>
        </div>
        <ThemeField label="Accent">
          <ChipGroup label="Accent" multiple={false} value={[theme.accent]} onValueChange={(v) => v[0] && theme.set({ accent: v[0] as typeof theme.accent })} options={Object.keys(tokens.accent).map((a) => ({ value: a, label: capital(a) }))} />
        </ThemeField>
        <Switch label="Reduced motion" checked={theme.reducedMotion} onCheckedChange={(v) => theme.set({ reducedMotion: v })} />
      </section>
      <section className={s.sectionHead} aria-label="Live preview of the current theme">
        <h2 className={s.h2}>Every choice, everywhere at once</h2>
        <p className={s.muted}>Sample data.</p>
        <div className={s.proofGrid}>
          <MetricCard label="Monthly revenue" value={48200} prefix="$" context="Last 8 weeks" change="+12% vs last month" trend={[31, 34, 33, 38, 41, 39, 44, 48]} goal={60000} />
          <div className={s.proofCard}>
            <strong className={s.proofTitle}>Publish report</strong>
            <Input label="Report name" defaultValue="Weekly revenue" />
            <Switch label="Email the team" defaultChecked />
            <div className={s.proofActions}>
              <Button size="sm">Publish</Button>
              <Button size="sm" variant="soft">Save draft</Button>
              <Button size="sm" variant="ghost">Cancel</Button>
            </div>
          </div>
          <div className={s.proofCard}>
            <strong className={s.proofTitle}>Team status</strong>
            <ul className={s.proofList}>
              {([['online', 'Emma Collins', 'In the studio'], ['busy', 'Ava Mitchell', 'In a review'], ['away', 'Noah Park', 'Back Monday'], ['offline', 'Owen Blake', 'On leave']] as const).map(([status, name, note]) => (
                <li key={name} className={s.proofRow}><StatusDot status={status} size="sm" /><span>{name}</span><span className={`${s.muted} ${s.pushEnd}`}>{note}</span></li>
              ))}
            </ul>
          </div>
        </div>
      </section>
      <h2 className={s.h2}>Edit tokens live</h2>
      <div className={s.cols}>
        {['radius-control', 'radius-panel', 'space-4', 'text-sm', 'duration-standard', 'link-accent'].map((t) => <Input key={t} label={`--${t}`} placeholder="CSS value" value={custom[t] ?? ''} onChange={(e) => set(t, e.target.value)} />)}
      </div>
      <Code language="css" filename="overrides.css">{css}</Code>
      <div><Button variant="secondary" onClick={() => Object.keys(custom).forEach((k) => set(k, ''))}>Reset tokens</Button></div>
    </Page>
  )
}

export function Animation() {
  const reduced = useReducedMotion()
  const [run, setRun] = useState(0)
  const [replays, setReplays] = useState<Record<string, number>>({})
  const replayable = ['enter', 'pop', 'staggered', 'success', 'shake', 'draw']
  const [open, setOpen] = useState(true)
  const [tab, setTab] = useState('Day')
  const [wide, setWide] = useState(false)
  const [step, setStep] = useState(0)
  const demos: [string, string, React.ReactNode][] = [
    ['page', 'Move between steps', <div key="steps" className={s.stepDemo}>
      <div className={s.stepValue} aria-live="polite">
        <AnimatePresence initial={false} mode="popLayout" custom={step ? 1 : -1}>
          <motion.div
            key={step}
            {...(reduced ? {} : page(step ? 1 : -1))}
            variants={{ leaving: (direction: number) => page(direction).exit }}
            exit={reduced ? undefined : 'leaving'}
          >{step ? '2. Review' : '1. Details'}</motion.div>
        </AnimatePresence>
      </div>
      <Button size="sm" variant="secondary" onClick={() => setStep(step ? 0 : 1)}>{step ? 'Back' : 'Next'}</Button>
    </div>],
    ['press', 'Instant feedback and button press', <motion.button key="p" type="button" className={s.chip} {...(reduced ? {} : press)}>Press me</motion.button>],
    ['lift', 'Hover lift for cards', <motion.div key="l" className={s.card} {...(reduced ? {} : lift)}>Hover me</motion.div>],
    ['enter', 'Smooth entrance and exit', <motion.div key="e" className={s.card} {...(reduced ? {} : enter)}>Entrance</motion.div>],
    ['pop', 'Overlay and menu pop', <motion.div key="o" className={s.card} {...(reduced ? {} : pop)}>Pop</motion.div>],
    ['staggered', 'Staggered entrance', <motion.ul key="s" className={s.chips} {...(reduced ? {} : staggered)} style={{ padding: 0, listStyle: 'none' }}>{['One', 'Two', 'Three'].map((x) => <motion.li key={x} variants={rise} className={s.chip}>{x}</motion.li>)}</motion.ul>],
    ['collapse', 'Expand and collapse', <div key="c"><Button type="button" variant="secondary" size="sm" aria-expanded={open} onClick={() => setOpen(!open)}>Toggle</Button><AnimatePresence>{open && <motion.div key="details" {...(reduced ? {} : collapse)} style={{ overflow: 'hidden' }}><p>Revealed content.</p></motion.div>}</AnimatePresence></div>],
    ['success', 'Success feedback', <motion.div key="ok" className={s.card} {...(reduced ? {} : success)}>Saved</motion.div>],
    ['shake', 'Error feedback', <motion.div key="no" className={s.card} {...(reduced ? {} : shake)}>Check this field</motion.div>],
    ['draw', 'Drawn confirmation and chart lines', <svg key="d" viewBox="0 0 24 24" width="48" aria-hidden="true"><motion.path d="M5 13l4 4L19 7" fill="none" stroke="var(--success)" strokeWidth="2" {...(reduced ? {} : draw)} /></svg>],
    ['layout', 'Resize the panel', <div key="m"><Button size="sm" variant="secondary" onClick={() => setWide(!wide)}>Resize</Button><motion.div layout={!reduced} transition={transitions.layout} className={s.card} style={{ height: 'auto', marginTop: 'var(--space-2)', width: wide ? '100%' : '50%' }}>Morph</motion.div></div>],
    // reuse-ok: these demos show the motion primitives on plain elements
    ['elastic indicator', 'The selected item: the leading edge arrives first', <div key="ei" className={s.tabsDemo}><ElasticIndicator selector='[aria-pressed="true"]' className={s.tabsPill} />{['Day', 'Week', 'Quarter'].map((x) => <button key={x} type="button" aria-pressed={tab === x} onClick={() => setTab(x)}>{x}</button>)}</div>],
    ['glide highlight', 'The row under the pointer or keyboard', <ul key="gh" className={s.rows}><GlideHighlight selector="li:focus-visible" hover="li" className={s.navHighlight} />{['Overview', 'Invoices', 'Settings'].map((x) => <li tabIndex={0} key={x}>{x}</li>)}</ul>],
  ]
  return (
    <Page title="Animation system" lead="Try the motion presets used across the library. Replay a single example or run them together.">
      <div><Button onClick={() => { setRun(run + 1); setWide(!wide); setStep(step ? 0 : 1) }}>Replay all</Button></div>
      <div className={s.motionGrid}>
        {demos.map(([name, label, demo]) => (
          <section key={name} className={s.demoCard}>
            <header className={s.demoHead}>
              <h2 className={s.h2}>{name}</h2>
              {replayable.includes(name) && !reduced && (
                <Button iconOnly variant="ghost" size="sm" aria-label={`Replay ${name}`}
                  onClick={() => setReplays(previous => ({ ...previous, [name]: (previous[name] ?? 0) + 1 }))}>
                  <RotateCcw size={tokens.iconSize.md} />
                </Button>
              )}
            </header>
            <p className={s.muted}>{label}</p>
            <div className={s.demoStage}><div key={replayable.includes(name) ? `${run}-${replays[name] ?? 0}` : name}>{demo}</div></div>
          </section>
        ))}
      </div>
      <h2 className={s.h2}>Durations, delays, distances and scales</h2>
      {/* reuse-ok: a static token reference table with no sorting or selection */}
      <div className={s.cols}>{([['Duration (s)', tokens.duration], ['Delay (s)', tokens.delay], ['Distance (px)', tokens.distance], ['Scale', tokens.scale]] as const).map(([title, values]) => <div key={title} className={s.tableWrap}><table className={s.table}><thead><tr><th>{title}</th><th>Value</th></tr></thead><tbody>{Object.entries(values).map(([k, v]) => <tr key={k}><td><code>{k}</code></td><td><code>{v}</code></td></tr>)}</tbody></table></div>)}</div>
      <h2 className={s.h2}>Springs</h2>
      {/* reuse-ok: a static token reference table with no sorting or selection */}
      <div className={s.tableWrap} tabIndex={0} role="region" aria-label="Spring presets"><table className={s.table}><tbody>{Object.entries(tokens.spring).map(([k, v]) => <tr key={k}><td><code>{k}</code></td><td><code>{JSON.stringify(v)}</code></td></tr>)}</tbody></table></div>
    </Page>
  )
}

export function Listing({ title, lead, kinds, animated, ai }: { title: string; lead: string; kinds: Kind[]; animated?: boolean; ai?: boolean }) {
  const [category, setCategory] = useState('all')
  const [origin, setOrigin] = useState('all')
  const [query, setQuery] = useState('')
  const pool = items.filter((i) => kinds.includes(i.kind) && (!ai || i.ai) && (!animated || i.category === 'motion' || i.category === 'typography' || i.category === 'special'))
  const categories = ['all', ...[...new Set(pool.map((i) => i.category))].sort()]
  const shown = pool.filter((i: Item) => (category === 'all' || i.category === category) && (origin === 'all' || i.origin === origin) && searchText(i).includes(query.trim().toLowerCase()))
  return (
    <Page title={title} lead={lead}>
      <div className={s.catalogFilters}>
        <SearchField label={`Filter ${title.toLowerCase()}`} placeholder={`Filter ${pool.length} items`} value={query} onValueChange={setQuery} resultCount={shown.length} />
        {!ai && <ChipGroup label="Category" multiple={false} value={[category]} onValueChange={(v) => setCategory(v[0] ?? 'all')} options={categories.map((c) => ({ value: c, label: categoryLabel(c) }))} />}
        <div className={s.catalogSummary}>
          <SegmentedControl label="Origin" value={origin} onValueChange={setOrigin} options={[{ value: 'all', label: 'All sources' }, { value: 'arc', label: 'Arc (MIT)' }, { value: 'original', label: 'Original' }]} />
          <p className={s.muted} role="status">{shown.length ? `${shown.length} of ${pool.length}` : 'No matches'}</p>
        </div>
      </div>
      {!shown.length && <EmptyState title="No items match" description="Try a shorter search, or another category or source." action={<Button variant="secondary" onClick={() => { setQuery(''); setCategory('all'); setOrigin('all') }}>Clear filters</Button>} />}
      <ul className={s.previewGrid}>
        {shown.map((i) => (
          <li key={i.name}>
            <div className={s.previewCard}>
              <Thumb item={i} />
              <a className={s.previewMeta} href={`#/item/${i.name}`}>
                <span className={s.previewTitle}><strong>{i.title}</strong><span>{categoryLabel(i.category)}</span></span>
                {i.description && <span className={s.previewDescription}>{i.description}</span>}
                {i.aka.length > 0 && <span className={s.previewAlias}>Arc: {i.aka[0]}</span>}
              </a>
            </div>
          </li>
        ))}
      </ul>
    </Page>
  )
}

export function Installation() {
  return (
    <Page narrow title="Installation guides" lead="The registry is shadcn compatible. Items pull in their own utilities, tokens, motion presets and packages.">
      <h2 className={s.h2}>Register the namespace</h2>
      <Code language="json" filename="components.json">{`{ "registries": { "@ui-system": "${REGISTRY_URL}/{name}.json" } }`}</Code>
      <h2 className={s.h2}>Vite</h2>
      <Code>{`npm create vite@latest my-app -- --template react-ts\ncd my-app\nnpx github:d4rkNinja/arcui-alpha init\n${installCommand('button')}`}</Code>
      <h2 className={s.h2}>Next.js</h2>
      <Code>{`npx create-next-app@latest my-app\ncd my-app\nnpx github:d4rkNinja/arcui-alpha init\n${installCommand('admin-dashboard')}`}</Code>
      <p>In Next.js, render the ThemeProvider and interactive items from a file that starts with <code>"use client"</code>.</p>
      <h2 className={s.h2}>Local registry</h2>
      <p>Until the site is published, build and serve the registry from a clone and point components.json at it.</p>
      <Code>{'npm run registry\nnpx vite preview --port 4173\n# "@ui-system": "http://localhost:4173/r/{name}.json"'}</Code>
    </Page>
  )
}

export function AiIntegration() {
  return (
    <Page narrow title="AI integration" lead="Project skills teach coding agents to find, install and compose these items instead of writing new UI.">
      <h2 className={s.h2}>Install with skills.sh</h2>
      <Code>{'npx skills add d4rkNinja/arcui-alpha --skill arc-ui'}</Code>
      <p>Select your agent or add <code>-g</code> for all projects. Restart your agent and use <code>$arc-ui</code> in Codex or <code>/arc-ui</code> in Claude Code. The skill includes the guides, catalogues and checks. Update it with <code>npx skills update arc-ui</code>.</p>
      <Code language="text" filename="Agent prompt">{'$arc-ui Build a searchable multi-select filter toolbar with a calendar.'}</Code>
      <h2 className={s.h2}>Separate project skills</h2>
      <p>The ui-system skill inspects the project, searches registry/index.json, installs items, applies tokens and motion, composes the feature, then runs the checks. Supporting skills cover discovery, design system rules, animation, charts, responsive layout, accessibility and templates. The <code>ui-catalog-components</code> and <code>ui-catalog-blocks</code> skills say when to use each item, and hold one reference file per item with its props, tokens, density, motion and anti-patterns. They are plain Markdown and Node, so any agent or editor can use them; they live in <code>.agents/skills</code> and <code>.claude/skills</code>.</p>
      <h2 className={s.h2}>Update separate project skills</h2>
      <p>Install missing files and see which existing files differ. Review those files before using <code>--overwrite</code> to replace them. Your components and dependencies stay unchanged.</p>
      <Code>{'npx github:d4rkNinja/arcui-alpha skills'}</Code>
      <p>Use <code>ui-navigation</code> to choose between a standalone <a href="#/item/sidebar">Sidebar</a> and a complete <a href="#/item/sidebar-shell">Sidebar Shell</a>, connect routes and check mobile navigation.</p>
      <Code language="text" filename="Agent prompt">{'$ui-navigation Connect my workspace routes to a compact rail with mobile tabs.'}</Code>
      <h2 className={s.h2}>Verification skills</h2>
      <Code>{'node .agents/skills/ui-verify-tokens/scripts/check-tokens.mjs src\nnode .agents/skills/ui-verify-reuse/scripts/check-reuse.mjs src\nnode .agents/skills/ui-verify-motion/scripts/check-motion.mjs src\nnode .agents/skills/ui-visual-review/scripts/visual.mjs --base http://localhost:5173\nnode .agents/skills/ui-responsive/scripts/responsive.mjs --base http://localhost:5173\nnode .agents/skills/ui-accessibility/scripts/accessibility.mjs --base http://localhost:5173'}</Code>
      <p>The browser checks need Playwright in the project.</p>
    </Page>
  )
}

/** Renders the release notes markdown as styled prose: headings, bold, links, bullets and code spans. */
function Markdown({ md }: { md: string }) {
  const inline = (text: string, keyBase: string): React.ReactNode[] => {
    const parts: React.ReactNode[] = []
    let rest = text
    let k = 0
    const pattern = /\[([^\]]+)\]\(([^)]+)\)|\*\*([^*]+)\*\*|`([^`]+)`/
    while (rest) {
      const m = rest.match(pattern)
      if (!m || m.index === undefined) { parts.push(rest); break }
      if (m.index > 0) parts.push(rest.slice(0, m.index))
      if (m[1] !== undefined) parts.push(<a key={keyBase + k++} href={m[2]}>{m[1]}</a>)
      else if (m[3] !== undefined) parts.push(<strong key={keyBase + k++}>{m[3]}</strong>)
      else if (m[4] !== undefined) parts.push(<code key={keyBase + k++}>{m[4]}</code>)
      rest = rest.slice(m.index + m[0].length)
    }
    return parts
  }
  const nodes: React.ReactNode[] = []
  const lines = md.split('\n')
  let list: string[] = []
  const flush = (key: string) => {
    if (list.length) { nodes.push(<ul key={key} className={s.mdList}>{list.map((item, i) => <li key={i}>{inline(item, key + i)}</li>)}</ul>); list = [] }
  }
  lines.forEach((line, i) => {
    const key = `l${i}`
    if (line.startsWith('- ')) { list.push(line.slice(2)); return }
    flush(`${key}u`)
    if (line.startsWith('### ')) nodes.push(<h3 key={key}>{inline(line.slice(4), key)}</h3>)
    else if (line.startsWith('## ')) nodes.push(<h2 key={key} className={s.h2}>{inline(line.slice(3), key)}</h2>)
    else if (line.startsWith('# ')) return
    else if (line.trim()) nodes.push(<p key={key}>{inline(line, key)}</p>)
  })
  flush('end')
  return <article className={s.prose}>{nodes}</article>
}

export const Changelog = () => <Page narrow title="Changelog" lead="Release notes."><Markdown md={changelog} /></Page>
