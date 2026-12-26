'use client'
import { AnimatePresence, motion, useMotionValue, useTransform, animate, type PanInfo } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { kit, Mark, Row, Stack } from '../../kit/kit'
import { Button } from '../../actions/button/button'

/** Drag the stub to redeem a ticket. It detaches past the threshold and snaps back before it. */
export function TicketStub({ event = 'Design Systems Evening', seat = 'Row C, seat 14', onRedeem }: { event?: string; seat?: string; onRedeem?: () => void }) {
  const [used, setUsed] = useState(false)
  const x = useMotionValue(0)
  const rotate = useTransform(x, [0, 160], [0, 8])
  const redeem = () => { setUsed(true); onRedeem?.() }
  const end = (_: unknown, info: PanInfo) => (info.offset.x > 90 ? redeem() : void animate(x, 0, transitions.spring))
  return (
    <Stack style={{ maxWidth: 'var(--width-panel)' }}>
      <Row style={{ gap: 0, alignItems: 'stretch' }}>
        <div className={`${kit.panel} ${kit.grow}`}><span className={kit.heading}>{event}</span><span className={kit.muted}>{seat}</span></div>
        <AnimatePresence>
          {!used && (
            <motion.div drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={{ left: 0, right: 0.8 }} onDragEnd={end} style={{ x, rotate, cursor: 'grab', borderStyle: 'dashed', width: '6rem', justifyContent: 'center', alignItems: 'center' }} exit={{ y: 40, opacity: 0, rotate: 18 }} transition={transitions.gesture} className={kit.panel} aria-hidden="true">
              Pull →
            </motion.div>
          )}
        </AnimatePresence>
      </Row>
      {used ? <Row><Mark /><span role="status">Ticket redeemed</span><Button size="sm" variant="ghost" onClick={() => { setUsed(false); x.jump(0) }}>Reset demo</Button></Row> : <Button variant="secondary" onClick={redeem}>Redeem ticket</Button>}
    </Stack>
  )
}
