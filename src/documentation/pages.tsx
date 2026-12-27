import { useState } from 'react'
import { motion } from 'motion/react'
import { ElasticIndicator, GlideHighlight } from '../design-system/motion/indicator'
import { enter, item as rise, list, press, lift, pop, collapse, shake, success, draw, staggered, transitions } from '../design-system/motion/presets'
import * as tokens from '../design-system/tokens/tokens'
import { useTheme } from '../design-system/themes/theme-provider'
import { Button } from '../components/actions/button/button'
import { Switch } from '../components/inputs/switch/switch'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { Input } from '../components/inputs/input/input'
import { SearchField } from '../components/inputs/search-field/search-field'
import { ChipGroup } from '../components/inputs/chip-group/chip-group'
import { CodeBlock } from '../components/data-display/code-block/code-block'
import { items, type Item, type Kind } from '../examples/catalog'
import changelog from '../../CHANGELOG.md?raw'
import { installCommand, REGISTRY_URL } from './item-page'
import s from './docs.module.css'

const Page = ({ title, lead, children }: { title: string; lead: string; children?: React.ReactNode }) => (
  <motion.div className={s.page} {...enter}>
    <header className={s.pageHead}><h1 className={s.h1}>{title}</h1><p className={s.lead}>{lead}</p></header>
    {children}
  </motion.div>
)
const Code = ({ children, language = 'bash' }: { children: string; language?: string }) => <CodeBlock code={children} language={language} />
const count = (kind: Kind) => items.filter((i) => i.kind === kind).length

export function Overview() {
  return (
    <Page title="One system for every interface" lead="Components, charts, blocks and templates that share one token file and one motion engine. Install one item or a whole application.">
      <motion.ul className={s.cards} {...staggered} variants={list}>
        {([['components', 'component', 'Components'], ['charts', 'chart', 'Charts'], ['blocks', 'block', 'Blocks'], ['templates', 'template', 'Templates']] as const).map(([path, kind, label]) => (
          <motion.li key={path} variants={rise}><motion.a className={s.card} href={`#/${path}`} {...lift}><span className={s.h1}>{count(kind)}</span><span>{label}</span></motion.a></motion.li>
        ))}
      </motion.ul>
      <Code>{`${installCommand('button')}\n${installCommand('saas-app')}`}</Code>
    </Page>
  )
}

export function GettingStarted() {
  return (
    <Page title="Getting started" lead="Works with Vite, Next.js and any React 19 TypeScript app.">
      <h2 className={s.h2}>1. Initialise</h2>
      <Code>{'npx github:d4rkNinja/arcui-alpha init'}</Code>
      <p>This writes the registry entry to components.json, installs the tokens and motion engine once, adds the agent skills and prints the root setup. After editing the installed tokens.ts, run <code>ui-system tokens</code>.</p>
      <h2 className={s.h2}>2. Wrap your app</h2>
      <Code>{"import { ThemeProvider } from '@/components/ui-system/design-system/themes/theme-provider'\n\n<ThemeProvider initial={{ appearance: 'system', accent: 'pine', density: 'default' }}>\n  <App />\n</ThemeProvider>"}</Code>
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
      <div className={s.toolbar}>
        <SegmentedControl label="Appearance" value={theme.appearance} onValueChange={(v) => theme.set({ appearance: v as typeof theme.appearance })} options={['system', 'light', 'dark'].map((v) => ({ value: v, label: v }))} />
        <SegmentedControl label="Density" value={theme.density} onValueChange={(v) => theme.set({ density: v as typeof theme.density })} options={Object.keys(tokens.density).map((v) => ({ value: v, label: v }))} />
        <SegmentedControl label="Brand shape" value={theme.brand} onValueChange={(v) => theme.set({ brand: v })} options={Object.keys(tokens.brands).map((v) => ({ value: v, label: v }))} />
      </div>
      <ChipGroup label="Accent" multiple={false} value={[theme.accent]} onValueChange={(v) => v[0] && theme.set({ accent: v[0] as typeof theme.accent })} options={Object.keys(tokens.accent).map((a) => ({ value: a, label: a }))} />
      <Switch label="Reduced motion" checked={theme.reducedMotion} onCheckedChange={(v) => theme.set({ reducedMotion: v })} />
      <h2 className={s.h2}>Edit tokens live</h2>
      <div className={s.cols}>
        {['radius-control', 'radius-panel', 'space-4', 'text-sm', 'duration-standard', 'link-accent'].map((t) => <Input key={t} label={`--${t}`} placeholder="CSS value" value={custom[t] ?? ''} onChange={(e) => set(t, e.target.value)} />)}
      </div>
      <Code language="css">{css}</Code>
      <div><Button variant="secondary" onClick={() => Object.keys(custom).forEach((k) => set(k, ''))}>Reset tokens</Button></div>
    </Page>
  )
}

export function Animation() {
  const [run, setRun] = useState(0)
  const [open, setOpen] = useState(true)
  const [tab, setTab] = useState('Day')
  const demos: [string, string, React.ReactNode][] = [
    ['press', 'Instant feedback and button press', <motion.button key="p" type="button" className={s.chip} {...press}>Press me</motion.button>],
    ['lift', 'Hover lift for cards', <motion.div key="l" className={s.card} {...lift}>Hover me</motion.div>],
    ['enter', 'Smooth entrance and exit', <motion.div key="e" className={s.card} {...enter}>Entrance</motion.div>],
    ['pop', 'Overlay and menu pop', <motion.div key="o" className={s.card} {...pop}>Pop</motion.div>],
    ['staggered', 'Staggered entrance', <motion.ul key="s" className={s.chips} {...staggered} style={{ padding: 0, listStyle: 'none' }}>{['One', 'Two', 'Three'].map((x) => <motion.li key={x} variants={rise} className={s.chip}>{x}</motion.li>)}</motion.ul>],
    ['collapse', 'Expand and collapse', <div key="c"><Button type="button" variant="secondary" size="sm" aria-expanded={open} onClick={() => setOpen(!open)}>Toggle</Button>{open && <motion.div {...collapse} style={{ overflow: 'hidden' }}><p>Revealed content.</p></motion.div>}</div>],
    ['success', 'Success feedback', <motion.div key="ok" className={s.card} {...success}>Saved</motion.div>],
    ['shake', 'Error feedback', <motion.div key="no" className={s.card} {...shake}>Check this field</motion.div>],
    ['draw', 'Drawn confirmation and chart lines', <svg key="d" viewBox="0 0 24 24" width="48" aria-hidden="true"><motion.path d="M5 13l4 4L19 7" fill="none" stroke="var(--success)" strokeWidth="2" {...draw} /></svg>],
    ['layout', 'Shared layout and morphing', <motion.div key="m" layout transition={transitions.layout} className={s.card} style={{ width: run % 2 ? '100%' : '50%' }}>Morph</motion.div>],
    // reuse-ok: these demos show the motion primitives on plain elements
    ['elastic indicator', 'The selected item: the leading edge arrives first', <div key="ei" className={s.tabsDemo}><ElasticIndicator selector='[aria-pressed="true"]' className={s.tabsPill} />{['Day', 'Week', 'Quarter'].map((x) => <button key={x} type="button" aria-pressed={tab === x} onClick={() => setTab(x)}>{x}</button>)}</div>],
    ['glide highlight', 'The row under the pointer or keyboard', <ul key="gh" className={s.rows}><GlideHighlight hover="li" className={s.navHighlight} />{['Overview', 'Invoices', 'Settings'].map((x) => <li key={x}>{x}</li>)}</ul>],
  ]
  return (
    <Page title="Animation system" lead="One engine in src/design-system/motion. Every item spreads these presets, so timing and direction match everywhere.">
      <div><Button onClick={() => setRun(run + 1)}>Replay all</Button></div>
      <div className={s.cols}>{demos.map(([name, label, demo]) => <section key={name}><h2 className={s.h2}>{name}</h2><p className={s.muted}>{label}</p><div key={run}>{demo}</div></section>)}</div>
      <h2 className={s.h2}>Durations, delays, distances and scales</h2>
      {/* reuse-ok: a static token reference table with no sorting or selection */}
      <div className={s.cols}>{([['Duration (s)', tokens.duration], ['Delay (s)', tokens.delay], ['Distance (px)', tokens.distance], ['Scale', tokens.scale]] as const).map(([title, values]) => <div key={title} className={s.tableWrap}><table className={s.table}><thead><tr><th>{title}</th><th>Value</th></tr></thead><tbody>{Object.entries(values).map(([k, v]) => <tr key={k}><td><code>{k}</code></td><td><code>{v}</code></td></tr>)}</tbody></table></div>)}</div>
      <h2 className={s.h2}>Springs</h2>
      {/* reuse-ok: a static token reference table with no sorting or selection */}
      <div className={s.tableWrap} tabIndex={0} role="region" aria-label="Spring presets"><table className={s.table}><tbody>{Object.entries(tokens.spring).map(([k, v]) => <tr key={k}><td><code>{k}</code></td><td><code>{JSON.stringify(v)}</code></td></tr>)}</tbody></table></div>
    </Page>
  )
}

export function Listing({ title, lead, kinds, animated }: { title: string; lead: string; kinds: Kind[]; animated?: boolean }) {
  const [category, setCategory] = useState('all')
  const [origin, setOrigin] = useState('all')
  const [query, setQuery] = useState('')
  const pool = items.filter((i) => kinds.includes(i.kind) && (!animated || i.category === 'motion' || i.category === 'typography' || i.category === 'special'))
  const categories = ['all', ...new Set(pool.map((i) => i.category))].sort()
  const shown = pool.filter((i: Item) => (category === 'all' || i.category === category) && (origin === 'all' || i.origin === origin) && `${i.title} ${i.name}`.toLowerCase().includes(query.toLowerCase()))
  return (
    <Page title={title} lead={lead}>
      <SearchField label={`Filter ${title.toLowerCase()}`} placeholder={`Filter ${pool.length} items`} value={query} onValueChange={setQuery} resultCount={shown.length} />
      <ChipGroup label="Category" multiple={false} value={[category]} onValueChange={(v) => setCategory(v[0] ?? 'all')} options={categories.map((c) => ({ value: c, label: c }))} />
      <div><SegmentedControl label="Origin" value={origin} onValueChange={setOrigin} options={[{ value: 'all', label: 'All sources' }, { value: 'arc', label: 'Arc (MIT)' }, { value: 'original', label: 'Original' }]} /></div>
      <p className={s.muted} role="status">{shown.length} shown</p>
      <ul className={s.cards}>
        {shown.map((i) => <li key={i.name}><motion.a className={s.card} href={`#/item/${i.name}`} {...lift}><strong>{i.title}</strong><span className={s.muted}>{i.category}</span>{i.description && <span className={s.muted}>{i.description}</span>}</motion.a></li>)}
      </ul>
    </Page>
  )
}

export function Installation() {
  return (
    <Page title="Installation guides" lead="The registry is shadcn compatible. Items pull in their own utilities, tokens, motion presets and packages.">
      <h2 className={s.h2}>Register the namespace</h2>
      <Code>{`{ "registries": { "@ui-system": "${REGISTRY_URL}/{name}.json" } }`}</Code>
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
    <Page title="AI integration" lead="Project skills teach coding agents to find, install and compose these items instead of writing new UI.">
      <Code>{'/ui-system Build an animated analytics dashboard.'}</Code>
      <p>The ui-system skill inspects the project, searches registry/index.json, installs items, applies tokens and motion, composes the feature, then runs the checks. Supporting skills cover discovery, design system rules, animation, charts, responsive layout, accessibility and templates. The <code>ui-catalog-components</code> and <code>ui-catalog-blocks</code> skills say when to use each item, and hold one reference file per item with its props, tokens, density, motion and anti-patterns. They are plain Markdown and Node, so any agent or editor can use them; they live in <code>.agents/skills</code> and <code>.claude/skills</code>.</p>
      <h2 className={s.h2}>Verification skills</h2>
      <Code>{'node .agents/skills/ui-verify-tokens/scripts/check-tokens.mjs src\nnode .agents/skills/ui-verify-reuse/scripts/check-reuse.mjs src\nnode .agents/skills/ui-verify-motion/scripts/check-motion.mjs src\nnode .agents/skills/ui-visual-review/scripts/visual.mjs --base http://localhost:5173\nnode .agents/skills/ui-responsive/scripts/responsive.mjs --base http://localhost:5173\nnode .agents/skills/ui-accessibility/scripts/accessibility.mjs --base http://localhost:5173'}</Code>
      <p>The browser checks need Playwright in the project.</p>
    </Page>
  )
}

export const Changelog = () => <Page title="Changelog" lead="Release notes."><pre className={s.code} tabIndex={0} style={{ whiteSpace: 'pre-wrap' }}>{changelog}</pre></Page>
