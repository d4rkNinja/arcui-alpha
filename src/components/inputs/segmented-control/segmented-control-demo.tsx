'use client'
import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { fade, page } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import SegmentedControl from './segmented-control'
import styles from './segmented-control-demo.module.css'

const views = [
  { value: 'tasks', label: 'Tasks', rows: [['Ship the billing export', 'Due today, Priya'], ['Write the migration note', 'Due Friday, Tom'], ['Review refund totals', 'Due Monday, Lena']] },
  { value: 'updates', label: 'Updates', rows: [] },
  { value: 'docs', label: 'Docs', rows: [['Release checklist', 'Edited 2 hours ago'], ['Pricing decisions', 'Edited yesterday'], ['Support runbook', 'Edited last week']] },
  { value: 'reports', label: 'Reports', rows: [], disabled: true },
]

/** Project views that slide the way the pill travelled, including an empty view and an unavailable one. */
export function SegmentedControlDemo() {
  const [value, setValue] = useState('tasks')
  const [direction, setDirection] = useState(1)
  const reduced = useReducedMotion()
  const view = views.find((entry) => entry.value === value)!
  const choose = (next: string) => {
    setDirection(views.findIndex((entry) => entry.value === next) > views.indexOf(view) ? 1 : -1)
    setValue(next)
  }

  return (
    <div className={styles.scene}>
      <div className={styles.panel}>
        <h2 className={styles.title}>Atlas web app</h2>
        <SegmentedControl size="lg" fullWidth label="Project view" value={value} onValueChange={choose} options={views.map(({ value, label, disabled }) => ({ value, label, disabled }))} />
        <div className={styles.stage}>
          <AnimatePresence initial={false} mode="popLayout">
            <motion.div key={value} {...(reduced ? fade : page(direction))}>
              {view.rows.length ? (
                <ul className={styles.list}>
                  {view.rows.map(([title, meta]) => (
                    <li key={title}>
                      <span>{title}</span>
                      <span className={styles.note}>{meta}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className={styles.empty}>
                  <span>No updates yet this week</span>
                  <span className={styles.note}>Posts from the team will show here.</span>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
      <p className={styles.note}>Sample project. Reports need the Business plan.</p>
    </div>
  )
}
