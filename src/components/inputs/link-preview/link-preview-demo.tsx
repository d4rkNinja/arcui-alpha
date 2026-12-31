'use client'
import { useRef, useState } from 'react'
import { art } from '../../../utilities/art'
import SegmentedControl from '../segmented-control/segmented-control'
import { LinkPreview, type LinkUnfurlPreview } from './link-preview'
import styles from './link-preview-demo.module.css'

const samples: LinkUnfurlPreview[] = [
  { url: 'https://docs.northwind.example/launch-plan', site: 'Northwind Docs', title: 'Q3 launch plan', description: 'Edited by Priya Shah, 6 sections', image: art.desk, icon: 'doc' },
  { url: 'https://relay.example/issues/482', site: 'Relay', title: 'Saved cards fail at checkout', description: 'Open, high priority, Daniel Kim', image: art.stone, icon: 'issue' },
  // This address has no preview, so the failed chip and its retry can be tried.
  { url: 'https://old.northwind.example/report', site: 'Old report', title: 'Old report', description: '', icon: 'web' },
]

/** A message with links: one unfolded, one that cannot be previewed, and a send that can fail. */
export function LinkPreviewDemo() {
  const [outcome, setOutcome] = useState('sends')
  const current = useRef(outcome)
  const choose = (next: string) => {
    current.current = next
    setOutcome(next)
  }
  return (
    <div className={styles.scene}>
      <LinkPreview
        samples={samples}
        hint="Paste a link. Nothing is sent."
        resolve={(url) => new Promise((done) => setTimeout(() => done(url.includes('old.northwind') ? null : samples.find((sample) => sample.url === url) ?? { url, site: new URL(url).hostname, title: new URL(url).hostname, description: url, icon: 'web' }), 900))}
        onSend={() => new Promise<void>((resolve, reject) => setTimeout(() => (current.current === 'fails' ? reject(new Error('The message was not sent. Your note is still here.')) : resolve()), 900))}
      />
      <SegmentedControl label="Send result" value={outcome} onValueChange={choose} options={[{ value: 'sends', label: 'Send works' }, { value: 'fails', label: 'Send fails' }]} />
    </div>
  )
}
