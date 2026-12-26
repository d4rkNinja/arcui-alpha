import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { enter } from '../design-system/motion/presets'
import { useTheme } from '../design-system/themes/theme-provider'
import { Button } from '../components/actions/button/button'
import { CopyButton } from '../components/actions/copy-button/copy-button'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { Switch } from '../components/inputs/switch/switch'
import { findItem, items, sources, type Item } from '../examples/catalog'
import { variantDemos } from '../examples/variants'
import guidance from '../registry/guidance.json'
import arcFree from '../registry/arc-free.json'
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

export function ItemPage({ name }: { name: string }) {
  const item = findItem(name)
  if (!item) return <p>No item called {name}.</p>
  return <ItemView key={item.name} item={item} />
}

function ItemView({ item }: { item: Item }) {
  const theme = useTheme()
  const [width, setWidth] = useState('fit')
  const [mode, setMode] = useState<string>(theme.resolved)
  const [density, setDensity] = useState<string>(theme.density)
  const [reduced, setReduced] = useState(theme.reducedMotion)
  const [replay, setReplay] = useState(0)
  const [view, setView] = useState('demo')
  const [source, setSource] = useState('')
  useEffect(() => {
    let alive = true
    void sources[item.path]?.().then((code) => alive && setSource(code))
    return () => { alive = false }
  }, [item.path])

  const meta = arcFree.find((m) => m.name === item.name)
  const component = meta?.exports[0] ?? (item.name === 'inbox' ? 'InboxScreen' : pascal(item.name))
  const props = parseProps(source, component)
  const deps = dependencies(source)
  const general = guidance[item.kind]
  const description = item.description || docComment(source, component) || general.summary
  const query = new URLSearchParams({ theme: mode, density, accent: theme.accent, brand: theme.brand, ...(reduced ? { motion: 'reduced' } : {}), ...(view === 'variants' ? { view } : {}) })
  const importPath = `@/components/ui-system/${item.path.replace('../', '').replace('.tsx', '')}`
  const usage = `import { ${component} } from '${importPath}'\n\nexport function Example() {\n  return <${component}${props.filter((p) => !p.optional).map((p) => ` ${p.name}={${p.name}}`).join('')} />\n}`
  const related = items.filter((i) => i.category === item.category && i.kind === item.kind && i.name !== item.name).slice(0, 6)

  return (
    <motion.article className={s.page} {...enter}>
      <header>
        <h1 className={s.h1}>{item.title}</h1>
        <p className={s.lead}>{description}</p>
        <p className={s.muted}>{item.kind}, {item.category}, {item.origin === 'arc' ? 'vendored from Arc (MIT)' : 'original'}</p>
      </header>

      <section aria-label="Live preview">
        <div className={s.toolbar} style={{ marginBottom: 'var(--space-3)' }}>
          {variantDemos[item.name] && <SegmentedControl label="Preview" value={view} onValueChange={setView} options={[{ value: 'demo', label: 'Demo' }, { value: 'variants', label: 'Variants and sizes' }]} />}
          <SegmentedControl label="Viewport width" value={width} onValueChange={setWidth} options={widths.map((w) => ({ value: w, label: w === '375' ? '375 mobile' : w === 'fit' ? 'Fit' : w }))} />
          <SegmentedControl label="Appearance" value={mode} onValueChange={setMode} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
          <SegmentedControl label="Density" value={density} onValueChange={setDensity} options={['compact', 'comfortable', 'spacious'].map((d) => ({ value: d, label: d }))} />
          <Switch label="Reduced motion" checked={reduced} onCheckedChange={setReduced} />
          <Button variant="secondary" size="sm" onClick={() => setReplay(replay + 1)}>Replay animation</Button>
          <a href={`#/preview/${item.name}?${query}`} target="_blank" rel="noreferrer">Open full screen</a>
        </div>
        <div className={s.frameWrap}>
          <iframe key={`${replay}${query}`} className={s.frame} title={width === 'fit' ? `${item.title} preview` : `${item.title} preview at ${width} pixels`} style={{ width: width === 'fit' ? '100%' : `${width}px` }} src={`#/preview/${item.name}?${query}`} />
        </div>
      </section>

      <section>
        <h2 className={s.h2}>Installation</h2>
        <div className={s.toolbar}><code className={s.code}>{installCommand(item.name)}</code><CopyButton value={installCommand(item.name)} /></div>
        <p className={s.muted}>Add <code>{`"@ui-system": "${REGISTRY_URL}/{name}.json"`}</code> to <code>registries</code> in components.json, or run <code>npx github:d4rkNinja/arcui-alpha init</code>.</p>
      </section>

      <section>
        <h2 className={s.h2}>Usage</h2>
        <pre className={s.code} tabIndex={0}>{usage}</pre>
        {meta?.usage && (<><h3>Example from the upstream docs</h3><pre className={s.code} tabIndex={0}>{meta.usage.replaceAll('@/components/arc', '@/components/ui-system/components')}</pre></>)}
      </section>

      <section>
        <h2 className={s.h2}>Props</h2>
        {props.length ? (
          <div className={s.tableWrap} tabIndex={0} role="region" aria-label="Props table">
            <table className={s.table}>
              <thead><tr><th>Prop</th><th>Type</th><th>Default</th><th>Notes</th></tr></thead>
              <tbody>{props.map((p) => <tr key={p.name}><td><code>{p.name}{p.optional ? '' : ' *'}</code></td><td><code>{p.type}</code></td><td><code>{p.defaultValue ?? ''}</code></td><td>{p.note}</td></tr>)}</tbody>
            </table>
          </div>
        ) : <p className={s.muted}>This item takes no props of its own, or forwards native element attributes.</p>}
      </section>

      <div className={s.cols}>
        <section><h2 className={s.h2}>Accessibility</h2><ul>{(meta?.accessibility.length ? meta.accessibility : general.accessibility).map((a) => <li key={a}>{a}</li>)}</ul></section>
        <section><h2 className={s.h2}>Motion</h2><ul>{(meta?.motion.length ? meta.motion : general.motion).map((a) => <li key={a}>{a}</li>)}</ul></section>
        <section><h2 className={s.h2}>Use it when</h2><ul>{(meta?.whenToUse.length ? meta.whenToUse : general.whenToUse).map((a) => <li key={a}>{a}</li>)}</ul></section>
        <section><h2 className={s.h2}>Avoid</h2><ul>{(meta?.whenNotToUse.length ? meta.whenNotToUse : general.antiPatterns).map((a) => <li key={a}>{a}</li>)}</ul></section>
        <section><h2 className={s.h2}>Dependencies</h2><p>Packages: {deps.packages.join(', ') || 'none'}</p><p>Internal: {deps.local.join(', ') || 'none'}</p></section>
        <section><h2 className={s.h2}>Related</h2><ul>{related.map((r) => <li key={r.name}><a href={`#/item/${r.name}`}>{r.title}</a></li>)}</ul></section>
      </div>

      <section>
        <div className={s.toolbar}><h2 className={s.h2}>Source</h2><CopyButton value={source} /></div>
        <pre className={s.code} tabIndex={0} aria-label="Source code">{source}</pre>
      </section>
    </motion.article>
  )
}
