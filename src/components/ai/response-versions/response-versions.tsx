'use client'
import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '../../actions/button/button'
import { CopyButton } from '../../actions/copy-button/copy-button'
import { Panel, Row, Step, kit } from '../../kit/kit'
import { iconSize } from '../../../design-system/tokens/tokens'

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

/** Browse alternative replies to one prompt and copy a draft. */
export function ResponseVersions({ versions = samples, onSelectVersion }: ResponseVersionsProps = {}) {
  const [selected, setSelected] = useState(0)
  const index = Math.min(selected, versions.length - 1)
  const go = (next: number) => {
    setSelected(next)
    onSelectVersion?.(next)
  }
  return (
    <Panel title="Response versions" description={versions === samples ? 'Sample replies to “Write a release update”' : undefined}>
      {!versions.length ? <p className={kit.muted}>No drafts available.</p> : <>
        <Step id={index}><p className={kit.secondary} style={{ whiteSpace: 'pre-wrap' }}>{versions[index]}</p></Step>
        <Row between wrap>
          <Row>
            <Button iconOnly size="sm" variant="ghost" aria-label="Previous draft" disabled={!index} onClick={() => go(index - 1)}><ChevronLeft size={iconSize.md} /></Button>
            <span role="status">{index + 1} of {versions.length}</span>
            <Button iconOnly size="sm" variant="ghost" aria-label="Next draft" disabled={index === versions.length - 1} onClick={() => go(index + 1)}><ChevronRight size={iconSize.md} /></Button>
          </Row>
          <CopyButton key={index} label="Copy draft" value={versions[index]} />
        </Row>
      </>}
    </Panel>
  )
}
