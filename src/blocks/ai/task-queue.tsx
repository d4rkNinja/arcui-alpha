'use client'
import { motion } from 'motion/react'
import { useState, type FormEvent } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useInterval } from '../../hooks/use-timers'
import { kit, Panel, Pill, Row } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { Select } from '../../components/inputs/select/select'

const states = ['Queued', 'Running', 'Ready for review', 'Pull request open']

/** Background coding tasks: start one, watch it progress and open a pull request. Simulated. */
export function TaskQueue() {
  const [tasks, setTasks] = useState([{ id: 1, title: 'Add empty states', repo: 'web', state: 2 }])
  const [title, setTitle] = useState('')
  const [repo, setRepo] = useState('web')
  useInterval(() => setTasks((t) => t.map((x) => (x.state < 2 ? { ...x, state: x.state + 1 } : x))), tasks.some((t) => t.state < 2) ? 1200 : null)
  const add = (e: FormEvent) => { e.preventDefault(); if (title.trim()) { setTasks([{ id: Date.now(), title: title.trim(), repo, state: 0 }, ...tasks]); setTitle('') } }
  return (
    <Panel title="Agent tasks">
      <form className={kit.stack} onSubmit={add}><input className={kit.input} aria-label="Task" placeholder="Describe a task" value={title} onChange={(e) => setTitle(e.target.value)} /><Row><Select label="Repository" variant="inline" value={repo} onValueChange={setRepo} options={['web', 'api', 'docs'].map((v) => ({ value: v, label: v }))} /><Button type="submit" disabled={!title.trim()}>Start task</Button></Row></form>
      <ul className={kit.list}>
        {tasks.map((t) => (
          <motion.li key={t.id} layout initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={transitions.layout} className={`${kit.item} ${kit.wrap}`}>
            <span className={kit.grow}>{t.title}<span className={`${kit.muted} ${kit.small}`} style={{ display: 'block' }}>{t.repo} / main</span></span>
            <Pill tone={t.state >= 2 ? 'success' : t.state === 1 ? 'accent' : 'neutral'}>{states[t.state]}</Pill>
            {t.state === 2 && <Button size="sm" aria-label={`Open PR for ${t.title}`} onClick={() => setTasks(tasks.map((x) => (x === t ? { ...x, state: 3 } : x)))}>Open PR</Button>}
          </motion.li>
        ))}
      </ul>
    </Panel>
  )
}
