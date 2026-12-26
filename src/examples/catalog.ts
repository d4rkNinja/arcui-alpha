/**
 * Every installable item, discovered from the folder structure. Vendored items use hand written demos;
 * original items render their exported component (or `<Name>Demo`) with built in sample data.
 */
import { createElement, lazy, type ComponentType } from 'react'
import arcFree from '../registry/arc-free.json'

export type Kind = 'component' | 'chart' | 'block' | 'screen' | 'template'
export type Item = {
  name: string
  title: string
  kind: Kind
  category: string
  origin: 'arc' | 'original'
  description: string
  path: string
  Demo: ComponentType
}

const modules = import.meta.glob<Record<string, ComponentType>>(['../components/*/*/*.tsx', '../blocks/**/*.tsx', '../screens/*.tsx', '../templates/*.tsx'])
export const sources = import.meta.glob<string>(['../components/**/*.{ts,tsx,css}', '../blocks/**/*.{ts,tsx,css}', '../screens/*.tsx', '../templates/*.tsx'], { query: '?raw', import: 'default' })

const pascal = (s: string) => s.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join('')
const human = (s: string) => pascal(s).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^Ai /, 'AI ')
const helpers = ['core', 'kit', 'screen-kit', 'template-shell']
const arcNames = new Set(arcFree.map((i) => i.name))

const vendored: Item[] = arcFree.map((i) => {
  const file = i.files.find((f) => f.endsWith(`/${i.name}.tsx`)) ?? i.files.find((f) => f.endsWith('.tsx'))!
  return {
    name: i.name,
    title: i.title,
    kind: i.kind === 'block' ? 'block' : i.category === 'charts' ? 'chart' : 'component',
    category: i.category,
    origin: 'arc',
    description: i.description,
    path: `../${file}`,
    Demo: lazy(async () => {
      const { arcDemos } = await import('./arc-demos')
      return { default: arcDemos[i.name] }
    }),
  }
})

const original: Item[] = Object.entries(modules).flatMap(([path, load]) => {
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
  const kind: Kind = root === 'screens' ? 'screen' : root === 'templates' ? 'template' : root === 'blocks' ? 'block' : category === 'charts' ? 'chart' : 'component'
  // Screens and templates whose export differs from the file name.
  const alias: Record<string, string> = { inbox: 'InboxScreen' }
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
      const component = mod[`${pascal(name)}Demo`] ?? mod[alias[name] ?? pascal(name)]
      if (!component) throw new Error(`No export ${pascal(name)} in ${path}`)
      return { default: () => createElement(component) }
    }),
  }]
})

export const items: Item[] = [...vendored, ...original].sort((a, b) => a.title.localeCompare(b.title))
export const findItem = (name: string) => items.find((i) => i.name === name)
