'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronRight, File, FileCode2, FileJson, FileSearch, FileText, Folder, FolderOpen, Search } from 'lucide-react'
import { useState, type KeyboardEvent } from 'react'
import { collapse, fade } from '../../../design-system/motion/presets'
import { GlideHighlight } from '../../../design-system/motion/indicator'
import { iconSize } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { CopyButton } from '../../actions/copy-button/copy-button'
import css from './file-explorer.module.css'

export type FsNode = { name: string; content?: string; children?: FsNode[] }
const sample: FsNode[] = [
  { name: 'src', children: [
    { name: 'app.tsx', content: "import { space, tone } from './tokens'\nimport { Shelf } from './shelf'\n\nexport const App = () => (\n  <main style={{ padding: space[4], color: tone.ink }}>\n    <h1>Seed library</h1>\n    <Shelf />\n  </main>\n)" },
    { name: 'shelf.tsx', content: "export const Shelf = () => (\n  <section aria-label=\"Shelves\">\n    <p>Fourteen varieties are running low.</p>\n  </section>\n)" },
    { name: 'tokens.ts', content: "export const space = {\n  1: '.25rem',\n  2: '.5rem',\n  4: '1rem',\n}\n\nexport const tone = {\n  ink: 'var(--foreground)',\n}" },
  ] },
  { name: 'docs', children: [
    { name: 'readme.md', content: '# Sample project\n\nThese files are sample data.\nNothing here is saved or run.' },
    { name: 'packing.md', content: '# Packing notes\n\nRepack runner beans and chard\ninto small envelopes first.' },
  ] },
  { name: 'package.json', content: '{\n  "name": "seed-library",\n  "private": true,\n  "version": "0.1.0"\n}' },
]

/** The first file node at a path, or null. */
function findFile(nodes: FsNode[], path: string): FsNode | null {
  const parts = path.split('/')
  let level = nodes
  let found: FsNode | undefined
  for (const part of parts) {
    found = level.find((n) => n.name === part)
    if (!found) return null
    level = found.children ?? []
  }
  return found && !found.children ? found : null
}

type Row = { node: FsNode; path: string; depth: number }

const iconFor = (name: string) => (/\.(tsx?|jsx?|css)$/.test(name) ? FileCode2 : name.endsWith('.json') ? FileJson : name.endsWith('.md') ? FileText : File)

/** Keeps the files whose name matches, and every folder on the way to one. */
function filter(nodes: FsNode[], query: string): FsNode[] {
  return nodes.flatMap((node) => {
    if (node.name.toLowerCase().includes(query)) return [node]
    const children = node.children ? filter(node.children, query) : []
    return children.length ? [{ ...node, children }] : []
  })
}

export interface FileExplorerProps {
  files?: FsNode[]
  /** Heading over the tree. */
  title?: string
  /** Folder paths that start open. Defaults to the first folder. */
  defaultOpen?: string[]
  /** Path of the file open on first render, the way an editor restores the last file. */
  defaultSelected?: string
  /** Called when a file is chosen. */
  onSelect?: (path: string, node: FsNode) => void
  /** Shows a box that narrows the tree by name. */
  searchable?: boolean
}

/** A keyboard navigable tree with indent guides, a name filter and a numbered preview. */
export function FileExplorer({ files = sample, title = 'Files', defaultOpen, defaultSelected, onSelect, searchable = true }: FileExplorerProps) {
  const reduced = useReducedMotion()
  const [open, setOpen] = useState<string[]>(() => defaultOpen ?? (files[0]?.children ? [files[0].name] : []))
  const [selected, setSelected] = useState<{ path: string; content: string } | null>(() => {
    if (!defaultSelected) return null
    const node = findFile(files, defaultSelected)
    return node ? { path: defaultSelected, content: node.content ?? '' } : null
  })
  const [query, setQuery] = useState('')
  const needle = query.trim().toLowerCase()
  const shown = needle ? filter(files, needle) : files
  const flat: Row[] = []
  const walk = (nodes: FsNode[], base: string, depth: number) => nodes.forEach((node) => {
    const path = base ? `${base}/${node.name}` : node.name
    flat.push({ node, path, depth })
    // While filtering, every folder that survived is shown open.
    if (node.children && (needle || open.includes(path))) walk(node.children, path, depth + 1)
  })
  walk(shown, '', 0)

  const toggle = (path: string, on = !open.includes(path)) => setOpen((current) => (on ? [...new Set([...current, path])] : current.filter((x) => x !== path)))
  const activate = ({ node, path }: Row) => {
    if (node.children) return toggle(path)
    setSelected({ path, content: node.content ?? '' })
    onSelect?.(path, node)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const items = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="treeitem"]')]
    const index = items.indexOf(document.activeElement as HTMLButtonElement)
    const row = flat[index]
    const focus = (at: number) => { event.preventDefault(); items[at]?.focus() }
    if (event.key === 'ArrowDown') focus(index + 1)
    if (event.key === 'ArrowUp') focus(index - 1)
    if (event.key === 'Home') focus(0)
    if (event.key === 'End') focus(items.length - 1)
    if (event.key === 'ArrowRight' && row?.node.children) { event.preventDefault(); if (open.includes(row.path)) focus(index + 1); else toggle(row.path, true) }
    if (event.key === 'ArrowLeft' && row) {
      event.preventDefault()
      if (row.node.children && open.includes(row.path)) toggle(row.path, false)
      else focus(flat.findIndex((other) => other.path === row.path.slice(0, row.path.lastIndexOf('/'))))
    }
  }

  const lines = selected ? selected.content.split('\n') : []
  const crumbs = selected?.path.split('/') ?? []
  return (
    <section className={css.explorer} aria-label={title}>
      <div className={css.side}>
        <header className={css.head}>
          <h3 className={css.title}>{title}</h3>
          {searchable && (
            <label className={css.search}>
              <Search size={iconSize.sm} aria-hidden="true" />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter" aria-label="Filter files by name" />
            </label>
          )}
        </header>
        <div className={css.tree} role="tree" aria-label="Project files" onKeyDown={onKeyDown}>
          <GlideHighlight selector={'[role="treeitem"][aria-selected="true"]'} className={css.selection} />
          <GlideHighlight hover={'[role="treeitem"]'} className={css.hover} />
          <AnimatePresence initial={false}>
            {flat.map((row, index) => {
              const { node, path, depth } = row
              const expanded = node.children ? Boolean(needle) || open.includes(path) : undefined
              const Glyph = node.children ? (expanded ? FolderOpen : Folder) : iconFor(node.name)
              return (
                <motion.div key={path} role="presentation" className={css.clip} {...(reduced ? fade : collapse)}>
                  <button type="button" role="treeitem" className={css.row} aria-expanded={expanded} aria-selected={selected?.path === path} aria-level={depth + 1} tabIndex={(selected ? selected.path === path : index === 0) ? 0 : -1} onClick={() => activate(row)}>
                    {Array.from({ length: depth }, (_, level) => <span key={level} className={css.guide} aria-hidden="true" />)}
                    <span className={css.twist} aria-hidden="true">{node.children && <ChevronRight size={iconSize.xs} />}</span>
                    <span className={css.glyph} data-folder={node.children ? '' : undefined} aria-hidden="true"><Glyph size={iconSize.md} /></span>
                    <span className={css.name}>{node.name}</span>
                    {node.children && <span className={css.count} aria-hidden="true">{node.children.length}</span>}
                  </button>
                </motion.div>
              )
            })}
          </AnimatePresence>
          {!flat.length && <p className={css.none}>No file matches “{query}”.</p>}
        </div>
      </div>
      <div className={css.viewer}>
        <header className={css.head}>
          {selected ? (
            <p className={css.path}>{crumbs.map((part, index) => <span key={index}>{index > 0 && <ChevronRight size={iconSize.xs} aria-hidden="true" />}{part}</span>)}</p>
          ) : <p className={css.path}>No file open</p>}
          {selected && <CopyButton key={selected.path} value={selected.content} label={`Copy ${crumbs.at(-1)}`} iconOnly variant="plain" />}
        </header>
        <pre className={css.code} tabIndex={0} aria-label="File preview">
          {selected ? (
            <motion.code key={selected.path} className={css.lines} {...(reduced ? {} : fade)}>
              {lines.map((line, index) => <span key={index} className={css.line}><span className={css.number} aria-hidden="true">{index + 1}</span>{line}{'\n'}</span>)}
            </motion.code>
          ) : <span className={css.placeholder}><FileSearch size={iconSize.lg} aria-hidden="true" />Select a file to preview it.</span>}
        </pre>
      </div>
    </section>
  )
}

export default FileExplorer

/** The reference state: the explorer with a file restored, the way an editor reopens the last file. Filtering narrows the tree, and choosing another file swaps the preview. */
export function FileExplorerDemo() {
  return <FileExplorer defaultSelected="src/app.tsx" />
}
