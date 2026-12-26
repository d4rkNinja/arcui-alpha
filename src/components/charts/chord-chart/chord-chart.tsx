'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { chartStyles as s, DataTable } from '../core/chart'
import { arc, polar, seriesColor } from '../core/scale'

const names = ['Design', 'Build', 'Sales', 'Support']
const sample = [[0, 12, 4, 6], [9, 0, 3, 10], [2, 5, 0, 8], [7, 11, 6, 0]]

export function chordLayout(matrix: number[][], gap = 0.015) {
  const totals = matrix.map((row, i) => row.reduce((a, b) => a + b, 0) + matrix.reduce((a, r) => a + r[i], 0))
  const unit = (1 - gap * matrix.length) / (totals.reduce((a, b) => a + b, 0) || 1)
  let at = 0
  const groups = totals.map((t) => { const g = { a: at, b: at + t * unit }; at = g.b + gap; return g })
  const cursor = groups.map((g) => g.a)
  const take = (i: number, v: number) => { const a = cursor[i]; cursor[i] += v * unit; return [a, cursor[i]] as const }
  const chords = matrix.flatMap((row, i) => row.map((v, j) => ({ i, j, v })).filter((c) => c.j > c.i && c.v + matrix[c.j][c.i] > 0).map((c) => ({ ...c, source: take(c.i, c.v + matrix[c.j][c.i]), target: take(c.j, c.v + matrix[c.j][c.i]) })))
  return { groups, chords }
}

/** Flows between groups as ribbons around a ring; focus a group to isolate its links. */
export function ChordChart({ labels = names, matrix = sample, title = 'Handoffs between teams' }: { labels?: string[]; matrix?: number[][]; title?: string }) {
  const [focus, setFocus] = useState<number | null>(null)
  const { groups, chords } = chordLayout(matrix)
  const p = (t: number) => polar(150, 150, 110, t).join(',')
  const side = (a: number, b: number) => `A110,110 0 ${b - a > 0.5 ? 1 : 0} 1 ${p(b)}`
  return (
    <figure className={s.figure}>
      <svg viewBox="0 0 300 300" role="group" aria-label={title} style={{ width: '100%', maxWidth: 'var(--width-panel)', alignSelf: 'center' }}>
        {chords.map((c) => <motion.path key={`${c.i}-${c.j}`} fill={seriesColor(c.i)} initial={{ opacity: 0 }} animate={{ opacity: focus === null ? 0.35 : focus === c.i || focus === c.j ? 0.7 : 0.05 }} transition={transitions.enter} d={`M${p(c.source[0])}${side(c.source[0], c.source[1])}Q150,150 ${p(c.target[0])}${side(c.target[0], c.target[1])}Q150,150 ${p(c.source[0])}Z`} />)}
        {groups.map((g, i) => {
          const [x, y] = polar(150, 150, 134, (g.a + g.b) / 2)
          return (
            <g key={labels[i]} tabIndex={0} role="img" aria-label={`${labels[i]}: ${matrix[i].reduce((a, b) => a + b, 0)} outgoing`} onPointerEnter={() => setFocus(i)} onPointerLeave={() => setFocus(null)} onFocus={() => setFocus(i)} onBlur={() => setFocus(null)}>
              <motion.path fill={seriesColor(i)} initial={{ d: arc(150, 150, 122, 112, g.a, g.a + 0.001) }} animate={{ d: arc(150, 150, 122, 112, g.a, g.b) }} transition={transitions.chart} />
              <text className={s.label} x={x} y={y} textAnchor="middle" dy="0.32em">{labels[i]}</text>
            </g>
          )
        })}
      </svg>
      <DataTable caption={title} head={['From', ...labels]} rows={matrix.map((r, i) => [labels[i], ...r])} />
    </figure>
  )
}
