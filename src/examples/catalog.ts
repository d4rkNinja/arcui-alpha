/**
 * Every installable item, discovered from the folder structure. Vendored items use hand written demos;
 * original items render their exported component (or `<Name>Demo`) with built in sample data.
 */
import { createElement, lazy, type ComponentType } from 'react'
import aiItems from '../registry/ai-items.json'
import alternatives from '../registry/alternatives.json'
import arcFree from '../registry/arc-free.json'

export type Kind = 'component' | 'chart' | 'block' | 'template'
export type Item = {
  name: string
  title: string
  kind: Kind
  category: string
  origin: 'arc' | 'original'
  description: string
  path: string
  Demo: ComponentType
  /** Listed in the AI section, whichever folder it lives in. */
  ai: boolean
  /** Names the Arc catalogue uses for the same job, so search finds them. */
  aka: string[]
}

const modules = import.meta.glob<Record<string, ComponentType>>(['../components/*/*/*.tsx', '../blocks/**/*.tsx', '../templates/*.tsx'])
export const sources = import.meta.glob<string>(['../components/**/*.{ts,tsx,css}', '../blocks/**/*.{ts,tsx,css}', '../templates/*.tsx'], { query: '?raw', import: 'default' })

const pascal = (s: string) => s.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join('')
const human = (s: string) => pascal(s).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^Ai /, 'AI ')
const helpers = ['core', 'kit', 'sim', 'template-shell']
const arcNames = new Set(arcFree.map((i) => i.name))
/** The loader for the demo file beside an item, if it has one. */
export const demoModule = (path: string) => modules[path.replace(/\.tsx$/, '-demo.tsx')]

type Entry = Omit<Item, 'ai' | 'aka'>

const vendored: Entry[] = arcFree.map((i) => {
  const file = i.files.find((f) => f.endsWith(`/${i.name}.tsx`)) ?? i.files.find((f) => f.endsWith('.tsx'))!
  return {
    name: i.name,
    title: i.title,
    kind: i.kind === 'block' ? 'block' : i.category === 'charts' ? 'chart' : 'component',
    category: i.category,
    origin: 'arc',
    description: i.description,
    path: `../${file}`,
    Demo: lazy(async (): Promise<{ default: ComponentType }> => {
      // A `<name>-demo.tsx` beside the component replaces the shared hand written demo, so each item can own its demo.
      const own = await demoModule(`../${file}`)?.()
      const demo = own?.[`${pascal(i.name)}Demo`]
      if (demo) return { default: () => createElement(demo as ComponentType) }
      const { arcDemos } = await import('./arc-demos')
      return { default: arcDemos[i.name] }
    }),
  }
})

const original: Entry[] = Object.entries(modules).flatMap(([path, load]) => {
  const parts = path.split('/')
  const name = parts[parts.length - 1].replace('.tsx', '')
  const root = parts[1]
  if (helpers.includes(name) || helpers.includes(parts[2])) return []
  // `<item>-<part>.tsx` beside `<item>.tsx` is a piece of that item, not an item of its own.
  if (root !== 'components' && name.split('-').some((_, i, words) => i > 0 && `${path.slice(0, path.lastIndexOf('/'))}/${words.slice(0, i).join('-')}.tsx` in modules)) return []
  // Vendored folders are already listed above; extra files inside them are internal.
  if (arcNames.has(root === 'components' ? parts[3] : parts[parts.length - 2])) return []
  if (root === 'components' && parts[3] !== name) return []
  const category = root === 'components' || root === 'blocks' ? parts[2] : root
  const kind: Kind = root === 'templates' ? 'template' : root === 'blocks' ? 'block' : category === 'charts' ? 'chart' : 'component'
  return [{
    name,
    title: human(name),
    kind,
    category,
    origin: 'original' as const,
    description: '',
    path,
    Demo: lazy(async () => {
      const mod = await load()
      const component = mod[`${pascal(name)}Demo`] ?? (await demoModule(path)?.())?.[`${pascal(name)}Demo`] ?? mod[pascal(name)]
      if (!component) throw new Error(`No export ${pascal(name)} in ${path}`)
      return { default: () => createElement(component) }
    }),
  }]
})

const sentence = (name: string) => name.replaceAll('-', ' ').replace(/\b(ai|llm|pii|dns|mcp|mrr|kpi|api)\b/g, (w) => w.toUpperCase()).replace(/^\w/, (c) => c.toUpperCase())
const aiNames = new Set(aiItems)

export const items: Item[] = [...vendored, ...original]
  .map((i) => ({
    ...i,
    ai: i.category === 'ai' || aiNames.has(i.name),
    aka: Object.entries(alternatives).filter(([arc, local]) => local === i.name && arc !== i.name).map(([arc]) => sentence(arc)),
  }))
  .sort((a, b) => a.title.localeCompare(b.title))
/** Lower case text that every docs search matches against. */
export const searchText = (i: Item) => [i.title, i.name, i.category, ...i.aka, ...i.aka.map((a) => a.replaceAll(' ', '-'))].join(' ').toLowerCase()
export const findItem = (name: string) => items.find((i) => i.name === name)
