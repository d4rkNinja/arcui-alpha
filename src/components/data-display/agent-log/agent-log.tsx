'use client'
import { useEffect, useRef, useState } from 'react'
import { useInterval } from '../../../hooks/use-timers'
import { AnimatedList, kit, Panel } from '../../kit/kit'
import { Button } from '../../actions/button/button'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'

type Line = { id: number; level: 'info' | 'warn' | 'error'; text: string }
const messages: Omit<Line, 'id'>[] = [{ level: 'info', text: 'Planner: split task into 3 steps' }, { level: 'info', text: 'Worker: opened auth.ts' }, { level: 'warn', text: 'Worker: deprecated API in use' }, { level: 'info', text: 'Tests: 24 passed' }, { level: 'error', text: 'Tests: 1 failed in session.test.ts' }]

/** A following, filterable console for agent output. */
export function AgentLog({ lines, ms = 1100 }: { lines?: Line[]; ms?: number }) {
  const [inner, setInner] = useState<Line[]>([{ id: 0, ...messages[0] }])
  const [paused, setPaused] = useState(false)
  const [filter, setFilter] = useState('all')
  const box = useRef<HTMLDivElement>(null)
  useInterval(() => setInner((l) => [...l.slice(-30), { id: l[l.length - 1].id + 1, ...messages[(l[l.length - 1].id + 1) % messages.length] }]), !lines && !paused ? ms : null)
  const shown = (lines ?? inner).filter((l) => filter === 'all' || l.level === filter)
  useEffect(() => { if (box.current && !paused) box.current.scrollTop = box.current.scrollHeight }, [shown.length, paused])
  return (
    <Panel title="Console" actions={<Button size="sm" variant="secondary" aria-pressed={paused} onClick={() => setPaused(!paused)}>{paused ? 'Follow' : 'Pause'}</Button>}>
      <SegmentedControl label="Level" value={filter} onValueChange={setFilter} options={[{ value: 'all', label: 'All' }, { value: 'warn', label: 'Warnings' }, { value: 'error', label: 'Errors' }]} />
      <div ref={box} className={kit.scroll} role="log" aria-live="off" aria-label="Agent output" tabIndex={0} style={{ maxHeight: 'var(--height-chart)' }}>
        <AnimatedList items={shown} getKey={(l) => l.id}>
          {(l) => <div className={`${kit.mono} ${l.level === 'error' ? kit.danger : l.level === 'warn' ? kit.warning : ''}`}>{l.level.padEnd(5)} {l.text}</div>}
        </AnimatedList>
        {!shown.length && <p className={kit.muted}>Nothing at this level yet.</p>}
      </div>
    </Panel>
  )
}
