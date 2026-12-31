'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronRight, File, FileCode2, FileJson, FileSearch, FileText, Folder, FolderOpen, Search, X } from 'lucide-react'
import { useRef, useState, type KeyboardEvent } from 'react'
import { collapse, fade, transitions } from '../../../design-system/motion/presets'
import { ElasticIndicator, GlideHighlight } from '../../../design-system/motion/indicator'
import { duration, iconSize } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { Button } from '../../actions/button/button'
import { CodeBlock } from '../../data-display/code-block/code-block'
import css from './file-explorer.module.css'

export type FsNode = { name: string; content?: string; children?: FsNode[] }
const sample: FsNode[] = [
  { name: 'src', children: [
    { name: 'app.tsx', content: "import { InvoiceTable } from './components/invoice-table'\nimport { useInvoices } from './lib/billing'\n\nexport const App = () => {\n  const invoices = useInvoices()\n  return (\n    <main>\n      <h1>Invoices</h1>\n      <InvoiceTable rows={invoices} />\n    </main>\n  )\n}" },
    { name: 'components', children: [
      { name: 'invoice-table.tsx', content: "export const InvoiceTable = ({ rows }) => (\n  <table>\n    <tbody>\n      {rows.map((row) => (\n        <tr key={row.id}>\n          <td>{row.id}</td>\n          <td>{row.total}</td>\n        </tr>\n      ))}\n    </tbody>\n  </table>\n)" },
    ] },
    { name: 'lib', children: [
      { name: 'billing.ts', content: "const sample = [\n  { id: 'INV-2041', total: '$1,280.00' },\n  { id: 'INV-2042', total: '$420.00' },\n]\n\nexport const useInvoices = () => sample" },
    ] },
  ] },
  { name: 'docs', children: [
    { name: 'readme.md', content: '# atlas-web\n\nThese files are sample data.\nNothing here is saved or run.' },
  ] },
  { name: 'package.json', content: '{\n  "name": "atlas-web",\n  "private": true,\n  "version": "1.4.0"\n}' },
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

const languageFor = (path: string) => path.slice(path.lastIndexOf('.') + 1)
const countFiles = (nodes: FsNode[]): number => nodes.reduce((sum, node) => sum + (node.children ? countFiles(node.children) : 1), 0)

/** The name with the filtered part marked. */
function Match({ name, query }: { name: string; query: string }) {
  const at = query ? name.toLowerCase().indexOf(query) : -1
  if (at < 0) return name
  return <>{name.slice(0, at)}<mark className={css.match}>{name.slice(at, at + query.length)}</mark>{name.slice(at + query.length)}</>
}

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
  /** Quiet line under the heading. Defaults to the number of files. */
  description?: string
  /** Folder paths that start open. Defaults to the first folder. */
  defaultOpen?: string[]
  /** Path of the file open on first render, the way an editor restores the last file. */
  defaultSelected?: string
  /** Called when a file is chosen. */
  onSelect?: (path: string, node: FsNode) => void
  /** Shows a box that narrows the tree by name. */
  searchable?: boolean
}

/** A keyboard navigable file tree with a name filter beside a highlighted, numbered preview. */
export function FileExplorer({ files = sample, title = 'Files', description, defaultOpen, defaultSelected, onSelect, searchable = true }: FileExplorerProps) {
  const reduced = useReducedMotion()
  const [open, setOpen] = useState<string[]>(() => defaultOpen ?? (files[0]?.children ? [files[0].name] : []))
  const [selected, setSelected] = useState<{ path: string; content: string } | null>(() => {
    if (!defaultSelected) return null
    const node = findFile(files, defaultSelected)
    return node ? { path: defaultSelected, content: node.content ?? '' } : null
  })
  const [query, setQuery] = useState('')
  // A selection made from the keyboard lands without travelling.
  const [byKeys, setByKeys] = useState(false)
  const field = useRef<HTMLInputElement>(null)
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

  const total = countFiles(files)
  return (
    <section className={css.explorer} aria-label={title}>
      <div className={css.side}>
        <header className={css.head}>
          <h3 className={css.title}>{title}</h3>
          <p className={css.description}>{description ?? `${total} ${total === 1 ? 'file' : 'files'}`}</p>
        </header>
        {searchable && (
          <div className={css.search}>
            <Search size={iconSize.sm} aria-hidden="true" />
            <input ref={field} type="search" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape' && query) { e.preventDefault(); setQuery('') } }} placeholder="Filter by name" aria-label="Filter files by name" />
            {query && <button type="button" className={css.clear} aria-label="Clear search" onClick={() => { setQuery(''); field.current?.focus() }}><X size={iconSize.sm} aria-hidden="true" /></button>}
          </div>
        )}
        <div className={css.tree} role="tree" aria-label="Project files" onKeyDown={onKeyDown}>
          <ElasticIndicator selector={'[role="treeitem"][aria-selected="true"]'} className={css.selection} instant={byKeys} />
          <GlideHighlight hover={'[role="treeitem"]'} className={css.hover} />
          <AnimatePresence initial={false}>
            {flat.map((row, index) => {
              const { node, path, depth } = row
              const expanded = node.children ? Boolean(needle) || open.includes(path) : undefined
              const Glyph = node.children ? (expanded ? FolderOpen : Folder) : iconFor(node.name)
              return (
                <motion.div key={path} role="presentation" className={css.clip} {...(reduced ? fade : collapse)}>
                  <button type="button" role="treeitem" className={css.row} aria-expanded={expanded} aria-selected={selected?.path === path} aria-level={depth + 1} tabIndex={(selected && flat.some((r) => r.path === selected.path) ? selected.path === path : index === 0) ? 0 : -1} onClick={(event) => { setByKeys(event.detail === 0); activate(row) }}>
                    {Array.from({ length: depth }, (_, level) => <span key={level} className={css.guide} aria-hidden="true" />)}
                    <span className={css.twist} aria-hidden="true">{node.children && <ChevronRight size={iconSize.sm} />}</span>
                    <span className={css.glyph} data-folder={node.children ? '' : undefined} aria-hidden="true"><Glyph size={iconSize.md} /></span>
                    <span className={css.name}><Match name={node.name} query={needle} /></span>
                  </button>
                </motion.div>
              )
            })}
          </AnimatePresence>
        </div>
        {!flat.length && (
          <div className={css.none} role="status">
            <p>{`No file matches \u201c${query.trim()}\u201d.`}</p>
            <Button type="button" variant="soft" size="sm" onClick={() => setQuery('')}>Clear filter</Button>
          </div>
        )}
      </div>
      <div className={css.viewer} role="region" aria-label="File preview">
        {/* Keyed by file: the old source clears before the new one arrives, so two files are never printed over each other. */}
        <AnimatePresence mode="popLayout" initial={false}>
          {selected ? (
            <motion.div key={selected.path} initial={fade.initial} animate={{ opacity: 1, transition: { ...transitions.enter, delay: reduced ? 0 : duration.instant } }} exit={{ opacity: 0, transition: reduced ? { duration: 0 } : transitions.instant }}>
              <CodeBlock code={selected.content} filename={selected.path} language={languageFor(selected.path)} lineNumbers />
            </motion.div>
          ) : (
            <motion.p key="empty" className={css.placeholder} {...fade}><FileSearch size={iconSize.xl} aria-hidden="true" />Select a file to preview it.</motion.p>
          )}
        </AnimatePresence>
      </div>
    </section>
  )
}

export default FileExplorer

/** The reference state: the explorer with a file restored, the way an editor reopens the last file. Filtering narrows the tree, and choosing another file swaps the preview. */
export function FileExplorerDemo() {
  return <FileExplorer defaultSelected="src/app.tsx" />
}
