import { Network } from 'lucide-react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { RequestPath } from './request-path'
import styles from './request-path.module.css'

/** Network diagnostic for the cafe order tablets. It opens on the settled cached answer; Play reveals the full lookup. */
export function RequestPathDemo() {
  return (
    <div className={styles.demoScene}>
      <div className={styles.demoBar}>
        <span className={styles.demoIcon} aria-hidden="true"><Network size={iconSize.md} /></span>
        <span className={styles.demoTitle}>
          <strong>Order tablet network</strong>
          <span>Cafe operations diagnostic</span>
        </span>
        <span className={styles.demoSample}>Sample lookup</span>
      </div>
      <RequestPath paused />
      <p className={styles.demoNote}>Sample resolver path. Press Play or choose a stage to watch the ask move through each stop.</p>
    </div>
  )
}
