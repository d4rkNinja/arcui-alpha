import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { distance, duration, easing, spring } from '../../../design-system/tokens/tokens'
import { Pagination } from './pagination'
import s from './pagination-demo.module.css'

const clients = ['Northwind', 'Aster Studio', 'Brightline', 'Fieldstone', 'Mira Labs', 'Studio K']
const amounts = [1840, 960, 2320, 1180, 740, 1490]
const size = 4
const total = 96

/* The old rows leave against the direction of travel and clear before the new ones arrive, so figures never cross. */
const rows = {
  enter: (direction: number) => ({ opacity: 0, x: direction * distance.lg }),
  center: { opacity: 1, x: 0, transition: { x: spring.smooth, opacity: { duration: duration.standard, delay: duration.instant, ease: easing.enter } } },
  exit: (direction: number) => ({ opacity: 0, x: direction * -distance.md, transition: { duration: duration.instant, ease: easing.standard } }),
}

export function PaginationDemo() {
  const [view, setView] = useState({ page: 2, direction: 1 })
  const first = (view.page - 1) * size
  return (
    <div className={s.scene}>
      <div className={s.card}>
        <h3>Invoices</h3>
        <div className={s.viewport}>
          <AnimatePresence mode="popLayout" initial={false} custom={view.direction}>
            <motion.ul key={view.page} custom={view.direction} variants={rows} initial="enter" animate="center" exit="exit">
              {Array.from({ length: size }, (_, i) => first + i).map((index) => (
                <li key={index}>
                  <span className={s.number}>INV-{2048 + index}</span>
                  <span className={s.client}>{clients[index % clients.length]}</span>
                  <span className={s.amount}>${amounts[index % amounts.length]!.toLocaleString('en-US')}</span>
                </li>
              ))}
            </motion.ul>
          </AnimatePresence>
        </div>
      </div>
      <Pagination page={view.page} pageCount={Math.ceil(total / size)} total={total} pageSize={size} onPageChange={(page) => setView((old) => ({ page, direction: page > old.page ? 1 : -1 }))} />
      <p className={s.note}>Sample invoices.</p>
    </div>
  )
}
