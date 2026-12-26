'use client'
import { motion } from 'motion/react'
import { Check, ChevronsUpDown } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useAsyncAction } from '../../../hooks/use-timers'
import { AnimatedList, Initials, kit, Row, Spinner, Swap } from '../../kit/kit'
import { Button } from '../../actions/button/button'
import { Popover, PopoverContent, PopoverTrigger } from '../../overlays/popover/popover'

/** Switch, search and create workspaces from one trigger. */
export function WorkspaceSwitcher({ initial = ['Acme Studio', 'Northwind', 'Personal'], onChange }: { initial?: string[]; onChange?: (name: string) => void }) {
  const [list, setList] = useState(initial)
  const [current, setCurrent] = useState(initial[0])
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [name, setName] = useState('')
  const load = useAsyncAction(undefined, 400)
  const pick = (w: string) => { setCurrent(w); setOpen(false); void load.run(); onChange?.(w) }
  const create = (e: FormEvent) => { e.preventDefault(); const v = name.trim(); if (v && !list.includes(v)) { setList([...list, v]); setName(''); pick(v) } }
  const shown = list.filter((w) => w.toLowerCase().includes(query.toLowerCase()))
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="secondary">
          <Row>{load.state === 'pending' ? <Spinner /> : <Initials name={current} />}<span className={kit.srOnly}>Workspace: </span><Swap id={current}>{current}</Swap><ChevronsUpDown size={14} aria-hidden="true" /></Row>
        </Button>
      </PopoverTrigger>
      <PopoverContent aria-label="Workspaces">
        <div className={kit.stack}>
          <input className={kit.input} aria-label="Find workspace" placeholder="Find workspace" value={query} onChange={(e) => setQuery(e.target.value)} />
          <AnimatedList items={shown} getKey={(w) => w} label="Workspaces">
            {(w) => <motion.button type="button" whileTap={{ scale: 0.98 }} className={kit.choice} aria-current={w === current} onClick={() => pick(w)}><Initials name={w} /><span className={kit.grow}>{w}</span>{w === current && <Check size={14} aria-hidden="true" />}</motion.button>}
          </AnimatedList>
          <form onSubmit={create}><Row><input className={`${kit.input} ${kit.grow}`} aria-label="New workspace name" placeholder="New workspace" value={name} onChange={(e) => setName(e.target.value)} /><Button size="sm" type="submit">Create</Button></Row></form>
        </div>
      </PopoverContent>
    </Popover>
  )
}
