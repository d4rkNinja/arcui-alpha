import { Bookmark, ChevronLeft, ChevronRight, Expand, RotateCcw, SlidersHorizontal, Smartphone } from 'lucide-react'
import { CopyButton } from '../components/actions/copy-button/copy-button'
import { iconSize } from '../design-system/tokens/tokens'
import { Collapse } from '../components/kit/kit'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { enter } from '../design-system/motion/presets'
import { useTheme } from '../design-system/themes/theme-provider'
import { Button } from '../components/actions/button/button'
import { CodeBlock } from '../components/data-display/code-block/code-block'
import { SortableDataTable } from '../components/data-display/sortable-data-table/sortable-data-table'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { Switch } from '../components/inputs/switch/switch'
import { findItem, items, sources, type Item } from '../examples/catalog'
import { variantDemos } from '../examples/variants'
import guidance from '../registry/guidance.json'
import arcFree from '../registry/arc-free.json'
import useCases from '../registry/use-cases.json'
import { docComment, parseProps } from './props'
import s from './docs.module.css'

export const REGISTRY_URL = 'https://d4rkninja.github.io/arcui-alpha/r'
export const installCommand = (name: string) => `npx shadcn@latest add @ui-system/${name}`
const widths = ['fit', '320', '375', '768', '1024', '1440']
const pascal = (n: string) => n.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join('')

function dependencies(source: string) {
  const found = [...source.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1])
  return {
    packages: [...new Set(found.filter((f) => !f.startsWith('.')))].sort(),
    local: [...new Set(found.filter((f) => f.startsWith('.')).map((f) => f.split('/').pop()!))].sort(),
  }
}

const sections = ['Preview', 'Installation', 'Usage', 'Props', 'Accessibility', 'Motion', 'Use it when', 'Avoid', 'Dependencies', 'Related', 'Source']
const anchor = (label: string) => label.toLowerCase().replaceAll(' ', '-')
type SavedProps = { saved: boolean; toggle: () => void }

function Outline({ name }: { name: string }) {
  const [active, setActive] = useState('Preview')
  const reduced = useReducedMotion()
  useEffect(() => {
    const target = new URLSearchParams(location.hash.split('?')[1]).get('section')
    if (target) requestAnimationFrame(() => document.getElementById(target)?.scrollIntoView())
    const track = () => {
      const current = sections.filter(label => (document.getElementById(anchor(label))?.getBoundingClientRect().top ?? Infinity) <= window.innerHeight / 4)
      setActive(current.at(-1) ?? 'Preview')
    }
    window.addEventListener('scroll', track, { passive: true })
    return () => window.removeEventListener('scroll', track)
  }, [])
  return <nav className={s.outline} aria-label="On this page">
    <p>On this page</p>
    {sections.map(label => <a key={label} href={`#/item/${name}?section=${anchor(label)}`}
      aria-current={label === active ? 'location' : undefined}
      onClick={event => {
        event.preventDefault()
        const section = document.getElementById(anchor(label))
        section?.focus({ preventScroll: true })
        section?.scrollIntoView({ behavior: reduced ? 'instant' : 'smooth' })
      }}>{label}</a>)}
  </nav>
}

export function ItemPage({ name, ...actions }: { name: string } & SavedProps) {
  const item = findItem(name)
  if (!item) return <p>No item called {name}.</p>
  return <ItemView key={item.name} item={item} {...actions} />
}

function ItemView({ item, saved, toggle }: { item: Item } & SavedProps) {
  const theme = useTheme()
  const [panel, setPanel] = useState('preview')
  const [settings, setSettings] = useState(false)
  const index = items.indexOf(item)
  const category = item.category === 'ai' ? 'AI components' : item.kind[0].toUpperCase() + item.kind.slice(1) + 's'
  const [width, setWidth] = useState('fit')
  // The preview follows the app theme and density until the visitor picks otherwise.
  const [modeOverride, setModeOverride] = useState<string | null>(null)
  const [densityOverride, setDensityOverride] = useState<string | null>(null)
  const mode = modeOverride ?? theme.resolved
  const density = densityOverride ?? theme.density
  const [reduced, setReduced] = useState(theme.reducedMotion)
  const [replay, setReplay] = useState(0)
  const [view, setView] = useState('demo')
  const [source, setSource] = useState('')
  useEffect(() => {
    let alive = true
    void sources[item.path]?.().then((code) => alive && setSource(code))
    return () => { alive = false }
  }, [item])

  const meta = arcFree.find((m) => m.name === item.name)
  const component = meta?.exports[0] ?? pascal(item.name)
  const props = parseProps(source, component)
  const deps = dependencies(source)
  const advice = useCases[item.name as keyof typeof useCases]
  const general = guidance[item.kind]
  const description = item.description || docComment(source, component) || advice?.use || general.summary
  const query = new URLSearchParams({ focus: '1', theme: mode, density, accent: theme.accent, brand: theme.brand, ...(reduced ? { motion: 'reduced' } : {}), ...(view === 'variants' ? { view } : {}) })
  const [frameHeight, setFrameHeight] = useState(0)
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return
      const data = event.data as { type?: string; name?: string; height?: number }
      if (data?.type !== 'preview-height' || data.name !== item.name || !Number.isFinite(data.height) || !data.height) return
      // Inline disclosures grow with the document, even when several variants are open.
      setFrameHeight(item.category === 'disclosure' ? data.height : Math.min(data.height, 1200))
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [item.name, item.path, item.category])
  const importPath = `@/components/ui-system/${item.path.replace('../', '').replace('.tsx', '')}`
  const usage = `import { ${component} } from '${importPath}'\n\nexport function Example() {\n  return <${component}${props.filter((p) => !p.optional).map((p) => ` ${p.name}={${p.name}}`).join('')} />\n}`
  const companion = item.name === 'sidebar' ? 'sidebar-shell' : item.name === 'sidebar-shell' ? 'sidebar' : undefined
  const related = [
    ...items.filter(i => i.name === companion),
    ...items.filter(i => i.category === item.category && i.kind === item.kind && i.name !== item.name),
  ].slice(0, 6)

  return (
    <>
    <motion.article className={`${s.page} ${s.article}`} {...enter}>
      <header className={s.itemHead} id="preview" tabIndex={-1}>
        <div className={s.topLine}>
          <div className={s.crumb}><a href={item.category === 'ai' ? '#/ai-library' : `#/${item.kind}s`}>{category}</a><ChevronRight size={iconSize.sm} />{item.title}</div>
          <div className={s.pager}>
            <span>{index + 1} of {items.length}</span>
            {[-1, 1].map(direction => {
              const next = items[(index + direction + items.length) % items.length]
              const Icon = direction < 0 ? ChevronLeft : ChevronRight
              return <a key={direction} aria-label={`${direction < 0 ? 'Previous' : 'Next'} item, ${next.title}`} href={`#/item/${next.name}`}><Icon size={iconSize.sm} /></a>
            })}
          </div>
        </div>
        <div className={s.topLine}>
          <h1 className={s.h1}>{item.title}</h1>
          <div className={s.itemActions}>
            <Button size="sm" variant="secondary" aria-pressed={saved} onClick={toggle}><Bookmark size={iconSize.sm} fill={saved ? 'currentColor' : 'none'} />{saved ? 'Saved' : 'Save'}</Button>
            <CopyButton label="Copy page" value={window.location.href} />
          </div>
        </div>
        <p className={s.lead}>{description}</p>
        <div className={s.command}><span aria-hidden="true">$</span><code>{installCommand(item.name)}</code><CopyButton variant="plain" iconOnly value={installCommand(item.name)} label="Copy install command" /></div>
      </header>

      <section aria-label="Live preview" className={s.workbench}>
        <div className={s.topLine}>
          <SegmentedControl label="Display" value={panel} onValueChange={setPanel} options={[{value: 'preview', label: 'Preview'}, {value: 'code', label: 'Code'}]} />
          {panel === 'preview' && <div className={s.itemActions}>
            <Button size="sm" iconOnly variant="ghost" title="Replay animation" aria-label="Replay animation" onClick={() => setReplay(replay + 1)}><RotateCcw size={iconSize.md} /></Button>
            <Button size="sm" iconOnly variant="ghost" title="Preview settings" aria-label="Preview settings" aria-expanded={settings} onClick={() => setSettings(!settings)}><SlidersHorizontal size={iconSize.md} /></Button>
            <Button size="sm" iconOnly variant="ghost" title="Mobile preview" aria-label="Mobile preview" aria-pressed={width === '375'} onClick={() => setWidth(width === '375' ? 'fit' : '375')}><Smartphone size={iconSize.md} /></Button>
            <Button size="sm" iconOnly variant="ghost" title="Open full screen" aria-label="Open full screen" onClick={() => window.open(`#/preview/${item.name}?${query}`, '_blank', 'noopener')}><Expand size={iconSize.md} /></Button>
          </div>}
        </div>
        {panel === 'code' && <CodeBlock code={source} language="tsx" maxLines={32} lineNumbers />}
        <div hidden={panel !== 'preview'}>
        <Collapse open={settings}>
        <div className={s.toolbar}>
          {variantDemos[item.name] && <SegmentedControl label="Preview" value={view} onValueChange={setView} options={[{ value: 'demo', label: 'Demo' }, { value: 'variants', label: 'Variants and sizes' }]} />}
          <SegmentedControl label="Viewport width" value={width} onValueChange={setWidth} options={widths.map((w) => ({ value: w, label: w === '375' ? '375 mobile' : w === 'fit' ? 'Fit' : w }))} />
          <SegmentedControl label="Appearance" value={mode} onValueChange={setModeOverride} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
          <SegmentedControl label="Density" value={density} onValueChange={setDensityOverride} options={['compact', 'default', 'comfortable'].map((d) => ({ value: d, label: d }))} />
          <Switch label="Reduced motion" checked={reduced} onCheckedChange={setReduced} />
        </div>
        </Collapse>
        <div className={s.frameWrap}>
          <iframe key={`${replay}${query}`} className={s.frame} data-flow={item.category === 'disclosure' || undefined} title={width === 'fit' ? `${item.title} preview` : `${item.title} preview at ${width} pixels`} style={{ width: width === 'fit' ? '100%' : `${width}px`, ...(frameHeight ? { height: `${frameHeight}px` } : {}) }} src={`#/preview/${item.name}?${query}`} />
        </div>
        </div>
      </section>

      <section tabIndex={-1} id="installation"><h2 className={s.h2}>Installation</h2>
        <CodeBlock code={installCommand(item.name)} language="bash" filename="Terminal" />
        <p className={s.muted}>Add <code>{`"@ui-system": "${REGISTRY_URL}/{name}.json"`}</code> to <code>registries</code> in components.json, or run <code>npx github:d4rkNinja/arcui-alpha init</code>.</p>
      </section>

      <section tabIndex={-1} id="usage"><h2 className={s.h2}>Usage</h2>
        <CodeBlock code={usage} language="tsx" filename="example.tsx" />
        {meta?.usage && (<><h3>Example from the upstream docs</h3><CodeBlock code={meta.usage.replaceAll('@/components/arc', '@/components/ui-system/components')} language="tsx" filename="upstream-example.tsx" /></>)}
      </section>

      <section tabIndex={-1} id="props"><h2 className={s.h2}>Props</h2>
        {props.length ? (
          <SortableDataTable caption="Props" rowKey="name" rows={props.map((p) => ({ name: `${p.name}${p.optional ? '' : ' *'}`, type: p.type, defaultValue: p.defaultValue ?? '', note: p.note ?? '' }))} columns={[{ key: 'name', label: 'Prop' }, { key: 'type', label: 'Type' }, { key: 'defaultValue', label: 'Default' }, { key: 'note', label: 'Notes' }]} />
        ) : <p className={s.muted}>This item takes no props of its own, or forwards native element attributes.</p>}
      </section>

      <div className={s.referenceTopics}>
        <section tabIndex={-1} id="accessibility"><h2 className={s.h2}>Accessibility</h2><ul>{(meta?.accessibility.length ? meta.accessibility : general.accessibility).map((a) => <li key={a}>{a}</li>)}</ul></section>
        <section tabIndex={-1} id="motion"><h2 className={s.h2}>Motion</h2><ul>{(meta?.motion.length ? meta.motion : general.motion).map((a) => <li key={a}>{a}</li>)}</ul></section>
        <section tabIndex={-1} id="use-it-when"><h2 className={s.h2}>Use it when</h2><ul>{(meta?.whenToUse.length ? meta.whenToUse : advice ? [advice.use] : general.whenToUse).map((a) => <li key={a}>{a}</li>)}</ul></section>
        <section tabIndex={-1} id="avoid"><h2 className={s.h2}>Avoid</h2><ul>{(meta?.whenNotToUse.length ? meta.whenNotToUse : advice ? [advice.avoid] : general.antiPatterns).map((a) => <li key={a}>{a}</li>)}</ul></section>
        <section tabIndex={-1} id="dependencies"><h2 className={s.h2}>Dependencies</h2><p>Packages: {deps.packages.join(', ') || 'none'}</p><p>Internal: {deps.local.join(', ') || 'none'}</p></section>
        <section tabIndex={-1} id="related"><h2 className={s.h2}>Related</h2><ul>{related.map((r) => <li key={r.name}><a href={`#/item/${r.name}`}>{r.title}</a></li>)}</ul></section>
      </div>

      <section tabIndex={-1} id="source"><h2 className={s.h2}>Source</h2>
        <CodeBlock code={source} language="tsx" maxLines={40} lineNumbers />
      </section>
    </motion.article>
    <Outline name={item.name} />
    </>
  )
}
