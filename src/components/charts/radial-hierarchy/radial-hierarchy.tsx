'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { chartStyles as s } from '../core/chart'
import { arc, seriesColor } from '../core/scale'

export type Branch = { name: string; value?: number; children?: Branch[] }
const sample: Branch = { name: 'All', children: [{ name: 'Product', children: [{ name: 'Web', value: 34 }, { name: 'Mobile', value: 22 }] }, { name: 'Platform', children: [{ name: 'API', value: 18 }, { name: 'Data', value: 12 }, { name: 'Infra', value: 9 }] }, { name: 'Go to market', children: [{ name: 'Sales', value: 16 }, { name: 'Support', value: 11 }] }] }
export const total = (b: Branch): number => b.value ?? b.children?.reduce((a, c) => a + total(c), 0) ?? 0

/** A hierarchy in rings; choose a segment to make it the centre. */
export function RadialHierarchy({ data = sample, title = 'Spend by team' }: { data?: Branch; title?: string }) {
  const [path, setPath] = useState<Branch[]>([])
  const root = path[path.length - 1] ?? data
  const segments: { node: Branch; a: number; b: number; depth: number; hue: number; chain: Branch[] }[] = []
  const walk = (node: Branch, a: number, b: number, depth: number, hue: number, chain: Branch[]) => {
    let at = a
    node.children?.forEach((child, i) => {
      const span = ((b - a) * total(child)) / (total(node) || 1)
      const h = depth === 0 ? i : hue
      segments.push({ node: child, a: at, b: at + span, depth, hue: h, chain: [...chain, child] })
      if (depth < 1) walk(child, at, at + span, depth + 1, h, [...chain, child])
      at += span
    })
  }
  walk(root, 0, 1, 0, 0, path)
  return (
    <figure className={s.figure}>
      <nav aria-label="Breadcrumb" style={{ display: 'flex', gap: 'var(--space-1)', flexWrap: 'wrap' }}>
        {[data, ...path].map((b, i) => <button key={b.name} type="button" className={s.key} onClick={() => setPath(path.slice(0, i))}>{b.name}</button>)}
      </nav>
      <svg viewBox="0 0 240 240" role="group" aria-label={title} style={{ width: '100%', maxWidth: 'var(--width-popover)', alignSelf: 'center' }}>
        {segments.map((g) => (
          <motion.path key={g.chain.map((c) => c.name).join('/')} role="button" tabIndex={0} aria-label={`${g.node.name}: ${total(g.node)}`} fill={seriesColor(g.hue)} stroke="var(--surface)" initial={{ opacity: 0, d: arc(120, 120, 70 + g.depth * 36, 40 + g.depth * 36, g.a, g.a + 0.002) }} animate={{ opacity: g.depth ? 0.6 : 1, d: arc(120, 120, 70 + g.depth * 36, 40 + g.depth * 36, g.a, g.b) }} transition={transitions.chart} onClick={() => g.node.children && setPath(g.chain)} onKeyDown={(e) => e.key === 'Enter' && g.node.children && setPath(g.chain)} style={{ cursor: g.node.children ? 'pointer' : 'default' }}>
            <title>{`${g.node.name}: ${total(g.node)}`}</title>
          </motion.path>
        ))}
        <text className={s.label} x="120" y="124" textAnchor="middle">{total(root)}</text>
      </svg>
      <ul className={s.legend} aria-label="Segments">{root.children?.map((c, i) => <li key={c.name}><button type="button" className={s.key} onClick={() => c.children && setPath([...path, c])}><span className={s.swatch} style={{ background: seriesColor(path.length ? 0 : i) }} />{c.name} {total(c)}</button></li>)}</ul>
    </figure>
  )
}
