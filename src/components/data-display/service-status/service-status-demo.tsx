import { useState } from 'react'
import { Factory } from 'lucide-react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { ServiceStatus, sampleProviders, type ProviderStatusItem } from './service-status'
import styles from './service-status.module.css'

const watched = new Set(['pulp', 'dryer', 'calender', 'hall'])
const sections = (check: number): ProviderStatusItem[] => sampleProviders(check).filter((provider) => watched.has(provider.id))
const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const id = window.setTimeout(resolve, ms)
    signal.addEventListener('abort', () => { window.clearTimeout(id); reject(new DOMException('Aborted', 'AbortError')) }, { once: true })
  })

/** Overnight shift handoff with four representative mill sections. Refresh advances the simulated sensor story. */
export function ServiceStatusDemo() {
  const [check, setCheck] = useState(0)
  const readSensors = async (signal: AbortSignal) => {
    await wait(700, signal)
    const next = check + 1
    setCheck(next)
    return sections(next)
  }

  return (
    <div className={styles.demoScene}>
      <div className={styles.demoBar}>
        <span className={styles.demoIcon} aria-hidden="true"><Factory size={iconSize.md} /></span>
        <span className={styles.demoTitle}>
          <strong>Night shift handoff</strong>
          <span>Production floor status</span>
        </span>
        <span className={styles.demoSample}>Sample readings</span>
      </div>
      <ServiceStatus
        providers={sections(check)}
        onRefresh={readSensors}
        refreshInterval={null}
        title="North mill floor"
        footnote="Sample sensor readings. Use refresh to advance the shift story."
      />
      <p className={styles.demoNote}>Inspect a day in each uptime track, or open a section report from the cards.</p>
    </div>
  )
}
