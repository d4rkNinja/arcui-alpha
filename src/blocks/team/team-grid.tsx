'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { item, list, transitions } from '../../design-system/motion/presets'
import { Collapse, Initials, kit } from '../../components/kit/kit'

const team = [{ name: 'Ana Ruiz', role: 'Design lead', bio: 'Keeps the system coherent across every surface.' }, { name: 'Marc Bell', role: 'Engineer', bio: 'Owns the build and the registry.' }, { name: 'Ines Okafor', role: 'Research', bio: 'Turns interviews into decisions.' }, { name: 'Theo Park', role: 'Writer', bio: 'Makes the words plain.' }]

/** Team introductions whose profiles open in place. */
export function TeamGrid({ people = team }: { people?: typeof team }) {
  const [open, setOpen] = useState('')
  return (
    <motion.div className={kit.grid} variants={list} initial="hidden" animate="shown">
      {people.map((p) => (
        <motion.div key={p.name} layout variants={item} transition={transitions.layout} className={kit.panel}>
          <motion.div layout="position" className={kit.row}><Initials name={p.name} /><span className={kit.grow}><span className={kit.heading} style={{ display: 'block' }}>{p.name}</span><span className={kit.muted}>{p.role}</span></span></motion.div>
          <button type="button" className={`${kit.bare} ${kit.accent}`} aria-expanded={open === p.name} onClick={() => setOpen(open === p.name ? '' : p.name)}>{open === p.name ? 'Less' : `About ${p.name.split(' ')[0]}`}</button>
          <Collapse open={open === p.name}><p className={kit.secondary}>{p.bio}</p></Collapse>
        </motion.div>
      ))}
    </motion.div>
  )
}
