'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { item, list, transitions } from '../../../design-system/motion/presets'
import { kit, Collapse, Stack } from '../../kit/kit'

export type Source = { title: string; site: string; passage: string }
const sample: Source[] = [{ title: 'Motion guidelines', site: 'docs.example.com', passage: 'Keep interface transitions under 300 ms.' }, { title: 'Accessibility notes', site: 'wiki.example.com', passage: 'Offer a reduced motion alternative for every animation.' }]

/** An answer with numbered citations that highlight and expand their source. */
export function CitationList({ answer = ['Keep transitions short.', 'Respect the motion preference.'], sources = sample }: { answer?: string[]; sources?: Source[] }) {
  const [active, setActive] = useState<number | null>(null)
  return (
    <Stack>
      <p>
        {answer.map((s, i) => (
          <motion.span key={s} animate={{ backgroundColor: active === i ? 'var(--accent-subtle)' : 'rgba(0,0,0,0)' }} transition={transitions.enter}>
            {s} <button type="button" className={`${kit.bare} ${kit.accent}`} aria-label={`Source ${i + 1}`} aria-expanded={active === i} onClick={() => setActive(active === i ? null : i)}>[{i + 1}]</button>{' '}
          </motion.span>
        ))}
      </p>
      <motion.ol className={kit.list} variants={list} initial="hidden" animate="shown" aria-label="Sources">
        {sources.map((s, i) => (
          <motion.li key={s.title} variants={item}>
            <button type="button" className={kit.choice} aria-expanded={active === i} onClick={() => setActive(active === i ? null : i)}>
              <span className={kit.avatarDot}>{i + 1}</span>
              <span className={kit.grow}>{s.title}<span className={`${kit.muted} ${kit.small}`} style={{ display: 'block' }}>{s.site}</span></span>
            </button>
            <Collapse open={active === i}><blockquote className={kit.tile} style={{ margin: 0 }}>{s.passage}</blockquote></Collapse>
          </motion.li>
        ))}
      </motion.ol>
    </Stack>
  )
}
