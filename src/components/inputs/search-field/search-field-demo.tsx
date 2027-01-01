import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { enter, fade, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { Button } from '../../actions/button/button'
import { Avatar } from '../../data-display/avatar/avatar'
import SegmentedControl from '../segmented-control/segmented-control'
import { SearchField } from './search-field'
import s from './search-field-demo.module.css'

const projects = [
  { id: 'atlas', title: 'Atlas web app', meta: 'Updated today' },
  { id: 'mobile', title: 'Atlas mobile', meta: '12 open issues' },
  { id: 'billing', title: 'Billing portal', meta: 'In review' },
  { id: 'tokens', title: 'Design tokens', meta: 'Version 2.4' },
  { id: 'notes', title: 'Release notes', meta: 'Draft' },
]

/** The part of a title that matched, so the reason a row stayed is visible. */
function Match({ text, query }: { text: string; query: string }) {
  const at = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1
  if (at < 0) return <>{text}</>
  return <>{text.slice(0, at)}<mark className={s.mark}>{text.slice(at, at + query.length)}</mark>{text.slice(at + query.length)}</>
}

/** Follows its content's height on a spring and clips it, so rows that are leaving never spill out of a shrinking card. */
function Follow({ children }: { children: ReactNode }) {
  const inner = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState<number | 'auto'>('auto')
  const reduced = useReducedMotion()
  useLayoutEffect(() => {
    const node = inner.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => setHeight(node.offsetHeight))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return (
    <motion.div className={s.follow} initial={false} animate={{ height }} transition={reduced ? { duration: 0 } : transitions.layout}>
      <div ref={inner} className={s.followBody}>{children}</div>
    </motion.div>
  )
}

export function SearchFieldDemo() {
  const [value, setValue] = useState('')
  const [query, setQuery] = useState('')
  const [mode, setMode] = useState('live')
  const reduced = useReducedMotion()
  useEffect(() => {
    const timer = setTimeout(() => setQuery(value.trim()), 350)
    return () => clearTimeout(timer)
  }, [value])
  const matches = projects.filter((project) => project.title.toLowerCase().includes(query.toLowerCase()))
  return (
    <div className={s.scene} data-house="">
      <div className={s.panel}>
        <SearchField label="Find a project" placeholder="Filter by name" value={value} onValueChange={setValue} shortcut="/" loading={mode === 'live' && value.trim() !== query} resultCount={matches.length}
          description={mode === 'live' ? 'Matches project names.' : undefined}
          error={mode === 'error' ? 'Search is unavailable (simulated). The list shows the last results.' : undefined}
          readOnly={mode === 'locked'} disabled={mode === 'disabled'} />
        <Follow>
          <ul className={s.rows}>
            <AnimatePresence initial={false} mode="popLayout">
              {matches.map((project) => (
                <motion.li key={project.id} layout="position" {...enter} className={s.row}>
                  <Avatar name={project.title} size="sm" shape="square" />
                  <span className={s.name}><Match text={project.title} query={query} /></span>
                  <span className={s.meta}>{project.meta}</span>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          {!matches.length && (
            // The message waits for the last rows to fade, so it is never drawn over them.
            <motion.div className={s.empty} {...fade} transition={{ ...fade.transition, delay: reduced ? 0 : transitions.exit.duration }}>
              <p>No project matches “{query}”.</p>
              <Button variant="soft" size="sm" onClick={() => setValue('')}>Clear search</Button>
            </motion.div>
          )}
        </Follow>
      </div>
      <SegmentedControl label="Field state" value={mode} onValueChange={setMode} options={[{ value: 'live', label: 'Live' }, { value: 'error', label: 'Error' }, { value: 'locked', label: 'Read only' }, { value: 'disabled', label: 'Disabled' }]} />
      <p className={s.note}>Sample projects. The search delay is simulated.</p>
    </div>
  )
}
