'use client'
import { motion, useMotionValue, useTransform, animate, type PanInfo } from 'motion/react'
import { ArrowDown } from 'lucide-react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { AnimatedList, kit, Row, Spinner, Stack } from '../../kit/kit'
import { Button } from '../../actions/button/button'

/** Pull a feed past the threshold to load more. A button offers the same action without the gesture. */
export function PullToRefresh({ threshold = 72, onRefresh }: { threshold?: number; onRefresh?: () => Promise<string> }) {
  const [items, setItems] = useState(['Invoice 204 was paid', 'Ines left a comment', 'Build 118 passed'])
  const [busy, setBusy] = useState(false)
  const y = useMotionValue(0)
  const rotate = useTransform(y, [0, threshold], [0, 180])
  const opacity = useTransform(y, [0, threshold / 2], [0, 1])
  const refresh = async () => {
    setBusy(true)
    const next = onRefresh ? await onRefresh() : await new Promise<string>((r) => setTimeout(() => r(`New update ${items.length - 2}`), 600))
    setItems((list) => [next, ...list])
    setBusy(false)
    animate(y, 0, transitions.spring)
  }
  const onDragEnd = (_: unknown, info: PanInfo) => { if (info.offset.y > threshold && !busy) void refresh() }
  return (
    <Stack>
      <Row between>
        <span role="status" className={kit.muted}>{busy ? 'Refreshing' : 'Pull down to refresh'}</span>
        <Button size="sm" variant="secondary" loading={busy} onClick={refresh}>Refresh</Button>
      </Row>
      <div style={{ overflow: 'hidden', position: 'relative' }}>
        <motion.div aria-hidden="true" style={{ position: 'absolute', insetInline: 0, top: 0, display: 'grid', placeItems: 'center', opacity }}>
          {busy ? <Spinner /> : <motion.span style={{ rotate }}><ArrowDown size={18} /></motion.span>}
        </motion.div>
        <motion.div drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }} style={{ y, touchAction: 'pan-x', cursor: 'grab' }} onDragEnd={onDragEnd}>
          <AnimatedList items={items} getKey={(i) => i} label="Feed">{(i) => <div className={kit.item}>{i}</div>}</AnimatedList>
        </motion.div>
      </div>
    </Stack>
  )
}
