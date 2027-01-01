'use client'
import { useEffect, useState } from 'react'
import { FileText, Folder } from 'lucide-react'
import { ElasticIndicator } from '../../../design-system/motion/indicator'
import { iconSize } from '../../../design-system/tokens/tokens'
import SegmentedControl from '../segmented-control/segmented-control'
import { ExpandingSearch } from './expanding-search'
import styles from './expanding-search-demo.module.css'

const folder = <Folder size={iconSize.md} aria-hidden="true" />
const doc = <FileText size={iconSize.md} aria-hidden="true" />
const files = [
  { id: '1', title: 'Billing API', meta: 'Project, 14 open tasks', group: 'Projects', icon: folder },
  { id: '2', title: 'Mobile app 5.1', meta: 'Project, ships Friday', group: 'Projects', icon: folder },
  { id: '3', title: 'Pricing review', meta: 'Edited by Lena, today', group: 'Documents', icon: doc },
  { id: '4', title: 'Webhook retry policy', meta: 'Edited by Kofi, Monday', group: 'Documents', icon: doc },
  { id: '5', title: 'Support playbook', meta: 'Edited by Hana, last week', group: 'Documents', icon: doc },
]

/** A library whose search waits as a button. Choosing a result moves the open mark to that file. */
export function ExpandingSearchDemo() {
  const [opened, setOpened] = useState('3')
  // A simulated remote source, to show the waiting and failed states.
  const [source, setSource] = useState('local')
  const [query, setQuery] = useState('')
  const [settled, setSettled] = useState('')
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(query), 700)
    return () => window.clearTimeout(timer)
  }, [query])
  const waiting = source !== 'local' && !!query.trim() && settled !== query
  return (
    <div className={styles.scene}>
      <div className={styles.panel}>
        <div className={styles.bar}>
          <h2 className={styles.title}>Library</h2>
          <span className={styles.search}>
            <ExpandingSearch anchor="end" label="Search the library" placeholder="Search the library" shortcut="/" items={waiting ? [] : files}
              loading={waiting} onQueryChange={setQuery}
              error={source === 'failing' && !waiting ? 'The library did not answer (simulated).' : undefined}
              onRetry={() => setSource('slow')} suggestions={files.slice(2, 5)} onSelect={(item) => setOpened(item.id)} />
          </span>
        </div>
        <ul className={styles.files}>
          <ElasticIndicator selector='[data-open]' className={styles.mark} />
          {files.map((file) => (
            <li key={file.id} data-open={opened === file.id || undefined}>
              {/* reuse-ok: the whole row is one hit area */}
              <button type="button" className={styles.file} aria-pressed={opened === file.id} onClick={() => setOpened(file.id)}>
                <span className={styles.icon}>{file.icon}</span>
                <span className={styles.text}><span>{file.title}</span><span className={styles.meta}>{file.meta}</span></span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <SegmentedControl label="Search source" value={source} onValueChange={setSource} options={[{ value: 'local', label: 'Instant' }, { value: 'slow', label: 'Slow' }, { value: 'failing', label: 'Failing' }]} />
      <p className={styles.note}>Sample library. Press / to search.</p>
    </div>
  )
}
