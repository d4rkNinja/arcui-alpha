import { useState } from 'react'
import { ServiceStatus, sampleProviders, type ProviderStatusItem } from './service-status'
import styles from './service-status.module.css'

const watched = new Set(['api', 'database', 'webhooks', 'auth'])
const services = (check: number): ProviderStatusItem[] => sampleProviders(check).filter((provider) => watched.has(provider.id))
const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const id = window.setTimeout(resolve, ms)
    signal.addEventListener('abort', () => { window.clearTimeout(id); reject(new DOMException('Aborted', 'AbortError')) }, { once: true })
  })

/** A status card with an open incident. Each check advances the simulated story. */
export function ServiceStatusDemo() {
  const [check, setCheck] = useState(0)
  const refresh = async (signal: AbortSignal) => {
    await wait(900, signal)
    const next = check + 1
    setCheck(next)
    return services(next)
  }

  return (
    <div className={styles.demoScene}>
      <ServiceStatus
        providers={services(check)}
        onRefresh={refresh}
        refreshInterval={15_000}
        defaultExpandedId="webhooks"
        footnote="Simulated checks and uptime over the last 30 days."
      />
    </div>
  )
}
