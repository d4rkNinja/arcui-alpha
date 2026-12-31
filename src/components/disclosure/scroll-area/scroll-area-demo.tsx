import { AnimatePresence, motion } from 'motion/react'
import { ArrowUp, ChevronLeft, ChevronRight } from 'lucide-react'
import { useRef, useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { distance, iconSize } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { art } from '../../../utilities/art'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { Button } from '../../actions/button/button'
import { Avatar } from '../../data-display/avatar/avatar'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { ScrollArea } from './scroll-area'
import s from './scroll-area-demo.module.css'

const rooms = [['Living room', art.lamp], ['Sunroom', art.coast], ['Study', art.desk], ['Lounge', art.chair], ['Terrace', art.dusk], ['Studio', art.vase]] as const
const updates = [
  ['Emma Collins', 'approved the onboarding redesign', '2m'],
  ['Marcus Johnson', 'merged a fix for the checkout test', '9m'],
  ['Ava Mitchell', 'shared the retention report', '21m'],
  ['Daniel Kim', 'rotated the staging API keys', '38m'],
  ['Sofia Ramirez', 'moved the vendor review to Thursday', '1h'],
  ['Chloe Nguyen', 'left 4 comments on the pricing page', '1h'],
  ['Liam Patel', 'closed 3 support tickets', '2h'],
  ['Emma Collins', 'invited two new members', '3h'],
] as const

/** A horizontal strip with snap and a vertical feed with a way back to the top. Both keep native scrolling. */
export function ScrollAreaDemo() {
  const [view, setView] = useState<'rooms' | 'activity'>('rooms')
  const [switched, setSwitched] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const viewport = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()
  const behavior = reduced ? 'auto' as const : 'smooth' as const
  const nudge = (direction: 1 | -1) => {
    const node = viewport.current
    const card = node?.querySelector('figure')
    if (!node || !card) return
    const gap = parseFloat(getComputedStyle(card.parentElement ?? card).columnGap) || 0
    node.scrollBy({ left: direction * (card.getBoundingClientRect().width + gap), behavior })
  }
  // The new view slides in from the side its tab sits on. The old one leaves at once, so their words never overlap.
  const side = view === 'activity' ? 1 : -1
  return (
    <div data-house="" className={s.demo}>
      <div className={s.card}>
        <div className={s.bar}>
          <SegmentedControl label="View" value={view} onValueChange={(next) => { setView(next as 'rooms' | 'activity'); setSwitched(true); setScrolled(false) }} options={[{ value: 'rooms', label: 'Rooms' }, { value: 'activity', label: 'Activity' }]} />
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div key={view} className={s.nav} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: transitions.instant }} transition={transitions.enter}>
              {view === 'rooms' ? (
                <>
                  <Button variant="ghost" iconOnly aria-label="Scroll left" onClick={() => nudge(-1)}><ChevronLeft size={iconSize.md} aria-hidden="true" /></Button>
                  <Button variant="ghost" iconOnly aria-label="Scroll right" onClick={() => nudge(1)}><ChevronRight size={iconSize.md} aria-hidden="true" /></Button>
                </>
              ) : (
                <Button variant="ghost" iconOnly aria-label="Back to top" disabled={!scrolled} onClick={() => viewport.current?.scrollTo({ top: 0, behavior })}><ArrowUp size={iconSize.md} aria-hidden="true" /></Button>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
        <motion.div key={view} className={s.view} initial={switched && !reduced ? { opacity: 0, x: distance.lg * side } : false} animate={{ opacity: 1, x: 0 }} transition={transitions.page}>
          {view === 'rooms' ? (
            <ScrollArea orientation="horizontal" label="Rooms" snap="x proximity" viewportRef={viewport} className={s.area}>
              <div className={s.row}>
                {rooms.map(([name, src]) => (
                  <figure key={name} className={s.figure}>
                    <div><img src={src} alt={`${name} interior`} draggable={false} /></div>
                    <figcaption>{name}</figcaption>
                  </figure>
                ))}
              </div>
            </ScrollArea>
          ) : (
            <ScrollArea label="Activity" className={s.area} viewportRef={viewport} onEdgeChange={(edges) => setScrolled(edges.top)}>
              <ul className={s.feed}>
                {updates.map(([name, action, time]) => (
                  <li key={`${name}-${action}`}>
                    <Avatar name={name} src={v2Avatar(name)} size="sm" />
                    <span><strong>{name}</strong> {action}</span>
                    <small>{time}</small>
                  </li>
                ))}
              </ul>
            </ScrollArea>
          )}
        </motion.div>
      </div>
      <p className={s.note}>Sample rooms and activity.</p>
    </div>
  )
}
