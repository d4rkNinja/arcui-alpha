'use client'
import { motion } from 'motion/react'
import { useState, type KeyboardEvent } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '../../actions/button/button'
import { CopyButton } from '../../actions/copy-button/copy-button'
import { Panel, kit } from '../../kit/kit'
import { distance, duration, iconSize } from '../../../design-system/tokens/tokens'
import { transitions } from '../../../design-system/motion/presets'
import { ElasticIndicator } from '../../../design-system/motion/indicator'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import s from './response-versions.module.css'

const samples = [
  'We moved the release to Thursday so the team can finish testing the new search filters.',
  'The release is now scheduled for Thursday. Please report any search issues before Wednesday afternoon.',
  'Release update: Thursday is the new launch date. The search team will finish testing on Wednesday.',
]

export interface ResponseVersionsProps {
  /** Alternative drafts for one prompt, oldest first. */
  versions?: string[]
  /** Receives the zero-based index of the newly selected draft. */
  onSelectVersion?: (index: number) => void
}

const wordsIn = (text: string) => text.trim().split(/\s+/).filter(Boolean).length

/** Browse alternative replies to one prompt and copy a draft. */
export function ResponseVersions({ versions = samples, onSelectVersion }: ResponseVersionsProps = {}) {
  const reduced = useReducedMotion()
  const [selected, setSelected] = useState(0)
  const index = Math.max(0, Math.min(selected, versions.length - 1))
  const go = (next: number) => {
    if (next < 0 || next >= versions.length || next === index) return
    setSelected(next)
    onSelectVersion?.(next)
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(index - 1) }
    if (e.key === 'ArrowRight') { e.preventDefault(); go(index + 1) }
  }
  return (
    <Panel title="Response versions" description={versions === samples ? 'Sample replies to "Write a release update"' : undefined}>
      {!versions.length ? <p className={kit.muted}>No drafts available.</p> : <>
        {/* Every draft occupies the same cell, so the tallest sets the height and switching never moves the controls. */}
        <div className={s.stage} tabIndex={0} role="group" aria-label="Draft. Use the left and right arrow keys to switch." onKeyDown={onKey}>
          {versions.map((text, i) => (
            <motion.p key={i} className={s.draft} aria-hidden={i !== index || undefined} data-current={i === index || undefined}
              initial={false} animate={{ opacity: i === index ? 1 : 0, x: reduced || i === index ? 0 : i < index ? -distance.lg : distance.lg }}
              transition={reduced ? { duration: 0 } : i === index ? { ...transitions.enter, delay: duration.exit } : transitions.exit}>{text}</motion.p>
          ))}
        </div>
        <div className={s.foot}>
          <div className={s.pager}>
            <Button iconOnly size="sm" variant="ghost" aria-label="Previous draft" aria-disabled={!index || undefined} onClick={() => go(index - 1)}><ChevronLeft size={iconSize.md} aria-hidden="true" /></Button>
            <span className={s.pips} aria-hidden="true">
              <ElasticIndicator selector="i[data-selected]" className={s.pip} />
              {versions.map((_, i) => <i key={i} data-selected={i === index ? '' : undefined} onClick={() => go(i)} />)}
            </span>
            <Button iconOnly size="sm" variant="ghost" aria-label="Next draft" aria-disabled={index === versions.length - 1 || undefined} onClick={() => go(index + 1)}><ChevronRight size={iconSize.md} aria-hidden="true" /></Button>
            <span role="status" className={kit.muted}>{index + 1} of {versions.length}, {wordsIn(versions[index])} words</span>
          </div>
          <CopyButton key={index} label="Copy draft" value={versions[index]} />
        </div>
      </>}
    </Panel>
  )
}
