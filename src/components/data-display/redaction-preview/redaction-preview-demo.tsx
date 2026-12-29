import { RedactionPreview } from './redaction-preview'
import styles from './redaction-preview.module.css'

/** A sample support message. The simulated run plays on its own until someone touches the card. */
export function RedactionPreviewDemo() {
  return (
    <div className={styles.demoScene}>
      <RedactionPreview />
      <p className={styles.note}>Sample message. The run is simulated and nothing is sent.</p>
    </div>
  )
}
