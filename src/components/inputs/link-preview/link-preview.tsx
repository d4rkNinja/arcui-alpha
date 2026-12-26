'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useTimeout } from '../../../hooks/use-timers'
import { kit, Row, Stack } from '../../kit/kit'
import { Button } from '../../actions/button/button'
import { Skeleton } from '../../feedback/skeleton/skeleton'

const urlPattern = /https?:\/\/[^\s]+/
const defaultResolve = (url: string) => ({ title: `Preview of ${new URL(url).hostname}`, description: 'Sample metadata. Pass resolve to fetch the real page.' })

/** A composer that turns a pasted link into a preview card you can collapse or remove. */
export function LinkPreview({ resolve = defaultResolve }: { resolve?: (url: string) => { title: string; description: string } }) {
  const [text, setText] = useState('')
  const [card, setCard] = useState<{ url: string; loading: boolean } | null>(null)
  const [dismissed, setDismissed] = useState('')
  const [compactView, setCompact] = useState(false)
  const later = useTimeout()
  const change = (value: string) => {
    setText(value)
    const url = value.match(urlPattern)?.[0]
    if (url && url !== card?.url && url !== dismissed && URL.canParse(url)) { setCard({ url, loading: true }); later(() => setCard({ url, loading: false }), 600) }
  }
  const meta = card && !card.loading ? resolve(card.url) : null
  return (
    <Stack>
      <textarea className={kit.input} aria-label="Message" placeholder="Paste a link, for example https://example.com" value={text} onChange={(e) => change(e.target.value)} />
      {card && (
        <motion.div layout className={kit.panel} transition={transitions.layout} style={{ padding: 'var(--space-3)' }} aria-busy={card.loading}>
          {card.loading ? <Skeleton loading lines={2} label="Loading preview" /> : (
            <>
              <Row>
                {!compactView && <motion.span layout aria-hidden="true" style={{ width: 'var(--space-16)', height: 'var(--space-16)', borderRadius: 'var(--radius-control)', background: 'var(--accent-subtle)', flex: 'none' }} />}
                <motion.span layout="position" className={kit.grow}><a href={card.url} target="_blank" rel="noreferrer">{meta!.title}</a>{!compactView && <span className={kit.muted} style={{ display: 'block' }}>{meta!.description}</span>}</motion.span>
              </Row>
              <Row><Button size="sm" variant="ghost" onClick={() => setCompact(!compactView)}>{compactView ? 'Expand' : 'Collapse'}</Button><Button size="sm" variant="ghost" onClick={() => { setDismissed(card.url); setCard(null) }}>Remove preview</Button></Row>
            </>
          )}
        </motion.div>
      )}
    </Stack>
  )
}
