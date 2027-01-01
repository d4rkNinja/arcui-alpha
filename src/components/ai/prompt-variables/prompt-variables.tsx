'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Fragment, useState } from 'react'
import { Grid, Panel, kit } from '../../kit/kit'
import { CopyButton } from '../../actions/copy-button/copy-button'
import { Input } from '../../inputs/input/input'
import { swap } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import s from './prompt-variables.module.css'

const sample = 'Summarize {{topic}} for {{audience}}. Include decisions, open questions and next steps.'
const defaults: Record<string, string> = { topic: 'the release notes', audience: 'support engineers' }

export interface PromptVariablesProps {
  /** Prompt with named placeholders in double braces. */
  template?: string
  /** Initial text for each placeholder. */
  values?: Record<string, string>
  /** Receives the interpolated prompt after an edit. */
  onEdit?: (prompt: string) => void
}

/** Fill named fields and copy the resulting prompt. Each value is marked where it lands in the text. */
export function PromptVariables({ template = sample, values = template === sample ? defaults : {}, onEdit }: PromptVariablesProps = {}) {
  const reduced = useReducedMotion()
  const [fields, setFields] = useState(values)
  const [active, setActive] = useState<string | null>(null)
  const pattern = /\{\{\s*([\w.-]+)\s*\}\}/g
  const keys = [...new Set(Array.from(template.matchAll(pattern), match => match[1]))]
  const read = (data: Record<string, string>, key: string) => Object.hasOwn(data, key) ? data[key] : ''
  const fill = (data: Record<string, string>) => template.replace(pattern, (token, key) => read(data, key).trim() || token)
  const missing = keys.filter(key => !read(fields, key).trim()).length
  // Splitting on a capturing pattern alternates plain text and placeholder names.
  const parts = template.split(pattern)
  const state = missing ? `${missing} unfilled` : template.trim() ? `Ready to copy, ${fill(fields).length} characters` : 'Empty prompt'
  return (
    <Panel title="Prompt variables" description={template === sample ? 'Sample prompt' : undefined}>
      {keys.length > 0 && <Grid>
        {keys.map(key => <Input key={key} label={key} value={read(fields, key)} onFocus={() => setActive(key)} onBlur={() => setActive(null)} onChange={event => {
          const next = { ...fields, [key]: event.target.value }
          setFields(next)
          onEdit?.(fill(next))
        }} />)}
      </Grid>}
      <p className={s.preview}>
        {parts.map((part, i) => {
          if (i % 2 === 0) return <Fragment key={i}>{part}</Fragment>
          const value = read(fields, part).trim()
          return <mark key={i} className={s.slot} data-empty={!value || undefined} data-active={active === part || undefined}>{value || `{{${part}}}`}</mark>
        })}
      </p>
      <div className={s.foot}>
        <span role="status" className={s.state}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={state} className={kit.muted} {...(reduced ? {} : swap(1))}>{state}</motion.span>
          </AnimatePresence>
        </span>
        <CopyButton disabled={!!missing || !template.trim()} value={fill(fields)} label="Copy prompt" />
      </div>
    </Panel>
  )
}
