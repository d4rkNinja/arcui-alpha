'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { item, list } from '../../design-system/motion/presets'
import { useInterval } from '../../hooks/use-timers'
import { Collapse, kit, Mark, Meter, Panel, Pill, Row } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'

const workers = [{ name: 'Research', model: 'fast', speed: 17, result: 'Found 4 comparable patterns.' }, { name: 'Implement', model: 'deep', speed: 9, result: 'Wrote 3 components.' }, { name: 'Verify', model: 'balanced', speed: 12, result: '48 checks passed.' }]

/** A lead agent fans subtasks to parallel lanes and merges their results. Simulated. */
export function Orchestration() {
  const [t, setT] = useState(0)
  const [started, setStarted] = useState(false)
  const progress = workers.map((w) => Math.min(100, t * w.speed))
  const done = progress.every((p) => p === 100)
  useInterval(() => setT(t + 1), started && !done ? 350 : null)
  return (
    <Panel title="Orchestrator" description="Goal: ship the settings screen" actions={<Button size="sm" onClick={() => { setT(0); setStarted(true) }}>{started ? 'Run again' : 'Start'}</Button>}>
      <Collapse open={started}>
        <motion.ul className={kit.list} variants={list} initial="hidden" animate="shown">
          {workers.map((w, i) => (
            <motion.li key={w.name} variants={item} className={kit.tile}>
              <Row between><span>{w.name}</span><Pill>{w.model}</Pill></Row>
              <Meter label={`${w.name} progress`} value={progress[i]} tone={progress[i] === 100 ? 'success' : undefined} />
              <Collapse open={progress[i] === 100}><Row><Mark size="var(--icon-md)" />{w.result}</Row></Collapse>
            </motion.li>
          ))}
        </motion.ul>
      </Collapse>
      <p role="status">{!started ? 'Plan: three parallel subtasks.' : done ? 'Merged: the screen is ready for review.' : 'Workers running'}</p>
    </Panel>
  )
}
