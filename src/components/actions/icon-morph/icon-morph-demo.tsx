import { useState } from 'react'
import { GlideHighlight } from '../../../design-system/motion/indicator'
import { iconSize } from '../../../design-system/tokens/tokens'
import { IconMorph, type IconMorphName } from './icon-morph'
import s from './icon-morph-demo.module.css'

const morphs: { name: IconMorphName; off: string; on: string }[] = [
  { name: 'menu', off: 'Menu', on: 'Close menu' },
  { name: 'play', off: 'Paused', on: 'Playing' },
  { name: 'plus', off: 'Add to list', on: 'Added' },
  { name: 'copy', off: 'Copy', on: 'Copied' },
  { name: 'theme', off: 'Light', on: 'Dark' },
  { name: 'chevron', off: 'Show details', on: 'Hide details' },
  { name: 'bell', off: 'Alerts off', on: 'Alerts on' },
  { name: 'heart', off: '128 likes', on: '129 likes' },
]

export function IconMorphDemo() {
  const [on, setOn] = useState<Partial<Record<IconMorphName, boolean>>>({ bell: true })
  const toggle = (name: IconMorphName) => setOn((current) => ({ ...current, [name]: !current[name] }))
  return (
    <div className={s.scene}>
      <div className={s.board}>
        <GlideHighlight hover="button" selector="button:focus-visible" className={s.highlight} />
        {morphs.map((morph) => (
          // reuse-ok: the whole cell is one toggle with a stacked icon and caption
          <button key={morph.name} type="button" className={s.cell} aria-pressed={Boolean(on[morph.name])} onClick={() => toggle(morph.name)}>
            <IconMorph name={morph.name} state={Boolean(on[morph.name])} size={iconSize.xl} />
            <span>{on[morph.name] ? morph.on : morph.off}</span>
          </button>
        ))}
      </div>
      <p className={s.note}>Press one to change its state.</p>
    </div>
  )
}
