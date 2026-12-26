'use client'
import { AnimatePresence, motion } from 'motion/react'
import { File, Folder, FolderOpen } from 'lucide-react'
import { useState, type KeyboardEvent } from 'react'
import { collapse, transitions } from '../../../design-system/motion/presets'
import { kit, Panel, Step } from '../../kit/kit'

export type FsNode = { name: string; content?: string; children?: FsNode[] }
const sample: FsNode[] = [{ name: 'src', children: [{ name: 'app.tsx', content: 'export const App = () => <main />' }, { name: 'tokens.ts', content: 'export const space = { 1: ".25rem" }' }] }, { name: 'docs', children: [{ name: 'readme.md', content: '# Sample project' }] }, { name: 'package.json', content: '{ "name": "sample" }' }]

/** A keyboard navigable tree with a preview pane. */
export function FileExplorer({ files = sample }: { files?: FsNode[] }) {
  const [open, setOpen] = useState<string[]>([files[0]?.name])
  const [path, setPath] = useState('')
  const [content, setContent] = useState('')
  const flat: { node: FsNode; path: string; depth: number }[] = []
  const walk = (nodes: FsNode[], base: string, depth: number) => nodes.forEach((n) => { const p = base ? `${base}/${n.name}` : n.name; flat.push({ node: n, path: p, depth }); if (n.children && open.includes(p)) walk(n.children, p, depth + 1) })
  walk(files, '', 0)
  const toggle = (p: string, on = !open.includes(p)) => setOpen(on ? [...new Set([...open, p])] : open.filter((x) => x !== p))
  const activate = (n: FsNode, p: string) => (n.children ? toggle(p) : (setPath(p), setContent(n.content ?? '')))
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const buttons = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="treeitem"]')]
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement)
    const row = flat[i]
    if (e.key === 'ArrowDown') { e.preventDefault(); buttons[i + 1]?.focus() }
    if (e.key === 'ArrowUp') { e.preventDefault(); buttons[i - 1]?.focus() }
    if (e.key === 'ArrowRight' && row?.node.children) toggle(row.path, true)
    if (e.key === 'ArrowLeft' && row?.node.children) toggle(row.path, false)
  }
  return (
    <Panel title="Files">
      <div className={kit.split} style={{ ['--split-b' as string]: '2fr' }}>
        <div role="tree" aria-label="Project files" onKeyDown={key}>
          <AnimatePresence initial={false}>
            {flat.map(({ node, path: p, depth }) => (
              <motion.div key={p} role="presentation" style={{ overflow: 'hidden' }} {...collapse}>
              <button type="button" role="treeitem" aria-expanded={node.children ? open.includes(p) : undefined} aria-selected={path === p} aria-level={depth + 1} className={kit.choice} onClick={() => activate(node, p)} style={{ paddingInlineStart: `calc(var(--space-3) * ${depth + 1})`, minHeight: 'var(--control-height-md)' }}>
                <motion.span aria-hidden="true" animate={{ rotate: open.includes(p) ? -6 : 0 }} transition={transitions.press}>{node.children ? open.includes(p) ? <FolderOpen size={16} /> : <Folder size={16} /> : <File size={16} />}</motion.span>
                {node.name}
              </button>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
        <Step id={path}><pre className={kit.code} tabIndex={0} aria-label="File preview">{content || 'Select a file to preview it.'}</pre></Step>
      </div>
    </Panel>
  )
}
