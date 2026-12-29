'use client'
import { useState } from 'react'
import { Braces } from 'lucide-react'
import { Grid, Panel, Row, kit } from '../../kit/kit'
import { CopyButton } from '../../actions/copy-button/copy-button'
import { Input } from '../../inputs/input/input'
import { iconSize } from '../../../design-system/tokens/tokens'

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

/** Fill named fields and copy the resulting prompt. */
export function PromptVariables({ template = sample, values = template === sample ? defaults : {}, onEdit }: PromptVariablesProps = {}) {
  const [fields, setFields] = useState(values)
  const pattern = /\{\{\s*([\w.-]+)\s*\}\}/g
  const keys = [...new Set(Array.from(template.matchAll(pattern), match => match[1]))]
  const read = (data: Record<string, string>, key: string) => Object.hasOwn(data, key) ? data[key] : ''
  const fill = (data: Record<string, string>) => template.replace(pattern, (token, key) => read(data, key).trim() || token)
  const missing = keys.filter(key => !read(fields, key).trim()).length
  return (
    <Panel title="Prompt variables" description={template === sample ? 'Sample prompt' : undefined} actions={<Braces size={iconSize.lg} aria-hidden />}>
      <Grid>
        {keys.map(key => <Input key={key} label={key} value={read(fields, key)} onChange={event => {
          const next = { ...fields, [key]: event.target.value }
          setFields(next)
          onEdit?.(fill(next))
        }} />)}
      </Grid>
      <p className={kit.secondary} style={{ whiteSpace: 'pre-wrap' }}>{fill(fields)}</p>
      <Row between wrap>
        <span role="status" className={kit.muted}>{missing ? `${missing} unfilled` : template.trim() ? 'Ready to copy' : 'Empty prompt'}</span>
        <CopyButton disabled={!!missing || !template.trim()} value={fill(fields)} label="Copy prompt" />
      </Row>
    </Panel>
  )
}
