import { Inbox } from 'lucide-react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { RedactionPreview } from './redaction-preview'
import styles from './redaction-preview.module.css'

/** Privacy check inside a support desk conversation. The run is simulated and starts only from the controls. */
export function RedactionPreviewDemo() {
  return (
    <div className={styles.demoScene}>
      <div className={styles.demoBar}>
        <span className={styles.demoIcon} aria-hidden="true"><Inbox size={iconSize.md} /></span>
        <span className={styles.demoTitle}>
          <strong>Map reprint request</strong>
          <span>Support desk privacy check</span>
        </span>
        <span className={styles.demoSample}>Sample conversation</span>
      </div>
      <RedactionPreview autoPlay={false} />
      <p className={styles.demoNote}>Pattern-based sample. Nothing is sent; use Check message and Send safely to run the exchange.</p>
    </div>
  )
}
