'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useTimeout } from '../../hooks/use-timers'
import { kit, Panel, Row } from '../../components/kit/kit'
import { Switch } from '../../components/inputs/switch/switch'

const settings = [{ section: 'Profile', name: 'Show my email' }, { section: 'Profile', name: 'Public profile' }, { section: 'Notifications', name: 'Weekly digest' }, { section: 'Notifications', name: 'Mention alerts' }, { section: 'Privacy', name: 'Share usage data' }]

/** Settings with a search that jumps to and highlights any option. */
export function SettingsSearch() {
  const [query, setQuery] = useState('')
  const [on, setOn] = useState<string[]>(['Weekly digest'])
  const [flash, setFlash] = useState('')
  const later = useTimeout()
  const hits = query ? settings.filter((s) => `${s.section} ${s.name}`.toLowerCase().includes(query.toLowerCase())) : []
  const jump = (name: string) => { setQuery(''); setFlash(name); document.getElementById(`setting-${name.replace(/\s/g, '-')}`)?.scrollIntoView?.({ block: 'nearest' }); later(() => setFlash(''), 1600) }
  return (
    <Panel title="Workspace settings">
      <input className={kit.input} type="search" aria-label="Search settings" placeholder="Search settings" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && hits[0] && jump(hits[0].name)} />
      {query && <ul className={kit.list} aria-label="Matching settings">{hits.map((h) => <li key={h.name}><button type="button" className={kit.choice} onClick={() => jump(h.name)}>{h.section}: {h.name}</button></li>)}{!hits.length && <li className={kit.muted}>No setting matches.</li>}</ul>}
      {[...new Set(settings.map((s) => s.section))].map((section) => (
        <section key={section} className={kit.stack}>
          <h4 className={kit.heading}>{section}</h4>
          {settings.filter((s) => s.section === section).map((s) => (
            <motion.div key={s.name} id={`setting-${s.name.replace(/\s/g, '-')}`} className={kit.item} animate={{ backgroundColor: flash === s.name ? 'var(--accent-subtle)' : 'var(--surface)' }} transition={transitions.enter}>
              <Row className={kit.grow} between><Switch label={s.name} checked={on.includes(s.name)} onCheckedChange={(v) => setOn(v ? [...on, s.name] : on.filter((x) => x !== s.name))} /></Row>
            </motion.div>
          ))}
        </section>
      ))}
    </Panel>
  )
}
